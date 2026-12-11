import * as z from 'zod';
import { errorCodeSchema } from '../errors/error-code.ts';

/** Where the app reads the summaries of a thread, as server-sent events. */
export function threadSummariesPath(threadId: string): string {
  return `/threads/${threadId}/summaries`;
}

function isKnownTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    // Intl throws a RangeError for a name it does not know: that is the answer, not a failure.
    return false;
  }
}

/** An IANA name such as "Europe/Paris", the way the summaries write the dates of a thread. */
export const timeZoneSchema = z.string().refine(isKnownTimeZone, 'Unknown time zone');

export const summariesQuerySchema = z.object({
  timeZone: timeZoneSchema,
  /**
   * True for a click on « Résumer »: what is missing is made at once. Without it, only a thread
   * summarized before has what is missing made, once shown for a moment: browsing costs nothing.
   */
  ask: z.stringbool().default(false),
});

/**
 * How often the api tells a heartbeat while a stream of summaries is open, Claude silent or not: a
 * reader that hears nothing for several of these knows the connection is dead.
 */
export const SUMMARIES_HEARTBEAT_MS = 5000;

/** The summaries of a thread, told as they come: the conversation grows, the messages come in batches. */
export const summaryEventSchema = z.discriminatedUnion('type', [
  z.object({
    /** Sent at each advance of the text, then once more with `complete` true. */
    type: z.literal('conversation'),
    summary: z.string(),
    expectedOfYou: z.string().nullable(),
    complete: z.boolean(),
  }),
  z.object({
    /** The conversation has no summary and will not get one. */
    type: z.literal('conversationMissing'),
  }),
  z.object({
    type: z.literal('messages'),
    summaries: z.array(
      z.object({
        messageId: z.string().min(1),
        /** Null when this message has no summary and will not get one. */
        summary: z.string().nullable(),
      }),
    ),
  }),
  z.object({
    /** Tells the reader the stream is alive: nothing to do. */
    type: z.literal('heartbeat'),
  }),
  z.object({
    /** The thread was never summarized and its summaries were not asked for: the stream ends. */
    type: z.literal('notRequested'),
  }),
  z.object({
    type: z.literal('failed'),
    part: z.enum(['conversation', 'messages']),
    code: errorCodeSchema.extract(['AI_CREDIT_EXHAUSTED', 'AI_UNAVAILABLE', 'AI_KEY_REJECTED']),
  }),
]);

export type SummariesQuery = z.infer<typeof summariesQuerySchema>;
export type SummaryEvent = z.infer<typeof summaryEventSchema>;
