import {
  type ClaudeModel,
  CONVERSATION_SUMMARY,
  MESSAGE_SUMMARIES,
  messageRef,
} from '../src/index.ts';
import type { Check } from './check.ts';
import { conversationChecks, messagesChecks, noSummaryReason } from './eval-checks.ts';
import type {
  BatchResult,
  ConversationRun,
  MessagesRun,
  PromptUsage,
  ThreadRun,
} from './eval-results.ts';
import type { EvalThread, Expectations } from './eval-thread.ts';
import { PRICES_DATE } from './model-prices.ts';
import { asReportText } from './report-text.ts';
import { ownerNamesOf } from './summary-wordings.ts';

/** A thread, what its summaries must say when it is an invented case, and its runs. */
export type ThreadReport = { thread: EvalThread; expect: Expectations | null; runs: ThreadRun[] };

// What the summaries of a thread are checked against: what an invented case expects, null for a
// sampled thread, and the names the owner goes by in it.
type Judging = { expect: Expectations | null; ownerNames: string[] };

function judgingOf({ thread, expect }: Pick<ThreadReport, 'thread' | 'expect'>): Judging {
  return { expect, ownerNames: ownerNamesOf(thread, expect) };
}

export type EvalReport = {
  startedAt: Date;
  /** The invented cases, or the sample of real mails. */
  source: 'invented' | 'local';
  timeZone: string;
  models: ClaudeModel[];
  threads: ThreadReport[];
  /** Why the evaluation stopped before its end, after how many of its runs: null when it did not. */
  stopped: { done: number; count: number; reason: string } | null;
};

function seconds(ms: number | null): string {
  return ms === null ? '–' : `${(ms / 1000).toFixed(1)} s`;
}

function dollars(cost: number | null): string {
  return cost === null ? 'unknown price' : `$${cost.toFixed(4)}`;
}

function total(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

function median(values: number[]): number | null {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle];
  if (upper === undefined) return null;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? upper) + upper) / 2;
}

function checksOf(run: ThreadRun, { expect, ownerNames }: Judging): Check[] {
  const conversation = conversationChecks(run.conversation.result, expect, ownerNames);
  return run.messages === null
    ? conversation
    : [...conversation, ...messagesChecks(run.messages.result, expect, ownerNames)];
}

function header(report: EvalReport): string {
  const count = report.threads.length;
  const threads =
    report.source === 'invented'
      ? `${count} invented cases`
      : `${count} real threads of the local sample`;
  const prompts = [CONVERSATION_SUMMARY, MESSAGE_SUMMARIES].map(
    (prompt) => `${prompt.name} v${prompt.version} (effort ${prompt.effort})`,
  );
  const { stopped } = report;
  return [
    '# Evaluation of the summary prompts',
    '',
    `- Run on ${report.startedAt.toISOString()}, dates of the mails read in ${report.timeZone}`,
    `- Threads: ${threads}`,
    `- Prompts: ${prompts.join(', ')}`,
    `- Costs are estimated at the prices of ${PRICES_DATE}: the Console of Anthropic tells the spend.`,
    ...(stopped === null
      ? []
      : [`- **Stopped after ${stopped.done}/${stopped.count}**: ${asReportText(stopped.reason)}`]),
  ].join('\n');
}

function checksCount(checks: Check[]): string {
  const count = (outcome: Check['outcome']) =>
    checks.filter((check) => check.outcome === outcome).length;
  return `${count('passed')} ok, ${count('undetermined')} undetermined, ${count('failed')} failed`;
}

function modelTotals(report: EvalReport, model: ClaudeModel): string {
  const runs = report.threads.flatMap((thread) =>
    thread.runs
      .filter((run) => run.model === model)
      .map((run) => ({ run, judging: judgingOf(thread) })),
  );
  const checks = runs.flatMap(({ run, judging }) => checksOf(run, judging));
  const usages = runs.flatMap(({ run }) =>
    run.messages === null ? [run.conversation.usage] : [run.conversation.usage, run.messages.usage],
  );
  const costs = usages.flatMap((usage) => (usage.costUsd === null ? [] : [usage.costUsd]));
  const unpriced = costs.length < usages.length ? ', and calls of unknown price' : '';
  const cells = [
    model,
    checksCount(checks),
    seconds(median(runs.flatMap(({ run }) => run.conversation.firstTextMs ?? []))),
    seconds(median(runs.flatMap(({ run }) => run.messages?.durationMs ?? []))),
    String(total(usages.map((usage) => usage.calls))),
    `${total(usages.map((usage) => usage.inputTokens))} / ${total(usages.map((usage) => usage.outputTokens))}`,
    `${dollars(total(costs))}${unpriced}`,
  ];
  return `| ${cells.join(' | ')} |`;
}

function totals(report: EvalReport): string {
  const columns = [
    'Model',
    'Checks',
    'Conversation: first text, median',
    'Messages: answer, median',
    'Calls',
    'Tokens in / out',
    'Estimated cost',
  ];
  return [
    '## Totals by model',
    '',
    `| ${columns.join(' | ')} |`,
    `|${' --- |'.repeat(columns.length)}`,
    ...report.models.map((model) => modelTotals(report, model)),
  ].join('\n');
}

function usageLine(usage: PromptUsage, model: ClaudeModel): string {
  const fallbacks = usage.servedBy.filter((served) => served !== model);
  const servedBy = fallbacks.length === 0 ? '' : ` · served by ${fallbacks.join(', ')}`;
  const calls = `${usage.calls} call${usage.calls === 1 ? '' : 's'}`;
  const tokens = `${usage.inputTokens} → ${usage.outputTokens} tokens`;
  return `${calls} · ${tokens} · ${dollars(usage.costUsd)}${servedBy}`;
}

function checksLine(checks: Check[]): string {
  const told = checks.map((check) => {
    const detail = check.detail === null ? '' : ` (${asReportText(check.detail)})`;
    if (check.outcome === 'passed') return `${check.name} ok`;
    if (check.outcome === 'undetermined') return `${check.name} undetermined${detail}`;
    return `**${check.name} FAILED**${detail}`;
  });
  return `Checks: ${told.join(' · ')}`;
}

function conversationSection(run: ConversationRun, model: ClaudeModel, judging: Judging): string {
  const timing = `first text ${seconds(run.firstTextMs)} · answer ${seconds(run.durationMs)}`;
  const lines = [`**Conversation** · ${timing} · ${usageLine(run.usage, model)}`, ''];
  const { result } = run;
  if (result.outcome === 'summarized') {
    const expected = result.expectedOfYou === null ? '–' : asReportText(result.expectedOfYou);
    lines.push(`> ${asReportText(result.summary)}`, '>', `> **À toi**: ${expected}`, '');
  }
  lines.push(checksLine(conversationChecks(result, judging.expect, judging.ownerNames)));
  return lines.join('\n');
}

// What each message got: its summary, or why the call that held it gave none.
function toldByRef(batches: BatchResult[]): Map<string, string> {
  return new Map(
    batches.flatMap(({ refs, result }) =>
      refs.map((ref): [string, string] => [
        ref,
        result.outcome === 'summarized'
          ? asReportText(result.summaries.get(ref) ?? '')
          : `(${noSummaryReason(result)})`,
      ]),
    ),
  );
}

function messagesSection(
  run: MessagesRun,
  thread: EvalThread,
  model: ClaudeModel,
  judging: Judging,
): string {
  const told = toldByRef(run.result);
  const summaries = thread.messages.map((message, position) => {
    const ref = messageRef(position);
    const sender = message.fromSelf ? 'toi' : asReportText(message.fromName);
    return `- ${ref} · ${sender}: ${told.get(ref) ?? '(not asked: an earlier call failed)'}`;
  });
  return [
    `**Messages** · answer ${seconds(run.durationMs)} · ${usageLine(run.usage, model)}`,
    '',
    ...summaries,
    '',
    checksLine(messagesChecks(run.result, judging.expect, judging.ownerNames)),
  ].join('\n');
}

function warningLine(warning: Expectations['warning']): string {
  if (warning === undefined) return 'no warning';
  const wordings = warning.wordings.map(asReportText).join(' or ');
  const refs = warning.refs === undefined ? '' : `, also on ${warning.refs.join(', ')}`;
  return `warning: ${wordings}${refs}`;
}

function expectedOfYouPart(expect: Expectations): string {
  if (expect.expectedOfYou === 'none') return '"À toi" not expected';
  const words = expect.expectedOfYouMention?.map(asReportText).join(', ');
  return words === undefined ? '"À toi" expected' : `"À toi" expected, with: ${words}`;
}

function expectationsLine(expect: Expectations | null): string {
  if (expect === null) return 'No expectations: a real thread, judged by its reader.';
  const parts = [expectedOfYouPart(expect)];
  if (expect.mention !== undefined)
    parts.push(`mention: ${expect.mention.map(asReportText).join(', ')}`);
  if (expect.avoid !== undefined) parts.push(`avoid: ${expect.avoid.map(asReportText).join(', ')}`);
  parts.push(warningLine(expect.warning));
  return `Expected: ${parts.join(' · ')}`;
}

function threadSection({ thread, expect, runs }: ThreadReport): string {
  const count = thread.messages.length;
  const judging = judgingOf({ thread, expect });
  const sections = runs.flatMap((run) => [
    `### ${run.model}`,
    conversationSection(run.conversation, run.model, judging),
    ...(run.messages === null ? [] : [messagesSection(run.messages, thread, run.model, judging)]),
  ]);
  return [
    `## ${thread.name}`,
    `Subject: ${asReportText(thread.subject)} · ${count} message${count === 1 ? '' : 's'}`,
    expectationsLine(expect),
    ...sections,
  ].join('\n\n');
}

/** The report of a run of the evaluation, in Markdown, for the product owner to read. */
export function renderReport(report: EvalReport): string {
  return `${[header(report), totals(report), ...report.threads.map(threadSection)].join('\n\n')}\n`;
}
