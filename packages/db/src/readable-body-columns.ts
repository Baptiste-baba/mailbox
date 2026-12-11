import { sql } from 'drizzle-orm';
import { message } from './schema/message.ts';

/**
 * The body of a message to read as text, as far as `maxLength` characters: its text body, and its
 * HTML body only when it has no text one, HTML being by far the heaviest column. To select from
 * `message`.
 */
export function readableBodyColumns(maxLength: number) {
  return {
    text: sql<string | null>`left(${message.bodyText}, ${maxLength})`,
    html: sql<string | null>`case when ${message.bodyText} is null
      then left(${message.bodyHtml}, ${maxLength}) end`,
  };
}
