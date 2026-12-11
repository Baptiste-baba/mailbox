import type { SummaryEvent } from '@mailbox/shared';
import { describe, expect, test } from 'vitest';
import {
  holdsWritten,
  initialSummaries,
  nextSummaries,
  type SummariesAction,
  type SummariesState,
} from './summaries-state.ts';

const thread = ['m1', 'm2', 'm3'];
const conversation: SummaryEvent = {
  type: 'conversation',
  summary: 'Le contrat est prêt.',
  expectedOfYou: 'Signer le contrat.',
  complete: true,
};
const messages: SummaryEvent = {
  type: 'messages',
  summaries: [
    { messageId: 'm1', summary: 'Nadia envoie le contrat.' },
    { messageId: 'm2', summary: null },
  ],
};

function after(actions: SummariesAction[], start = initialSummaries(thread)): SummariesState {
  return actions.reduce(nextSummaries, start);
}

const told = (event: SummaryEvent): SummariesAction => ({ type: 'told', event });

describe('summaries state, as the stream tells', () => {
  test('waits for every summary as the stream opens; a mail alone has none for its messages', () => {
    expect(initialSummaries(thread)).toEqual({
      conversation: { status: 'waiting' },
      messages: new Map(thread.map((id) => [id, { status: 'waiting' }])),
      lastMessageId: 'm3',
      streaming: true,
    });
    expect(initialSummaries(['m1']).messages).toEqual(new Map());
  });

  test('ends the same whatever part is told first', () => {
    expect(after([told(conversation), told(messages)])).toEqual(
      after([told(messages), told(conversation)]),
    );
    expect(after([told(messages)]).messages).toEqual(
      new Map([
        ['m1', { status: 'done', summary: 'Nadia envoie le contrat.', expectedOfYou: null }],
        ['m2', { status: 'missing' }],
        ['m3', { status: 'waiting' }],
      ]),
    );
  });

  test('fails the messages not told yet, and those only, when their part fails', () => {
    const failed = after([
      told(messages),
      told({ type: 'failed', part: 'messages', code: 'AI_CREDIT_EXHAUSTED' }),
    ]);

    expect(failed.messages.get('m1')?.status).toBe('done');
    expect(failed.messages.get('m3')).toEqual({ status: 'failed', code: 'AI_CREDIT_EXHAUSTED' });
    expect(failed.conversation).toEqual({ status: 'waiting' });
  });
});

describe('summaries state, as the stream goes on and ends', () => {
  test('changes nothing on a heartbeat', () => {
    const state = after([told(messages)]);

    expect(nextSummaries(state, told({ type: 'heartbeat' }))).toBe(state);
  });

  test('tells unavailable what the stream did not tell before it ended, and stops streaming', () => {
    const draft = { ...conversation, complete: false };
    const ended = after([told(draft), told(messages), { type: 'ended' }]);

    expect(ended.conversation).toEqual({ status: 'failed', code: 'AI_UNAVAILABLE' });
    expect(ended.messages.get('m1')?.status).toBe('done');
    expect(ended.messages.get('m3')).toEqual({ status: 'failed', code: 'AI_UNAVAILABLE' });
    expect(ended.streaming).toBe(false);
  });
});

describe('summaries state, as the stream opens again', () => {
  test('keeps what is still valid for the same last message, and asks again for the rest', () => {
    const failedMessages: SummaryEvent = {
      type: 'failed',
      part: 'messages',
      code: 'AI_UNAVAILABLE',
    };
    const ended = after([
      told(conversation),
      told(messages),
      told(failedMessages),
      { type: 'ended' },
    ]);

    const reopened = nextSummaries(ended, { type: 'opened', messageIds: thread });

    expect(reopened.conversation).toEqual(ended.conversation);
    expect(reopened.messages.get('m1')).toEqual(ended.messages.get('m1'));
    expect(reopened.messages.get('m2')).toEqual({ status: 'missing' });
    expect(reopened.messages.get('m3')).toEqual({ status: 'waiting' });
    expect(reopened.streaming).toBe(true);
  });
});

describe('summaries state, as the stream opens again after a reply', () => {
  test('keeps the summary of the conversation in sight after a reply, until a new one is written', () => {
    const done = after([told(conversation), { type: 'ended' }]);

    const reopened = nextSummaries(done, { type: 'opened', messageIds: [...thread, 'm4'] });
    const draft: SummaryEvent = {
      type: 'conversation',
      summary: 'Alex signe',
      expectedOfYou: null,
      complete: false,
    };
    const rewritten = nextSummaries(reopened, told(draft));

    expect(reopened.conversation).toEqual({
      status: 'writing',
      summary: 'Le contrat est prêt.',
      expectedOfYou: 'Signer le contrat.',
    });
    expect(reopened.messages.get('m4')).toEqual({ status: 'waiting' });
    expect(rewritten.conversation).toEqual({
      status: 'writing',
      summary: 'Alex signe',
      expectedOfYou: null,
    });
  });

  test('asks again for a conversation missing or failed once a reply came', () => {
    const missing = after([told({ type: 'conversationMissing' }), { type: 'ended' }]);
    const failed = after([
      told({ type: 'failed', part: 'conversation', code: 'AI_UNAVAILABLE' }),
      { type: 'ended' },
    ]);

    for (const state of [missing, failed]) {
      const reopened = nextSummaries(state, { type: 'opened', messageIds: [...thread, 'm4'] });
      expect(reopened.conversation).toEqual({ status: 'waiting' });
    }
    expect(nextSummaries(failed, { type: 'opened', messageIds: thread }).conversation).toEqual({
      status: 'waiting',
    });
  });
});

describe('summaries state, what it holds', () => {
  test('holds a summary once one is written or settled as missing, not while waiting or failed', () => {
    const failed = after([told({ type: 'failed', part: 'conversation', code: 'AI_UNAVAILABLE' })]);

    expect(holdsWritten(initialSummaries(thread))).toBe(false);
    expect(holdsWritten(after([{ type: 'ended' }]))).toBe(false);
    expect(holdsWritten(failed)).toBe(false);
    expect(holdsWritten(after([told({ ...conversation, complete: false })]))).toBe(true);
    expect(holdsWritten(after([told(messages)]))).toBe(true);
    expect(holdsWritten(after([told({ type: 'conversationMissing' })]))).toBe(true);
  });
});
