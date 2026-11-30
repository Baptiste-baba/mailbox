import { type Database, message } from '@mailbox/db';
import { AppError, type MessageBody } from '@mailbox/shared';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DATABASE } from '../database/database.module.ts';
import { isStoredId } from '../database/stored-id.ts';

@Injectable()
export class MessagesService {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  /** @throws AppError MESSAGE_NOT_FOUND */
  async body(messageId: string): Promise<MessageBody> {
    const [stored] = isStoredId(messageId)
      ? await this.database
          .select({ html: message.bodyHtml })
          .from(message)
          .where(eq(message.id, messageId))
      : [];
    if (stored === undefined) {
      throw new AppError('MESSAGE_NOT_FOUND', 'Message not found', { details: { messageId } });
    }
    return stored;
  }
}
