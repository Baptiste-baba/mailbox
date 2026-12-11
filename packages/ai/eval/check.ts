/**
 * An automatic check of what a prompt gave, and what failed it. A check that its heuristic cannot
 * settle, such as the language of "Accepte.", is undetermined: for the reader to judge.
 */
export type Check = {
  name: string;
  outcome: 'passed' | 'failed' | 'undetermined';
  detail: string | null;
};

/** A text and what it is: the summary, "À toi", or the ref of a message. */
export type Labelled = [label: string, text: string];

/** A check, passed when nothing failed it. */
export function check(name: string, failures: string[]): Check {
  return failures.length === 0
    ? { name, outcome: 'passed', detail: null }
    : { name, outcome: 'failed', detail: failures.join('; ') };
}
