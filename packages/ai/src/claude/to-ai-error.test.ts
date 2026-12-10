import { AppError } from '@mailbox/shared';
import { describe, expect, it } from 'vitest';
import { CONVERSATION_SUMMARY } from '../prompts/conversation-summary.ts';
import { FakeClaude } from '../testing/fake-claude.ts';
import { testClient } from '../testing/fixtures/claude-under-test.ts';
import { messageParams } from './message-params.ts';
import { toAiError } from './to-ai-error.ts';

const PARAMS = messageParams(CONVERSATION_SUMMARY, {
  system: 'Résume ce mail.',
  messages: [{ role: 'user', content: 'Bonjour' }],
});

/** The error the SDK throws for the answer scripted on the fake. */
async function failureOf(fake: FakeClaude, signal?: AbortSignal): Promise<unknown> {
  const call = testClient(fake).beta.messages.create(PARAMS, signal && { signal });
  return call.then(
    () => {
      throw new Error('The call was expected to fail');
    },
    (error: unknown) => error,
  );
}

function codeOf(error: unknown): string | undefined {
  return toAiError(error)?.code;
}

describe('toAiError', () => {
  it.each([
    { status: 402, type: 'billing_error', errorCode: undefined },
    { status: 429, type: 'rate_limit_error', errorCode: 'enforced_spend_limit_reached' },
    { status: 429, type: 'rate_limit_error', errorCode: 'contract_spend_limit_reached' },
  ])('reads $status $type $errorCode as the end of the credit', async (answer) => {
    const fake = new FakeClaude();
    fake.fail(answer.status, answer.type, answer.errorCode);
    expect(codeOf(await failureOf(fake))).toBe('AI_CREDIT_EXHAUSTED');
  });

  it.each([
    { status: 401, type: 'authentication_error' },
    { status: 403, type: 'permission_error' },
  ])('reads $status $type as a key that no retry will make work', async (answer) => {
    const fake = new FakeClaude();
    fake.fail(answer.status, answer.type);
    expect(codeOf(await failureOf(fake))).toBe('AI_KEY_REJECTED');
  });

  it.each([
    { status: 429, type: 'rate_limit_error' },
    { status: 529, type: 'overloaded_error' },
    { status: 400, type: 'invalid_request_error' },
    { status: 404, type: 'not_found_error' },
  ])('reads $status $type as Claude unavailable', async (answer) => {
    const fake = new FakeClaude();
    fake.fail(answer.status, answer.type);
    expect(codeOf(await failureOf(fake))).toBe('AI_UNAVAILABLE');
  });

  it('reads a failed connection as Claude unavailable', async () => {
    const fake = new FakeClaude();
    fake.failToConnect();
    expect(codeOf(await failureOf(fake))).toBe('AI_UNAVAILABLE');
  });

  it('keeps the error of the SDK as the cause', async () => {
    const fake = new FakeClaude();
    fake.fail(529, 'overloaded_error');
    const error = await failureOf(fake);
    expect(toAiError(error)).toBeInstanceOf(AppError);
    expect(toAiError(error)?.cause).toBe(error);
  });
});

describe('toAiError on what is not a failure of Claude', () => {
  it('gives nothing for a call cut by its signal', async () => {
    const fake = new FakeClaude();
    fake.reply(['<resume>Paul'], 'stall');
    const leaving = new AbortController();
    const failure = failureOf(fake, leaving.signal);
    leaving.abort();
    expect(toAiError(await failure)).toBeUndefined();
  });

  it('gives nothing for an error that does not come from the SDK, left to go through', () => {
    expect(toAiError(new TypeError('A bug'))).toBeUndefined();
  });
});
