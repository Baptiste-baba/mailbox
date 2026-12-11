export type PreparedMessage = {
  /** What Claude knows the message by, its `messageRef`: never a database identifier. */
  ref: string;
  /** The display name the sender gave, empty when none: Claude reads it without any address. */
  fromName: string;
  fromSelf: boolean;
  sentAt: Date;
  text: string;
};

export type FittedMessage = PreparedMessage & { truncated: boolean };

/** What Claude knows the message at this place of its thread by: "m1" for the first. */
export function messageRef(position: number): string {
  return `m${position + 1}`;
}

// A single message beyond this is almost always noise (long disclaimer, forwarded dump).
export const MESSAGE_TEXT_LIMIT = 12_000;
// Keeps a whole-thread summary within a bounded number of tokens.
export const THREAD_TEXT_LIMIT = 60_000;
// Keeps one call summarizing messages in bounded size; longer threads are split into several calls.
export const BATCH_TEXT_LIMIT = 40_000;
// Enough of an old message to recall what it was about once it is no longer read in full.
const SHORTENED_MESSAGE_LENGTH = 400;

type FitLimits = { message: number; thread: number };

function totalLength(messages: FittedMessage[]): number {
  return messages.reduce((sum, message) => sum + message.text.length, 0);
}

function shortenOldest(messages: FittedMessage[], threadLimit: number): FittedMessage[] {
  const result = [...messages];
  let total = totalLength(result);
  // The newest message is never shortened: it is the one the reader is waiting for.
  for (let index = 0; index < result.length - 1 && total > threadLimit; index++) {
    const message = result[index];
    if (message === undefined || message.text.length <= SHORTENED_MESSAGE_LENGTH) continue;
    total -= message.text.length - SHORTENED_MESSAGE_LENGTH;
    result[index] = {
      ...message,
      text: message.text.slice(0, SHORTENED_MESSAGE_LENGTH),
      truncated: true,
    };
  }
  return result;
}

/**
 * A prepared text as far as `fitThread` ever lets it reach Claude, with one character more that
 * tells it the text went on: whoever holds the messages of a long thread need keep no more.
 */
export function sendableText(text: string): string {
  return text.slice(0, MESSAGE_TEXT_LIMIT + 1);
}

export function fitThread(
  messages: PreparedMessage[],
  limits: FitLimits = { message: MESSAGE_TEXT_LIMIT, thread: THREAD_TEXT_LIMIT },
): { messages: FittedMessage[]; omittedCount: number } {
  const cut = messages.map((message) => ({
    ...message,
    text: message.text.slice(0, limits.message),
    truncated: message.text.length > limits.message,
  }));
  const shortened = shortenOldest(cut, limits.thread);
  let omittedCount = 0;
  let total = totalLength(shortened);
  while (total > limits.thread && omittedCount < shortened.length - 1) {
    total -= shortened[omittedCount]?.text.length ?? 0;
    omittedCount++;
  }
  return { messages: shortened.slice(omittedCount), omittedCount };
}

export function splitIntoBatches(
  messages: FittedMessage[],
  limit: number = BATCH_TEXT_LIMIT,
): FittedMessage[][] {
  const batches: FittedMessage[][] = [];
  let batchLength = 0;
  for (const message of messages) {
    const current = batches.at(-1);
    if (current === undefined || batchLength + message.text.length > limit) {
      batches.push([message]);
      batchLength = message.text.length;
    } else {
      current.push(message);
      batchLength += message.text.length;
    }
  }
  return batches;
}

/** The messages one call summarizes, and the one just before them, which helps understand them. */
export type MessageBatch = { messages: FittedMessage[]; context: FittedMessage | null };

/**
 * The calls that summarize the messages of a thread that `isWanted` picks by ref, in the order of
 * the thread. Each call has for context the message just before its first, wanted or not, so that
 * a reply such as "Ok pour moi" makes sense.
 */
export function messageBatches(
  messages: PreparedMessage[],
  isWanted: (ref: string) => boolean,
): MessageBatch[] {
  // Each message is bounded on its own: a batch holds as many as its limit allows.
  const unbounded = { message: MESSAGE_TEXT_LIMIT, thread: Number.POSITIVE_INFINITY };
  const fitted = fitThread(messages, unbounded).messages;
  const wanted = fitted.filter((message) => isWanted(message.ref));
  return splitIntoBatches(wanted).map((batch) => {
    const first = fitted.findIndex((message) => message.ref === batch[0]?.ref);
    return { messages: batch, context: fitted[first - 1] ?? null };
  });
}
