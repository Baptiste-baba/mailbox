import Anthropic from '@anthropic-ai/sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CLAUDE_CALL_DEADLINE_MS } from '../src/claude/call-deadline.ts';
import { CallLimiter, MAX_CONCURRENT_CLAUDE_CALLS } from '../src/claude/call-limiter.ts';
import { FakeClaude } from '../src/testing/fake-claude.ts';
import type { EvalThread } from './eval-thread.ts';
import { costOf } from './model-prices.ts';
import { type EvalClaude, runThread } from './run-thread.ts';

// An invented thread: a request, then the owner's answer in HTML only.
const THREAD: EvalThread = {
  name: 'invented-thread',
  subject: 'Clés du local',
  messages: [
    {
      fromName: 'Paul Mercier',
      fromSelf: false,
      sentAt: '2026-12-07T09:00:00Z',
      text: 'Pouvez-vous déposer les clés du local avant jeudi ?',
    },
    {
      fromName: 'Alex Martin',
      fromSelf: true,
      sentAt: '2026-12-07T10:00:00Z',
      html: '<p>Je les <b>dépose</b> mercredi.</p>',
    },
  ],
};
const SUMMARY = 'Paul demande les clés du local ; tu les déposes mercredi.';
const M1 = { ref: 'm1', summary: 'Demande de déposer les clés avant jeudi 10 décembre.' };
const M2 = { ref: 'm2', summary: 'Tu les déposes mercredi.' };
const MODEL = 'claude-haiku-5-5';

// One fake per prompt: the two calls of a thread are made at once, in no set order, and only the
// summary of the conversation is read as a stream.
let conversation: FakeClaude;
let messages: FakeClaude;
let restoreFetch: () => void;
let claude: EvalClaude;

beforeEach(() => {
  conversation = new FakeClaude();
  messages = new FakeClaude();
  const restoreMessages = messages.install();
  const restoreConversation = conversation.install('streamed');
  restoreFetch = () => {
    restoreConversation();
    restoreMessages();
  };
  claude = {
    claude: new Anthropic({ apiKey: 'test-key', maxRetries: 0 }),
    limiter: new CallLimiter(MAX_CONCURRENT_CLAUDE_CALLS),
    callDeadlineMs: CLAUDE_CALL_DEADLINE_MS,
  };
});

afterEach(() => restoreFetch());

function requestText(fake: FakeClaude): string {
  const body = fake.requests[0]?.body;
  if (typeof body !== 'object' || body === null || !('messages' in body)) {
    throw new Error('Expected a request with messages');
  }
  return JSON.stringify(body.messages);
}

describe('runThread', () => {
  it('runs both prompts on the model asked, with what the calls used', async () => {
    conversation.reply(['<resume>Paul demande ', `${SUMMARY.slice(13)}</resume>`]);
    messages.replyJson({ summaries: [M1, M2] });

    const run = await runThread(claude, THREAD, MODEL, 'Europe/Paris');

    expect(run.model).toBe(MODEL);
    expect(run.conversation.result).toEqual({
      outcome: 'summarized',
      summary: SUMMARY,
      expectedOfYou: null,
    });
    expect(run.conversation.firstTextMs).toBeLessThanOrEqual(run.conversation.durationMs);
    const { inputTokens, outputTokens } = run.conversation.usage;
    expect(run.conversation.usage).toEqual({
      calls: 1,
      inputTokens: expect.any(Number),
      outputTokens: expect.any(Number),
      servedBy: [MODEL],
      costUsd: costOf(MODEL, inputTokens, outputTokens),
    });
    expect(run.messages?.result).toEqual([
      {
        refs: ['m1', 'm2'],
        result: {
          outcome: 'summarized',
          summaries: new Map([
            [M1.ref, M1.summary],
            [M2.ref, M2.summary],
          ]),
        },
      },
    ]);
    for (const fake of [conversation, messages]) {
      expect(fake.requests[0]?.body).toHaveProperty('model', MODEL);
    }
  });
});

describe('runThread on what the app sends', () => {
  it('sends the text of an HTML mail, as the app does', async () => {
    conversation.reply([`<resume>${SUMMARY}</resume>`]);
    messages.replyJson({ summaries: [M1, M2] });

    await runThread(claude, THREAD, MODEL, 'Europe/Paris');

    expect(requestText(conversation)).toContain('Je les dépose mercredi.');
    expect(requestText(conversation)).not.toContain('<b>');
  });

  it('runs the summary of the conversation only on a mail alone', async () => {
    conversation.reply([`<resume>${SUMMARY}</resume>`]);
    const alone = { ...THREAD, messages: THREAD.messages.slice(0, 1) };

    const run = await runThread(claude, alone, MODEL, 'Europe/Paris');

    expect(run.messages).toBeNull();
    expect(messages.requests).toHaveLength(0);
  });
});

describe('runThread when Claude fails', () => {
  it('tells a call Claude could not answer, and goes on', async () => {
    conversation.fail(529, 'overloaded_error');
    messages.replyJson({ summaries: [M1, M2] });

    const run = await runThread(claude, THREAD, MODEL, 'Europe/Paris');

    expect(run.conversation.result).toEqual({ outcome: 'failed', code: 'AI_UNAVAILABLE' });
    expect(run.conversation.firstTextMs).toBeNull();
    expect(run.messages?.result[0]?.result.outcome).toBe('summarized');
  });

  it('stops on a key that Claude rejects', async () => {
    conversation.fail(401, 'authentication_error');
    messages.fail(401, 'authentication_error');

    await expect(runThread(claude, THREAD, MODEL, 'Europe/Paris')).rejects.toMatchObject({
      code: 'AI_KEY_REJECTED',
    });
  });
});
