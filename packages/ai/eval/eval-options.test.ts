import { describe, expect, it } from 'vitest';
import { readOptions } from './eval-options.ts';
import { ScriptUsageError } from './run-script.ts';

describe('readOptions', () => {
  it('runs every candidate model on the invented cases by default', () => {
    expect(readOptions([])).toEqual({
      models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
      local: false,
    });
  });

  it('runs a model asked twice once', () => {
    const args = ['--model', 'claude-haiku-5-5', '--local', '--model', 'claude-haiku-5-5'];

    expect(readOptions(args)).toEqual({ models: ['claude-haiku-5-5'], local: true });
  });

  it.each([
    [['--modle', 'claude-haiku-5-5'], "Unknown option '--modle'"],
    [['--model'], "Option '--model <value>' argument missing"],
    [['claude-haiku-5-5'], "Unexpected argument 'claude-haiku-5-5'"],
    [['--model', 'claude-opus-4'], 'Unknown model claude-opus-4.'],
  ])('ends with the usage on a mistake (%o)', (args, mistake) => {
    expect(() => readOptions(args)).toThrow(ScriptUsageError);
    expect(() => readOptions(args)).toThrow(mistake);
    expect(() => readOptions(args)).toThrow('Usage: pnpm eval:ai');
  });
});
