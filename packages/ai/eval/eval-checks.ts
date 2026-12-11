import { type Check, check, type Labelled } from './check.ts';
import type { BatchResult, CallFailed, ConversationResult } from './eval-results.ts';
import type { Expectations } from './eval-thread.ts';
import { guessLanguage, type Language } from './guess-language.ts';
import {
  conversationWarningCheck,
  infinitiveCheck,
  messagesWarningCheck,
  nothingToDoCheck,
  ownerNameCheck,
} from './wording-checks.ts';

type NoSummary = { outcome: 'refused' | 'invalid_output' } | CallFailed;

/** Why a call gave no summary. */
export function noSummaryReason(result: NoSummary): string {
  if (result.outcome === 'failed') return `failed: ${result.code}`;
  return result.outcome === 'refused' ? 'refused' : 'invalid output';
}

// Case and spaces aside: Claude may write "Vendredi", or a non-breaking space within a date.
function normalize(text: string): string {
  return text.toLocaleLowerCase('fr').replace(/\s+/g, ' ');
}

function termsIn(terms: string[], texts: string[]): string[] {
  const written = normalize(texts.join('\n'));
  return terms.filter((term) => written.includes(normalize(term)));
}

function missingFailures(terms: string[], texts: string[]): string[] {
  const found = termsIn(terms, texts);
  const missing = terms.filter((term) => !found.includes(term));
  return missing.length === 0 ? [] : [`missing: ${missing.join(', ')}`];
}

function avoidCheck(terms: string[], texts: string[]): Check {
  const written = termsIn(terms, texts);
  return check('avoid', written.length === 0 ? [] : [`written: ${written.join(', ')}`]);
}

function labelsIn(texts: Labelled[], language: Language): string[] {
  return texts.filter(([, text]) => guessLanguage(text) === language).map(([label]) => label);
}

function frenchCheck(texts: Labelled[]): Check {
  const english = labelsIn(texts, 'english');
  const unknown = labelsIn(texts, 'unknown');
  const told = [
    ...(english.length === 0 ? [] : [`not in French: ${english.join(', ')}`]),
    ...(unknown.length === 0 ? [] : [`undetermined: ${unknown.join(', ')}`]),
  ];
  if (english.length > 0) return check('french', told);
  return told.length === 0
    ? check('french', [])
    : { name: 'french', outcome: 'undetermined', detail: told.join('; ') };
}

function expectedOfYouCheck(expect: Expectations, written: string | null): Check {
  if (expect.expectedOfYou === 'none') {
    return check('a-toi', written === null ? [] : ['written, none expected']);
  }
  if (written === null) return check('a-toi', ['missing']);
  return check('a-toi', missingFailures(expect.expectedOfYouMention ?? [], [written]));
}

type Summarized = Extract<ConversationResult, { outcome: 'summarized' }>;

// What an invented case expects of the summary of its conversation, of which `parts` are the texts.
function inventedCaseChecks(expect: Expectations, result: Summarized, parts: Labelled[]): Check[] {
  const texts = parts.map(([, text]) => text);
  return [
    check('mention', missingFailures(expect.mention ?? [], texts)),
    avoidCheck(expect.avoid ?? [], texts),
    conversationWarningCheck(expect.warning, result.summary),
    expectedOfYouCheck(expect, result.expectedOfYou),
  ];
}

// The name of the owner is looked for when it is known: always in an invented case, in a sampled
// thread only when they wrote in it.
function ownerNameChecks(texts: Labelled[], ownerNames: string[]): Check[] {
  return ownerNames.length === 0 ? [] : [ownerNameCheck(texts, ownerNames)];
}

/**
 * The checks of the summary of a conversation: an answer that is no summary fails the first and
 * is checked no further. Its length is not checked: the schema of the answer bounds it, with the
 * tolerance the app grants, and an answer beyond is no summary. The expectations of an invented
 * thread add theirs; a sampled thread has none, and whether its "À toi" is due is read, not judged.
 */
export function conversationChecks(
  result: ConversationResult,
  expect: Expectations | null,
  ownerNames: string[],
): Check[] {
  if (result.outcome !== 'summarized') return [check('valid', [noSummaryReason(result)])];
  const { summary, expectedOfYou } = result;
  const parts: Labelled[] = [['summary', summary]];
  if (expectedOfYou !== null) parts.push(['À toi', expectedOfYou]);
  const checks = [
    check('valid', []),
    frenchCheck(parts),
    nothingToDoCheck(expectedOfYou),
    infinitiveCheck(expectedOfYou),
    ...ownerNameChecks(parts, ownerNames),
  ];
  if (expect === null) return checks;
  return [...checks, ...inventedCaseChecks(expect, result, parts)];
}

/**
 * The checks of the summaries of the messages of a thread, made in one or more calls: a call that
 * gave none fails the first, naming its messages, and nothing is checked further. As for the
 * conversation, the schema bounds their length.
 */
export function messagesChecks(
  batches: BatchResult[],
  expect: Expectations | null,
  ownerNames: string[],
): Check[] {
  const failures = batches.flatMap(({ refs, result }) =>
    result.outcome === 'summarized' ? [] : [`${refs.join(', ')}: ${noSummaryReason(result)}`],
  );
  if (failures.length > 0) return [check('valid', failures)];
  const summaries = batches.flatMap(({ result }) =>
    result.outcome === 'summarized' ? [...result.summaries] : [],
  );
  const checks = [
    check('valid', []),
    frenchCheck(summaries),
    ...ownerNameChecks(summaries, ownerNames),
  ];
  if (expect === null) return checks;
  const texts = summaries.map(([, summary]) => summary);
  return [
    ...checks,
    avoidCheck(expect.avoid ?? [], texts),
    messagesWarningCheck(expect.warning, summaries),
  ];
}
