import { describe, expect, it } from 'vitest';
import { refusalFallback } from './refusal-fallback.ts';

describe('refusalFallback', () => {
  it('lets Anthropic retry a declined request on another model for Opus and Sonnet', () => {
    for (const model of ['claude-opus-5-5', 'claude-sonnet-5-5'] as const) {
      expect(refusalFallback(model)).toEqual({
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });
    }
  });

  it('asks nothing for Haiku, which has no fallback', () => {
    expect(refusalFallback('claude-haiku-5-5')).toEqual({});
  });
});
