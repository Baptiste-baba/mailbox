import { describe, expect, it } from 'vitest';
import { CONVERSATION_SUMMARY } from '../prompts/conversation-summary.ts';
import type { ClaudeModel } from '../prompts/prompt-definition.ts';
import { FakeClaude } from '../testing/fake-claude.ts';
import { testClient } from '../testing/fixtures/claude-under-test.ts';
import { messageParams } from './message-params.ts';

/** The headers a call on `model` reaches Claude with. */
async function headersOfCallOn(model: ClaudeModel): Promise<Headers | undefined> {
  const fake = new FakeClaude();
  fake.reply(['<resume>Bonjour.</resume>']);
  const params = messageParams(
    { ...CONVERSATION_SUMMARY, model },
    { system: 'Résume ce mail.', messages: [{ role: 'user', content: 'Bonjour' }] },
  );
  await testClient(fake).beta.messages.create(params);
  return fake.requests[0]?.headers;
}

describe('messageParams', () => {
  it('turns the refusal fallback on for Opus, through its beta header', async () => {
    const headers = await headersOfCallOn('claude-opus-5-5');
    expect(headers?.get('anthropic-beta')).toBe('server-side-fallback-2026-07-01');
  });

  it('sends no beta header for Haiku, which has no fallback', async () => {
    const headers = await headersOfCallOn('claude-haiku-5-5');
    expect(headers?.has('anthropic-beta')).toBe(false);
  });
});
