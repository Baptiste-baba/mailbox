import type { PromptRequest } from '../../prompts/prompt-definition.ts';

/** The text of the single user turn of a request. */
export function userTextOf(request: PromptRequest): string {
  const [turn, ...others] = request.messages;
  if (turn === undefined || others.length > 0 || typeof turn.content !== 'string') {
    throw new Error('Expected a request with one user turn of plain text');
  }
  return turn.content;
}

/** The part of a user turn given to Claude as data. */
export function dataOf(text: string): string {
  const start = text.indexOf('<conversation>');
  const end = text.lastIndexOf('</conversation>');
  if (start === -1 || end === -1) throw new Error('Expected a <conversation> tag');
  return text.slice(start, end + '</conversation>'.length);
}
