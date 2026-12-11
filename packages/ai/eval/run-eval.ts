import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { optionalTextSchema } from '@mailbox/config';
import { AppError } from '@mailbox/shared';
import {
  CallLimiter,
  CLAUDE_CALL_DEADLINE_MS,
  createClaude,
  MAX_CONCURRENT_CLAUDE_CALLS,
} from '../src/index.ts';
import { INVENTED_CASES } from './cases/invented-cases.ts';
import { type EvalOptions, readOptions } from './eval-options.ts';
import { type EvalReport, renderReport, type ThreadReport } from './eval-report.ts';
import type { ThreadRun } from './eval-results.ts';
import { LOCAL_DIRECTORY, LOCAL_SAMPLE_FILE, localSampleSchema } from './local-sample.ts';
import { runScript, ScriptUsageError } from './run-script.ts';
import { type EvalClaude, runThread } from './run-thread.ts';

const MISSING_KEY = `ANTHROPIC_API_KEY is not set: write the API key created in the Claude Console in
.env.development.local, at the root of the repository, as ANTHROPIC_API_KEY=…, then run again.`;
const KEY_REJECTED = 'Claude rejected the key: check ANTHROPIC_API_KEY in .env.development.local.';
const CREDIT_EXHAUSTED = 'The API credit is exhausted.';
const NO_SAMPLE =
  'No local sample of real mails: draw one first with pnpm --filter @mailbox/ai eval:sample.';

/** A thread to run the prompts on, and what its summaries must say when it is an invented case. */
type ThreadToRun = Pick<ThreadReport, 'thread' | 'expect'>;

/** The runs done, out of how many, and the error that stopped the others, if one did. */
type EvalRuns = {
  reports: ThreadReport[];
  done: number;
  count: number;
  stop: { error: unknown } | null;
};

function inventedThreads(): ThreadToRun[] {
  return INVENTED_CASES.map((thread) => ({ thread, expect: thread.expect }));
}

async function sampledThreads(): Promise<ThreadToRun[]> {
  const text = await readFile(LOCAL_SAMPLE_FILE, 'utf8').catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      throw new ScriptUsageError(NO_SAMPLE);
    }
    throw error;
  });
  const sample = localSampleSchema.parse(JSON.parse(text));
  return sample.threads.map((thread) => ({ thread, expect: null }));
}

// A key rejected or a credit exhausted would fail every call after it, and is told plainly; any
// other error is a bug, which goes through as it is.
function stoppingError(error: unknown): unknown {
  if (error instanceof AppError && error.code === 'AI_KEY_REJECTED') {
    return new ScriptUsageError(KEY_REJECTED);
  }
  if (error instanceof AppError && error.code === 'AI_CREDIT_EXHAUSTED') {
    return new ScriptUsageError(CREDIT_EXHAUSTED);
  }
  return error;
}

// One run after another, each with the two calls of an opening at once: the time before the first
// text is then Claude's alone, as for a reader. The first error stops them all.
async function runAll(
  claude: EvalClaude,
  threads: ThreadToRun[],
  options: EvalOptions & { timeZone: string },
): Promise<EvalRuns> {
  const count = threads.length * options.models.length;
  const reports: ThreadReport[] = [];
  let done = 0;
  for (const { thread, expect } of threads) {
    const runs: ThreadRun[] = [];
    reports.push({ thread, expect, runs });
    for (const model of options.models) {
      process.stdout.write(`[${done + 1}/${count}] ${thread.name} on ${model}\n`);
      try {
        runs.push(await runThread(claude, thread, model, options.timeZone));
      } catch (error) {
        const started = reports.filter((report) => report.runs.length > 0);
        return { reports: started, done, count, stop: { error: stoppingError(error) } };
      }
      done++;
    }
  }
  return { reports, done, count, stop: null };
}

async function writeReport(report: EvalReport): Promise<void> {
  await mkdir(LOCAL_DIRECTORY, { recursive: true });
  const name = `report-${report.startedAt.toISOString().replaceAll(':', '-')}.md`;
  const file = new URL(name, LOCAL_DIRECTORY);
  await writeFile(file, renderReport(report));
  process.stdout.write(`Report written to ${fileURLToPath(file)}\n`);
}

// What was paid for is reported even when the evaluation stops before its end.
async function main(): Promise<void> {
  const options = readOptions(process.argv.slice(2));
  const apiKey = optionalTextSchema.parse(process.env.ANTHROPIC_API_KEY);
  if (apiKey === undefined) throw new ScriptUsageError(MISSING_KEY);
  const threads = options.local ? await sampledThreads() : inventedThreads();
  const claude: EvalClaude = {
    claude: createClaude(apiKey),
    limiter: new CallLimiter(MAX_CONCURRENT_CLAUDE_CALLS),
    callDeadlineMs: CLAUDE_CALL_DEADLINE_MS,
  };
  const startedAt = new Date();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { reports, done, count, stop } = await runAll(claude, threads, { ...options, timeZone });
  const reason = stop?.error instanceof Error ? stop.error.message : String(stop?.error);
  await writeReport({
    startedAt,
    source: options.local ? 'local' : 'invented',
    timeZone,
    models: options.models,
    threads: reports,
    stopped: stop === null ? null : { done, count, reason },
  });
  if (stop !== null) throw stop.error;
}

await runScript(main);
