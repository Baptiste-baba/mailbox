import { describe, expect, it } from 'vitest';
import { type ClaudeCallRecord, logClaudeCall } from '../src/claude/log-claude-call.ts';
import { callRecorder } from './call-usage.ts';
import { costOf } from './model-prices.ts';

describe('callRecorder', () => {
  it('adds up the calls the app logs, and leaves any other line aside', () => {
    const { logger, usage } = callRecorder();
    const call: ClaudeCallRecord = {
      prompt: 'conversation-summary',
      version: 1,
      model: 'claude-sonnet-5-5',
      inputTokens: 1_000,
      outputTokens: 200,
      durationMs: 900,
      outcome: 'summarized',
    };

    logClaudeCall(logger, call);
    logger.info({ threadId: 'thread-1' }, 'Another line');
    logClaudeCall(logger, { ...call, inputTokens: 500, outputTokens: 100 });

    expect(usage()).toEqual({
      calls: 2,
      inputTokens: 1_500,
      outputTokens: 300,
      servedBy: ['claude-sonnet-5-5'],
      costUsd: costOf('claude-sonnet-5-5', 1_500, 300),
    });
  });

  it('gives no cost when a model that answered has no known price', () => {
    const { logger, usage } = callRecorder();

    logClaudeCall(logger, {
      prompt: 'message-summaries',
      version: 1,
      model: 'claude-opus-4-8',
      inputTokens: 100,
      outputTokens: 10,
      durationMs: 300,
      outcome: 'summarized',
    });

    expect(usage()).toMatchObject({ calls: 1, servedBy: ['claude-opus-4-8'], costUsd: null });
  });
});
