import type { FittedMessage } from '../mail-text/fit-thread.ts';
import { formatPromptDate } from './prompt-date.ts';

// Escaped as in XML, a mail can neither close the tag that holds it nor open a tag of its own, such
// as a message the owner would seem to have written: none of its words gets outside of its data.
function escapeText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// Nor can a sender name end its attribute to add others.
function escapeAttribute(value: string): string {
  return escapeText(value).replaceAll('"', '&quot;');
}

/** A message of a thread as Claude reads it: data in a tag that says who wrote it, and when. */
export function renderMessageAsData(message: FittedMessage, timeZone: string): string {
  const attributes = [
    `ref="${message.ref}"`,
    `de="${escapeAttribute(message.fromName)}"`,
    `moi="${message.fromSelf ? 'oui' : 'non'}"`,
    `date="${formatPromptDate(message.sentAt, timeZone)}"`,
    `tronque="${message.truncated ? 'oui' : 'non'}"`,
  ];
  return `<message ${attributes.join(' ')}>\n${escapeText(message.text)}\n</message>`;
}

/** The subject of a thread, mail content like the rest. */
export function renderSubjectAsData(subject: string): string {
  return `<sujet>${escapeText(subject)}</sujet>`;
}
