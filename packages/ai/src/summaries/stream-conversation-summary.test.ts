import { AppError } from '@mailbox/shared';
import { describe, expect, it } from 'vitest';
import { CallLimiter } from '../claude/call-limiter.ts';
import { CONVERSATION_SUMMARY, type ConversationDraft } from '../prompts/conversation-summary.ts';
import { claudeUnderTest } from '../testing/fixtures/claude-under-test.ts';
import { SAMPLE_MESSAGES, SAMPLE_SUBJECT } from '../testing/fixtures/sample-thread.ts';
import {
  type ConversationOutcome,
  streamConversationSummary,
} from './stream-conversation-summary.ts';

const INPUT = {
  subject: SAMPLE_SUBJECT,
  messages: SAMPLE_MESSAGES,
  omittedCount: 0,
  timeZone: 'Europe/Paris',
};
const signal = new AbortController().signal;
const SUMMARY = 'Paul envoie le bail.';
const EXPECTED = 'Renvoie-le signé avant vendredi 11 décembre.';
const TOO_LONG = `<resume>${'a'.repeat(701)}</resume>`;

async function readAll(summary: AsyncGenerator<ConversationDraft, ConversationOutcome>) {
  const drafts: ConversationDraft[] = [];
  for (let step = await summary.next(); ; step = await summary.next()) {
    if (step.done) return { drafts, outcome: step.value };
    drafts.push(step.value);
  }
}

function draft(summary: string, expectedOfYou: string | null = null): ConversationDraft {
  return { summary, expectedOfYou, complete: false };
}

function logFields(lines: string[]): unknown[] {
  return lines.map((line) => JSON.parse(line));
}

describe('streamConversationSummary', () => {
  it('gives the summary as it is written, then whole', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.reply([
      '<resume>Paul ',
      'envoie le bail.',
      '</resume>\n<a_toi>Renvoie-le ',
      'signé avant vendredi 11 décembre.</a_toi>',
    ]);

    const { drafts, outcome } = await readAll(
      streamConversationSummary(deps, CONVERSATION_SUMMARY, INPUT, signal),
    );

    expect(drafts).toEqual([
      draft('Paul'),
      draft(SUMMARY),
      draft(SUMMARY, 'Renvoie-le'),
      draft(SUMMARY, EXPECTED),
    ]);
    expect(outcome).toEqual({ outcome: 'summarized', summary: SUMMARY, expectedOfYou: EXPECTED });
    expect(fake.requests).toHaveLength(1);
  });

  it('reports a summary Claude declines to write', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.refuse();

    expect(
      await readAll(streamConversationSummary(deps, CONVERSATION_SUMMARY, INPUT, signal)),
    ).toEqual({
      drafts: [],
      outcome: { outcome: 'refused' },
    });
    expect(fake.requests).toHaveLength(1);
  });
});

describe('streamConversationSummary on an invalid answer', () => {
  it('asks once more, the text shown starting again from nothing', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.reply(['<resume>Paul ', 'envoie le bail.'], 'max_tokens');
    fake.reply([`<resume>${SUMMARY}</resume>`]);

    const { drafts, outcome } = await readAll(
      streamConversationSummary(deps, CONVERSATION_SUMMARY, INPUT, signal),
    );

    expect(drafts).toEqual([draft('Paul'), draft(SUMMARY), draft(''), draft(SUMMARY)]);
    expect(outcome).toEqual({ outcome: 'summarized', summary: SUMMARY, expectedOfYou: null });
    expect(fake.requests).toHaveLength(2);
  });

  it('gives up after a second invalid answer', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.reply([TOO_LONG]);
    fake.reply([TOO_LONG]);
    fake.reply([`<resume>${SUMMARY}</resume>`]);

    const { outcome } = await readAll(
      streamConversationSummary(deps, CONVERSATION_SUMMARY, INPUT, signal),
    );

    expect(outcome).toEqual({ outcome: 'invalid_output' });
    expect(fake.requests).toHaveLength(2);
  });
});

describe('streamConversationSummary when the call fails', () => {
  it('throws the error of the app for an exhausted credit', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.fail(402, 'billing_error');

    const failure = readAll(streamConversationSummary(deps, CONVERSATION_SUMMARY, INPUT, signal));

    await expect(failure).rejects.toBeInstanceOf(AppError);
    await expect(failure).rejects.toMatchObject({ code: 'AI_CREDIT_EXHAUSTED' });
  });

  it('reports Claude unavailable when the stream breaks off, and logs why', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    fake.reply(['<resume>Paul '], 'overload');
    const summary = streamConversationSummary(deps, CONVERSATION_SUMMARY, INPUT, signal);

    expect(await summary.next()).toEqual({ value: draft('Paul'), done: false });

    await expect(summary.next()).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    expect(logFields(logLines)).toEqual([
      expect.objectContaining({
        outcome: 'failed',
        failure: { error: 'APIError', status: null, type: 'overloaded_error', errorCode: null },
      }),
    ]);
  });

  it('stops writing when its signal is cut, and logs the call as cut', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    fake.reply(['<resume>Paul '], 'stall');
    const leaving = new AbortController();
    const summary = streamConversationSummary(deps, CONVERSATION_SUMMARY, INPUT, leaving.signal);

    expect(await summary.next()).toEqual({ value: draft('Paul'), done: false });
    leaving.abort();

    await expect(summary.next()).rejects.toMatchObject({ name: 'APIUserAbortError' });
    expect(logFields(logLines)).toEqual([expect.objectContaining({ outcome: 'aborted' })]);
  });
});

describe('streamConversationSummary and the end of a call', () => {
  it('cuts a stream still open at its deadline, reports Claude unavailable, frees its place', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    const limited = { ...deps, limiter: new CallLimiter(1), callDeadlineMs: 50 };
    fake.reply(['<resume>Paul '], 'stall');
    fake.reply([`<resume>${SUMMARY}</resume>`]);

    const late = readAll(streamConversationSummary(limited, CONVERSATION_SUMMARY, INPUT, signal));

    await expect(late).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    expect(fake.requests[0]?.signal?.aborted).toBe(true);
    expect(logFields(logLines)).toEqual([expect.objectContaining({ outcome: 'failed' })]);
    const next = await readAll(
      streamConversationSummary(limited, CONVERSATION_SUMMARY, INPUT, signal),
    );
    expect(next.outcome).toMatchObject({ outcome: 'summarized' });
  });

  it('cuts the request and frees its place when the reader stops reading', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    const limited = { ...deps, limiter: new CallLimiter(1) };
    fake.reply(['<resume>Paul '], 'stall');

    for await (const shown of streamConversationSummary(
      limited,
      CONVERSATION_SUMMARY,
      INPUT,
      signal,
    )) {
      expect(shown).toEqual(draft('Paul'));
      break;
    }

    expect(fake.requests[0]?.signal?.aborted).toBe(true);
    expect(logFields(logLines)).toEqual([expect.objectContaining({ outcome: 'aborted' })]);
    expect(await limited.limiter.run(signal, () => Promise.resolve('next'))).toBe('next');
  });
});

describe('streamConversationSummary and what it sends', () => {
  it('asks the model of the prompt, with no tool and no sampling parameter', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.reply([`<resume>${SUMMARY}</resume>`]);
    await readAll(streamConversationSummary(deps, CONVERSATION_SUMMARY, INPUT, signal));

    const request = fake.requests[0]?.body;
    expect(request).toHaveProperty('model', 'claude-opus-5-5');
    expect(request).toHaveProperty('max_tokens', 2000);
    expect(request).toHaveProperty('output_config', { effort: 'low' });
    expect(request).toHaveProperty('fallbacks', 'default');
    expect(request).toHaveProperty('stream', true);
    for (const absent of ['tools', 'tool_choice', 'thinking', 'temperature', 'top_p', 'top_k']) {
      expect(request).not.toHaveProperty(absent);
    }
  });

  it('logs each call without anything of the mail', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    fake.reply([`<resume>${SUMMARY}</resume><a_toi>${EXPECTED}</a_toi>`]);
    await readAll(streamConversationSummary(deps, CONVERSATION_SUMMARY, INPUT, signal));

    expect(logFields(logLines)).toEqual([
      expect.objectContaining({
        prompt: 'conversation-summary',
        version: CONVERSATION_SUMMARY.version,
        model: 'claude-opus-5-5',
        inputTokens: expect.any(Number),
        outputTokens: expect.any(Number),
        durationMs: expect.any(Number),
        outcome: 'summarized',
      }),
    ]);
    const mailParts = [SAMPLE_SUBJECT, SUMMARY, EXPECTED, 'Paul Mercier', 'Camille Durand'];
    for (const part of [...mailParts, ...SAMPLE_MESSAGES.map((message) => message.text)]) {
      expect(logLines.join('')).not.toContain(part);
    }
  });
});

describe('streamConversationSummary and the prompt it is given', () => {
  it('asks and logs the model of the prompt it is given', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    fake.reply([`<resume>${SUMMARY}</resume>`]);
    const onHaiku = streamConversationSummary(
      deps,
      { ...CONVERSATION_SUMMARY, model: 'claude-haiku-5-5' },
      INPUT,
      signal,
    );
    await readAll(onHaiku);

    expect(fake.requests[0]?.body).toHaveProperty('model', 'claude-haiku-5-5');
    expect(logFields(logLines)).toEqual([expect.objectContaining({ model: 'claude-haiku-5-5' })]);
  });
});
