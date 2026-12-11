import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { messageParams } from '../claude/message-params.ts';
import { CONVERSATION_SUMMARY } from '../prompts/conversation-summary.ts';
import { FakeClaude } from './fake-claude.ts';

const PARAMS = messageParams(CONVERSATION_SUMMARY, {
  system: 'Résume ce mail.',
  messages: [{ role: 'user', content: 'Bonjour' }],
});

describe('FakeClaude', () => {
  it('answers through the global fetch a client created once it is installed', async () => {
    const fake = new FakeClaude();
    const realFetch = globalThis.fetch;
    const restore = fake.install();
    try {
      fake.replyJson({ answer: 42 });
      const claude = new Anthropic({ apiKey: 'test-key' });
      const message = await claude.beta.messages.create(PARAMS);
      expect(message.content).toContainEqual(
        expect.objectContaining({ type: 'text', text: '{"answer":42}' }),
      );
      expect(fake.requests).toHaveLength(1);
    } finally {
      restore();
    }
    expect(globalThis.fetch).toBe(realFetch);
  });

  it('refuses a request for which nothing was scripted', async () => {
    const fake = new FakeClaude();
    const request = { method: 'POST', body: JSON.stringify(PARAMS) };
    await expect(fake.fetch('https://api.anthropic.com/v1/messages', request)).rejects.toThrow(
      'no answer left',
    );
    await expect(fake.fetch('https://api.anthropic.com/v1/models', request)).rejects.toThrow(
      'no answer for',
    );
  });
});

describe('FakeClaude holding its answers', () => {
  it('answers only once released', async () => {
    const fake = new FakeClaude();
    const restore = fake.install();
    try {
      const release = fake.hold();
      fake.replyJson({ answer: 42 });
      const claude = new Anthropic({ apiKey: 'test-key' });
      let answered = false;
      const answering = claude.beta.messages.create(PARAMS).then(() => {
        answered = true;
      });
      await vi.waitFor(() => expect(fake.requests).toHaveLength(1));
      expect(answered).toBe(false);

      release();

      await answering;
      expect(answered).toBe(true);
    } finally {
      restore();
    }
  });
});

describe('FakeClaude installed over another', () => {
  it('answers only the requests read as a stream when asked, the others going on', async () => {
    const streamed = new FakeClaude();
    const whole = new FakeClaude();
    const restoreWhole = whole.install();
    const restoreStreamed = streamed.install('streamed');
    try {
      streamed.reply(['Bonjour']);
      whole.replyJson({ answer: 42 });
      const claude = new Anthropic({ apiKey: 'test-key' });
      await claude.beta.messages.stream(PARAMS).finalMessage();
      await claude.beta.messages.create(PARAMS);
      expect(streamed.requests).toEqual([
        expect.objectContaining({ body: expect.objectContaining({ stream: true }) }),
      ]);
      expect(whole.requests).toEqual([
        expect.objectContaining({ body: expect.not.objectContaining({ stream: true }) }),
      ]);
    } finally {
      restoreStreamed();
      restoreWhole();
    }
  });
});
