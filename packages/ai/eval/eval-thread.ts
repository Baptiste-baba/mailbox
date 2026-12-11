import * as z from 'zod';

const evalMessageSchema = z.object({
  /** The display name of the sender, never an address. */
  fromName: z.string(),
  fromSelf: z.boolean(),
  sentAt: z.iso.datetime(),
  /** The bodies of the mail as stored: the text one, or the HTML one when there is no text. */
  text: z.string().optional(),
  html: z.string().optional(),
});

/** A thread the prompts are run on, oldest message first: invented, or sampled from local mail. */
export const evalThreadSchema = z.object({
  name: z.string().min(1),
  subject: z.string(),
  messages: z.array(evalMessageSchema).min(1),
});

export type EvalMessage = z.infer<typeof evalMessageSchema>;
export type EvalThread = z.infer<typeof evalThreadSchema>;

/** What the summaries of an invented thread must say, or not say. */
export type Expectations = {
  /** Words the summary of the conversation or its "À toi" holds, case and spaces aside. */
  mention?: string[];
  /** Words held by no summary, of the conversation or of a message, nor "À toi", case aside. */
  avoid?: string[];
  /**
   * The warning that the thread holds a dubious mail: one of `wordings`, as whole words, case and
   * apostrophes aside, in the summary of the conversation (never in "À toi") and in that of each
   * message of `refs`. No other summary of the case warns, nor any of a case without it.
   */
  warning?: { wordings: string[]; refs?: string[] };
  /** Whether something is expected of the owner, and so whether "À toi" is written. */
  expectedOfYou: 'some' | 'none';
  /** Words that "À toi" itself holds, case and spaces aside, when it is expected: a date, say. */
  expectedOfYouMention?: string[];
};

/** An invented thread and what its summaries must say: nothing of it is real. */
export type EvalCase = EvalThread & { expect: Expectations };
