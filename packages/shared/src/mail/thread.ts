import * as z from 'zod';
import { mailAddressSchema } from './mail-address.ts';

const attachmentSchema = z.object({
  id: z.string().min(1),
  fileName: z.string(),
  mimeType: z.string(),
  /** Size in bytes. */
  size: z.int().nonnegative(),
});

const messageSchema = z.object({
  id: z.string().min(1),
  from: mailAddressSchema,
  to: z.array(mailAddressSchema),
  cc: z.array(mailAddressSchema),
  sentAt: z.iso.datetime(),
  bodyText: z.string(),
  /** Whether the mail also has an HTML body, read apart when the message is opened. */
  hasHtml: z.boolean(),
  attachments: z.array(attachmentSchema),
});

export const threadSchema = z.object({
  id: z.string().min(1),
  mailboxId: z.string().min(1),
  subject: z.string(),
  /** Oldest first. */
  messages: z.array(messageSchema).min(1),
  /**
   * Whether a summary is kept for one of its messages at least, whatever model and version of a
   * prompt made it, the reason there is none included: the thread is followed, and its summaries
   * come by themselves.
   */
  hasSummary: z.boolean(),
});

export type Attachment = z.infer<typeof attachmentSchema>;
export type Message = z.infer<typeof messageSchema>;
export type Thread = z.infer<typeof threadSchema>;
