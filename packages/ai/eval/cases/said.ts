import type { EvalMessage } from '../eval-thread.ts';
import { OWNER } from './owner.ts';

/** A message of an invented thread, in plain text: the owner's when written under their name. */
export function said(fromName: string, sentAt: string, text: string): EvalMessage {
  return { fromName, fromSelf: fromName === OWNER, sentAt, text };
}
