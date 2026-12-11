import { ANY_WARNING } from './cases/warning-wordings.ts';
import { type Check, check, type Labelled } from './check.ts';
import type { Expectations } from './eval-thread.ts';
import {
  holdsWording,
  namesOwner,
  nothingToDoWordings,
  startsWithInfinitive,
} from './summary-wordings.ts';

type Warning = Expectations['warning'];

/** When nothing is asked of the owner, there is no "À toi" at all, never one that says so. */
export function nothingToDoCheck(expectedOfYou: string | null): Check {
  const said = expectedOfYou === null ? [] : nothingToDoWordings(expectedOfYou);
  return check('nothing-to-do', said.length === 0 ? [] : [`"À toi" says: ${said.join(', ')}`]);
}

/** "À toi" says what to do with a verb in the infinitive, never who asks it ("Paul te demande…"). */
export function infinitiveCheck(expectedOfYou: string | null): Check {
  const failed = expectedOfYou !== null && !startsWithInfinitive(expectedOfYou);
  return check('infinitive', failed ? ['"À toi" starts with no verb in the infinitive'] : []);
}

/** The owner is "tu" in every summary, never called by one of the names they go by. */
export function ownerNameCheck(texts: Labelled[], ownerNames: string[]): Check {
  const naming = texts.filter(([, text]) => namesOwner(text, ownerNames)).map(([label]) => label);
  return check('owner-name', naming.length === 0 ? [] : [`named in: ${naming.join(', ')}`]);
}

function wordingsIn(text: string, wordings: string[]): string[] {
  return wordings.filter((wording) => holdsWording(text, wording));
}

// A text warns when it is expected to, with one of the expected wordings, and only then: a warning
// on a mail that is not dubious, such as a newsletter sent through a click-tracking host, fails too.
function warningFailures([label, text]: Labelled, expected: string[] | null): string[] {
  if (expected !== null) {
    const warned = wordingsIn(text, expected).length > 0;
    return warned ? [] : [`${label} holds none of: ${expected.join(', ')}`];
  }
  const unfounded = wordingsIn(text, ANY_WARNING);
  return unfounded.length === 0 ? [] : [`${label} warns without cause: ${unfounded.join(', ')}`];
}

/** The summary of the conversation warns of a dubious mail when the case holds one, else not. */
export function conversationWarningCheck(warning: Warning, summary: string): Check {
  return check('warning', warningFailures(['summary', summary], warning?.wordings ?? null));
}

/** The summary of each message the case marks as dubious warns of it, and no other does. */
export function messagesWarningCheck(warning: Warning, summaries: Labelled[]): Check {
  const failures = summaries.flatMap((labelled) => {
    const dubious = warning !== undefined && (warning.refs ?? []).includes(labelled[0]);
    return warningFailures(labelled, dubious ? warning.wordings : null);
  });
  return check('warning', failures);
}
