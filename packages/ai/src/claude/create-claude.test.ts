import { describe, expect, it } from 'vitest';
import { createClaude } from './create-claude.ts';

describe('createClaude', () => {
  it('gives up on an answer after a minute and retries a passing failure twice', () => {
    const claude = createClaude('test-key');
    expect(claude.timeout).toBe(60_000);
    expect(claude.maxRetries).toBe(2);
  });
});
