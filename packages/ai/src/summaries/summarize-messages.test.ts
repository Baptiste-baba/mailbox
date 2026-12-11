import { describe, expect, it, vi } from 'vitest';
import { MESSAGE_SUMMARIES } from '../prompts/message-summaries.ts';
import { claudeUnderTest } from '../testing/fixtures/claude-under-test.ts';
import { SAMPLE_MESSAGES, SAMPLE_SUBJECT } from '../testing/fixtures/sample-thread.ts';
import { summarizeMessages } from './summarize-messages.ts';

const [FIRST, ...LATER] = SAMPLE_MESSAGES;
const INPUT = {
  subject: SAMPLE_SUBJECT,
  context: FIRST ?? null,
  messages: LATER,
  timeZone: 'Europe/Paris',
};
const signal = new AbortController().signal;
const M2 = { ref: 'm2', summary: 'Tu acceptes et demandes le projet de bail.' };
const M3 = { ref: 'm3', summary: 'Envoie le projet de bail à renvoyer signé avant vendredi.' };

describe('summarizeMessages', () => {
  it('gives one summary per message of the batch', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.replyJson({ summaries: [M2, M3] });

    expect(await summarizeMessages(deps, MESSAGE_SUMMARIES, INPUT, signal)).toEqual({
      outcome: 'summarized',
      summaries: new Map([
        ['m2', M2.summary],
        ['m3', M3.summary],
      ]),
    });
    expect(fake.requests).toHaveLength(1);
  });

  it('asks once more when a message is missing from the answer', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.replyJson({ summaries: [M2] });
    fake.replyJson({ summaries: [M2, M3] });

    const result = await summarizeMessages(deps, MESSAGE_SUMMARIES, INPUT, signal);

    expect(result.outcome).toBe('summarized');
    expect(fake.requests).toHaveLength(2);
  });

  it('gives up after a second invalid answer', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.replyJson({ summaries: [M2] });
    fake.reply(['{"summaries": ['], 'max_tokens');

    expect(await summarizeMessages(deps, MESSAGE_SUMMARIES, INPUT, signal)).toEqual({
      outcome: 'invalid_output',
    });
    expect(fake.requests).toHaveLength(2);
  });
});

describe('summarizeMessages when Claude does not summarize', () => {
  it('reports messages Claude declines to summarize', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.refuse();

    expect(await summarizeMessages(deps, MESSAGE_SUMMARIES, INPUT, signal)).toEqual({
      outcome: 'refused',
    });
    expect(fake.requests).toHaveLength(1);
  });

  it('throws the error of the app when Claude is unavailable', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.fail(529, 'overloaded_error');

    await expect(summarizeMessages(deps, MESSAGE_SUMMARIES, INPUT, signal)).rejects.toMatchObject({
      code: 'AI_UNAVAILABLE',
    });
  });
});

describe('summarizeMessages when the call is cut', () => {
  it('lets the abort of its signal through, and logs the call as cut', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    fake.reply(['{"summaries": ['], 'stall');
    const leaving = new AbortController();
    const summarizing = summarizeMessages(deps, MESSAGE_SUMMARIES, INPUT, leaving.signal);
    await vi.waitFor(() => expect(fake.requests).toHaveLength(1));

    leaving.abort();

    await expect(summarizing).rejects.toMatchObject({ name: 'APIUserAbortError' });
    expect(logLines.map((line) => JSON.parse(line))).toEqual([
      expect.objectContaining({ outcome: 'aborted' }),
    ]);
  });

  it('reports Claude unavailable when the call outlives its deadline', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    fake.reply(['{"summaries": ['], 'stall');

    const late = summarizeMessages(
      { ...deps, callDeadlineMs: 50 },
      MESSAGE_SUMMARIES,
      INPUT,
      signal,
    );

    await expect(late).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    expect(logLines.map((line) => JSON.parse(line))).toEqual([
      expect.objectContaining({
        outcome: 'failed',
        failure: { error: 'deadline', status: null, type: null, errorCode: null },
      }),
    ]);
  });
});

describe('summarizeMessages when the call fails', () => {
  it('logs why, with the status and type of error the API gave', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    fake.fail(529, 'overloaded_error');

    await expect(summarizeMessages(deps, MESSAGE_SUMMARIES, INPUT, signal)).rejects.toMatchObject({
      code: 'AI_UNAVAILABLE',
    });
    expect(logLines.map((line) => JSON.parse(line))).toEqual([
      expect.objectContaining({
        outcome: 'failed',
        failure: {
          error: 'OverloadedError',
          status: 529,
          type: 'overloaded_error',
          errorCode: null,
        },
      }),
    ]);
  });
});

describe('summarizeMessages and what it sends and logs', () => {
  it('asks for a structured answer, with no tool', async () => {
    const { fake, deps } = claudeUnderTest();
    fake.replyJson({ summaries: [M2, M3] });
    await summarizeMessages(deps, MESSAGE_SUMMARIES, INPUT, signal);

    const request = fake.requests[0]?.body;
    expect(request).toHaveProperty('model', 'claude-opus-5-5');
    expect(request).toHaveProperty('max_tokens', 4000);
    expect(request).toHaveProperty('output_config.effort', 'low');
    expect(request).toHaveProperty('output_config.format.type', 'json_schema');
    expect(request).toHaveProperty('fallbacks', 'default');
    for (const absent of ['tools', 'tool_choice', 'thinking', 'temperature', 'stream']) {
      expect(request).not.toHaveProperty(absent);
    }
  });

  it('logs each call without anything of the mail', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    fake.replyJson({ summaries: [M2] });
    fake.replyJson({ summaries: [M2, M3] });
    await summarizeMessages(deps, MESSAGE_SUMMARIES, INPUT, signal);

    expect(logLines.map((line) => JSON.parse(line))).toEqual([
      expect.objectContaining({ prompt: 'message-summaries', outcome: 'invalid_output' }),
      expect.objectContaining({
        prompt: 'message-summaries',
        version: MESSAGE_SUMMARIES.version,
        outcome: 'summarized',
      }),
    ]);
    const mailParts = [SAMPLE_SUBJECT, M2.summary, M3.summary, 'Paul Mercier', 'Camille Durand'];
    for (const part of [...mailParts, ...SAMPLE_MESSAGES.map((message) => message.text)]) {
      expect(logLines.join('')).not.toContain(part);
    }
  });
});

describe('summarizeMessages and the prompt it is given', () => {
  it('asks and logs the model of the prompt it is given', async () => {
    const { fake, deps, logLines } = claudeUnderTest();
    fake.replyJson({ summaries: [M2, M3] });
    await summarizeMessages(
      deps,
      { ...MESSAGE_SUMMARIES, model: 'claude-sonnet-5-5' },
      INPUT,
      signal,
    );

    expect(fake.requests[0]?.body).toHaveProperty('model', 'claude-sonnet-5-5');
    expect(logLines.map((line) => JSON.parse(line))).toEqual([
      expect.objectContaining({ model: 'claude-sonnet-5-5' }),
    ]);
  });
});
