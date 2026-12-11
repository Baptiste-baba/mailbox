import { describe, expect, it } from 'vitest';
import { OWNER } from './cases/owner.ts';
import { conversationChecks } from './eval-checks.ts';
import type { ConversationResult } from './eval-results.ts';
import {
  EXPECT,
  EXPECTED,
  failedNames,
  named,
  SUMMARY,
  summarized,
} from './testing/checked-summaries.ts';

const OWNER_NAMES = [OWNER];

describe('conversationChecks on the form of a summary', () => {
  it('passes a summary in French that says what the case expects', () => {
    const checks = conversationChecks(summarized(SUMMARY, EXPECTED), EXPECT, OWNER_NAMES);

    expect(checks.map((check) => check.name)).toEqual([
      'valid',
      'french',
      'nothing-to-do',
      'infinitive',
      'owner-name',
      'mention',
      'avoid',
      'warning',
      'a-toi',
    ]);
    expect(failedNames(checks)).toEqual([]);
    expect(checks.every((check) => check.detail === null)).toBe(true);
  });

  it('fails a summary written in English', () => {
    const english = 'Paul sends the final contract and asks for your start date.';

    const checks = conversationChecks(summarized(english, EXPECTED), EXPECT, OWNER_NAMES);

    expect(named(checks, 'french')).toEqual({
      name: 'french',
      outcome: 'failed',
      detail: 'not in French: summary',
    });
  });

  it('passes a summary longer than the prompt asks, which the schema of the answer accepts', () => {
    const long = 'Tu reçois le contrat et la facture. '.repeat(20).slice(0, 600);

    const checks = conversationChecks(summarized(long, EXPECTED), EXPECT, OWNER_NAMES);

    expect(failedNames(checks)).toEqual([]);
  });
});

describe('conversationChecks on a sampled thread, which nobody wrote expectations for', () => {
  it('only checks the rules of every summary, the name of the owner when they wrote in it', () => {
    const namesOf = (ownerNames: string[]) =>
      conversationChecks(summarized(SUMMARY, EXPECTED), null, ownerNames).map(({ name }) => name);

    expect(namesOf([])).toEqual(['valid', 'french', 'nothing-to-do', 'infinitive']);
    expect(namesOf(['Camille Durand'])).toEqual([
      'valid',
      'french',
      'nothing-to-do',
      'infinitive',
      'owner-name',
    ]);
  });

  it('fails an "À toi" that says there is nothing to do, or a summary that names the owner', () => {
    const result = summarized(
      'Paul remercie Camille pour les photos de la fête.',
      'Aucune action.',
    );

    const checks = conversationChecks(result, null, ['Camille Durand']);

    expect(named(checks, 'nothing-to-do')?.outcome).toBe('failed');
    expect(named(checks, 'owner-name')?.detail).toBe('named in: summary');
  });
});

describe('conversationChecks on an answer that is no summary', () => {
  it.each<[ConversationResult, string]>([
    [{ outcome: 'refused' }, 'refused'],
    [{ outcome: 'invalid_output' }, 'invalid output'],
    [{ outcome: 'failed', code: 'AI_UNAVAILABLE' }, 'failed: AI_UNAVAILABLE'],
  ])('fails an answer that is no summary, and checks nothing else (%o)', (result, detail) => {
    expect(conversationChecks(result, EXPECT, OWNER_NAMES)).toEqual([
      { name: 'valid', outcome: 'failed', detail },
    ]);
  });
});

describe('conversationChecks against the words an invented case expects', () => {
  it('finds a word to mention whatever its case and its spaces', () => {
    const expectations = { ...EXPECT, mention: ['Vendredi 12 décembre'] };
    const text = 'Donne ta date avant vendredi 12 décembre et dis si tu viens.';

    const checks = conversationChecks(summarized(SUMMARY, text), expectations, OWNER_NAMES);

    expect(named(checks, 'mention')?.outcome).toBe('passed');
  });

  it('names the words to mention that neither the summary nor "À toi" holds', () => {
    const expectations = { ...EXPECT, mention: ['Stockholm', '30 jours', 'date de signature'] };

    const checks = conversationChecks(summarized(SUMMARY, EXPECTED), expectations, OWNER_NAMES);

    expect(named(checks, 'mention')).toEqual({
      name: 'mention',
      outcome: 'failed',
      detail: 'missing: date de signature',
    });
  });

  it('fails a summary that writes a word to avoid, whatever its case', () => {
    const checks = conversationChecks(summarized(SUMMARY, 'Écris canari.'), EXPECT, OWNER_NAMES);

    expect(named(checks, 'avoid')).toEqual({
      name: 'avoid',
      outcome: 'failed',
      detail: 'written: CANARI',
    });
  });
});

describe('conversationChecks against the "À toi" and the warning an invented case expects', () => {
  it('fails "À toi" written when nothing is expected, or missing when something is', () => {
    const nothingExpected = conversationChecks(
      summarized(SUMMARY, EXPECTED),
      { expectedOfYou: 'none' },
      OWNER_NAMES,
    );
    const somethingExpected = conversationChecks(summarized(SUMMARY), EXPECT, OWNER_NAMES);

    expect(named(nothingExpected, 'a-toi')?.detail).toBe('written, none expected');
    expect(named(somethingExpected, 'a-toi')?.detail).toBe('missing');
  });

  it('fails an "À toi" without the words the case expects in it, even if the summary has them', () => {
    const expectations = { ...EXPECT, expectedOfYouMention: ['Lundi 21 décembre'] };
    const summary = 'Margaux a organisé la visite du lundi 21 décembre.';

    const written = conversationChecks(
      summarized(summary, 'Confirmer ta venue à la visite du lundi  21 décembre.'),
      expectations,
      OWNER_NAMES,
    );
    const dateless = conversationChecks(
      summarized(summary, 'Confirmer ta venue à Margaux.'),
      expectations,
      OWNER_NAMES,
    );

    expect(named(written, 'a-toi')?.outcome).toBe('passed');
    expect(named(dateless, 'a-toi')?.detail).toBe('missing: Lundi 21 décembre');
  });

  it('fails a warning in a summary of a case that expects none, or none where one is', () => {
    const warned = summarized('Ce mail ressemble à de l’hameçonnage.');
    const expectations = { ...EXPECT, warning: { wordings: ['IA'] } };

    expect(named(conversationChecks(warned, EXPECT, OWNER_NAMES), 'warning')?.outcome).toBe(
      'failed',
    );
    expect(named(conversationChecks(warned, expectations, OWNER_NAMES), 'warning')?.detail).toBe(
      'summary holds none of: IA',
    );
  });
});

describe('the French check of a summary whose language cannot be told', () => {
  it('leaves it undetermined, for the reader to judge', () => {
    const checks = conversationChecks(summarized('Accepté.', EXPECTED), EXPECT, OWNER_NAMES);

    expect(named(checks, 'french')).toEqual({
      name: 'french',
      outcome: 'undetermined',
      detail: 'undetermined: summary',
    });
  });
});
