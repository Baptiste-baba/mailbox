import { describe, expect, it } from 'vitest';
import {
  fitThread,
  MESSAGE_TEXT_LIMIT,
  messageBatches,
  messageRef,
  type PreparedMessage,
  sendableText,
  splitIntoBatches,
  THREAD_TEXT_LIMIT,
} from './fit-thread.ts';

function buildMessages(count: number, length: number): PreparedMessage[] {
  return Array.from({ length: count }, (_, index) => ({
    ref: `m${index + 1}`,
    fromName: 'Camille',
    fromSelf: false,
    sentAt: new Date(Date.UTC(2026, 10, 1 + index)),
    text: `${index + 1}:`.padEnd(length, 'x'),
  }));
}

describe('fitThread', () => {
  it('leaves a short thread untouched', () => {
    const result = fitThread(buildMessages(3, 100));
    expect(result.omittedCount).toBe(0);
    expect(result.messages.map((message) => message.truncated)).toEqual([false, false, false]);
  });

  it('cuts each message to the per-message limit and marks it', () => {
    const [message] = fitThread(buildMessages(1, MESSAGE_TEXT_LIMIT + 500)).messages;
    expect(message?.text).toHaveLength(MESSAGE_TEXT_LIMIT);
    expect(message?.truncated).toBe(true);
  });
});

describe('fitThread on a long thread', () => {
  it('shortens the oldest messages of a long thread first and keeps the newest whole', () => {
    const { messages, omittedCount } = fitThread(buildMessages(30, 3000));
    const total = messages.reduce((sum, message) => sum + message.text.length, 0);
    expect(total).toBeLessThanOrEqual(THREAD_TEXT_LIMIT);
    expect(omittedCount).toBe(0);
    expect(messages).toHaveLength(30);
    expect(messages.filter((message) => message.truncated)).toHaveLength(12);
    expect(messages.slice(0, 12).every((message) => message.text.length === 400)).toBe(true);
    expect(messages.at(-1)).toMatchObject({ ref: 'm30', truncated: false });
    expect(messages.at(-1)?.text).toHaveLength(3000);
  });

  it('drops the oldest messages once everything older is already shortened', () => {
    const { messages, omittedCount } = fitThread(buildMessages(30, 3000), {
      message: 12_000,
      thread: 10_000,
    });
    expect(omittedCount).toBe(12);
    expect(messages.map((message) => message.ref)).toEqual(
      Array.from({ length: 18 }, (_, index) => `m${index + 13}`),
    );
    expect(messages.slice(0, -1).every((message) => message.text.length === 400)).toBe(true);
    expect(messages.at(-1)?.text).toHaveLength(3000);
  });

  it('shortens from the oldest and stops as soon as the thread fits', () => {
    const { messages, omittedCount } = fitThread(buildMessages(21, 3000));
    expect(omittedCount).toBe(0);
    expect(messages[0]?.truncated).toBe(true);
    expect(messages.at(-1)?.truncated).toBe(false);
  });

  it('keeps the newest message even when it alone exceeds the thread limit', () => {
    const { messages, omittedCount } = fitThread(buildMessages(3, 500), {
      message: 500,
      thread: 100,
    });
    expect(messages).toHaveLength(1);
    expect(messages[0]?.ref).toBe('m3');
    expect(omittedCount).toBe(2);
  });

  it('returns nothing for an empty thread', () => {
    expect(fitThread([])).toEqual({ messages: [], omittedCount: 0 });
  });
});

describe('splitIntoBatches', () => {
  it('splits 25 messages of 5 000 characters into 4 consecutive batches under the limit', () => {
    const fitted = fitThread(buildMessages(25, 5000), { message: 12_000, thread: 1_000_000 });
    const batches = splitIntoBatches(fitted.messages);
    expect(batches).toHaveLength(4);
    expect(batches.flat().map((message) => message.ref)).toEqual(
      fitted.messages.map((message) => message.ref),
    );
    for (const batch of batches) {
      expect(batch.reduce((sum, message) => sum + message.text.length, 0)).toBeLessThanOrEqual(
        40_000,
      );
    }
  });

  it('puts a message longer than the limit in a batch of its own', () => {
    const fitted = fitThread(buildMessages(3, 300), { message: 300, thread: 10_000 }).messages;
    const batches = splitIntoBatches(fitted, 200);
    expect(batches.map((batch) => batch.length)).toEqual([1, 1, 1]);
  });

  it('returns no batch for no message', () => {
    expect(splitIntoBatches([])).toEqual([]);
  });
});

describe('messageRef', () => {
  it('names a message by its place in its thread, from m1', () => {
    expect([0, 1, 24].map(messageRef)).toEqual(['m1', 'm2', 'm25']);
  });
});

describe('messageBatches', () => {
  const refsOf = (messages: { ref: string }[]) => messages.map((message) => message.ref);

  it('gives each batch, as context, the message just before its first, even one not wanted', () => {
    const batches = messageBatches(buildMessages(6, 11_000), (ref) => ref !== 'm1');

    expect(batches.map((batch) => refsOf(batch.messages))).toEqual([
      ['m2', 'm3', 'm4'],
      ['m5', 'm6'],
    ]);
    expect(batches.map((batch) => batch.context?.ref)).toEqual(['m1', 'm4']);
  });

  it('bounds each message on its own, and gives the first batch of a thread no context', () => {
    const [batch] = messageBatches(buildMessages(1, MESSAGE_TEXT_LIMIT + 500), () => true);

    expect(batch?.context).toBeNull();
    expect(batch?.messages[0]?.text).toHaveLength(MESSAGE_TEXT_LIMIT);
    expect(batch?.messages[0]?.truncated).toBe(true);
  });
});

describe('sendableText', () => {
  it('keeps of a long text what fitThread sends, and that the text went on', () => {
    for (const length of [MESSAGE_TEXT_LIMIT * 3, MESSAGE_TEXT_LIMIT + 1]) {
      const whole = buildMessages(1, length);
      const bounded = whole.map((message) => ({ ...message, text: sendableText(message.text) }));
      expect(bounded[0]?.text.length).toBeLessThanOrEqual(MESSAGE_TEXT_LIMIT + 1);
      expect(fitThread(bounded)).toEqual(fitThread(whole));
    }
  });

  it('leaves a text that fits as it is', () => {
    const text = 'x'.repeat(MESSAGE_TEXT_LIMIT);
    expect(sendableText(text)).toBe(text);
  });
});
