import { parseArgs } from 'node:util';
import type { ClaudeModel } from '../src/index.ts';
import { isClaudeModel, MODEL_PRICES } from './model-prices.ts';
import { ScriptUsageError } from './run-script.ts';

const CANDIDATE_MODELS = Object.keys(MODEL_PRICES).filter(isClaudeModel);

const USAGE = `Usage: pnpm eval:ai [--model <id>]… [--local]
  --model <id>  a model to run the prompts with, among ${CANDIDATE_MODELS.join(', ')};
                every one of them when none is given
  --local       run on the local sample of real mails instead of the invented cases`;

export type EvalOptions = { models: ClaudeModel[]; local: boolean };

// Node names each mistake of a command line by a code, such as ERR_PARSE_ARGS_UNKNOWN_OPTION.
function isCommandLineMistake(error: unknown): error is TypeError {
  return (
    error instanceof TypeError &&
    'code' in error &&
    typeof error.code === 'string' &&
    error.code.startsWith('ERR_PARSE_ARGS_')
  );
}

function parsedValues(args: string[]) {
  try {
    return parseArgs({
      args,
      options: {
        model: { type: 'string', multiple: true },
        local: { type: 'boolean', default: false },
      },
    }).values;
  } catch (error) {
    if (isCommandLineMistake(error)) throw new ScriptUsageError(`${error.message}\n${USAGE}`);
    throw error;
  }
}

/** The options of `pnpm eval:ai`: a mistake in them ends the evaluation with its usage. */
export function readOptions(args: string[]): EvalOptions {
  const values = parsedValues(args);
  const asked = [...new Set(values.model ?? CANDIDATE_MODELS)];
  const unknown = asked.filter((model) => !isClaudeModel(model));
  if (unknown.length > 0) {
    throw new ScriptUsageError(`Unknown model ${unknown.join(', ')}.\n${USAGE}`);
  }
  return { models: asked.filter(isClaudeModel), local: values.local };
}
