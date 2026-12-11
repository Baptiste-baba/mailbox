import { setTimeout as wait } from 'node:timers/promises';
import type { ClaudeDeps } from '@mailbox/ai';
import type { Database } from '@mailbox/db';
import {
  AppError,
  SUMMARIES_HEARTBEAT_MS,
  type SummariesQuery,
  type SummaryEvent,
} from '@mailbox/shared';
import { type BeforeApplicationShutdown, Inject, Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { Observable, of, type Subscriber } from 'rxjs';
import { DATABASE } from '../database/database.module.ts';
import { isStoredId } from '../database/stored-id.ts';
import { CLAUDE_DEPS } from './claude-deps.ts';
import { conversationEnd, generateConversationSummary } from './generate-conversation-summary.ts';
import { generateMessageSummaries } from './generate-message-summaries.ts';
import {
  findThreadSummaryState,
  loadMessagesForSummaries,
  messageIdOfRef,
  type ThreadSummaryState,
} from './load-thread-for-summaries.ts';
import type { SummaryGeneration } from './summary-generation.ts';
import { findStoredSummaries, type StoredSummary } from './summary-store.ts';
import { ThreadGenerations } from './thread-generations.ts';

// A followed thread left sooner costs nothing: browsing the list with J/K shows each thread for
// less. The first words of Claude take longer than this to come anyway, so the wait does not show.
// Once a generation starts, it goes to its end and is kept, the reader there or not: its calls still
// waiting for their turn with Claude are made too.
export const GENERATION_DELAY_MS = 500;

/** What an opening of a thread tells at once, and what it has Claude make. */
type OpeningPlan = {
  kept: SummaryEvent[];
  reusedCount: number;
  /** The last message, which the summary of the conversation goes with, when that one is missing. */
  conversationOf: string | undefined;
  /** The messages without a summary of their own. */
  missingIds: string[];
};

/** One opening of a thread: who reads its events, in which time zone, asked or not. */
type Opening = Pick<SummaryGeneration, 'timeZone' | 'emit'> &
  Pick<SummariesQuery, 'ask'> & {
    threadId: string;
    /** Cut when the reader leaves. */
    signal: AbortSignal;
  };

/** What an opening told from what was kept, and how many summaries it had made. */
type Told = { reusedCount: number; madeCount: number };

function planOpening(messageIds: string[], stored: StoredSummary[]): OpeningPlan {
  const lastMessageId = messageIds.at(-1);
  const conversation = stored.find(
    (summary) => summary.kind === 'conversation' && summary.messageId === lastMessageId,
  );
  const messages = stored.filter((summary) => summary.kind === 'message');
  const summarized = new Set(messages.map((summary) => summary.messageId));
  const kept: SummaryEvent[] = conversation === undefined ? [] : [conversationEnd(conversation)];
  if (messages.length > 0) {
    const summaries = messages.map(({ messageId, summary }) => ({ messageId, summary }));
    kept.push({ type: 'messages', summaries });
  }
  return {
    kept,
    reusedCount: (conversation === undefined ? 0 : 1) + messages.length,
    conversationOf: conversation === undefined ? lastMessageId : undefined,
    // A mail alone has the summary of its conversation only.
    missingIds: messageIds.length < 2 ? [] : messageIds.filter((id) => !summarized.has(id)),
  };
}

// Whether the reader is still there once the delay is over.
async function stayedLongEnough(signal: AbortSignal): Promise<boolean> {
  try {
    await wait(GENERATION_DELAY_MS, undefined, { signal });
    return true;
  } catch (error) {
    if (signal.aborted) {
      return false;
    }
    throw error;
  }
}

// Whether to have what is missing made: at once when asked for, after the delay for a followed
// thread only opened. Nothing is made for a reader who left before.
function mayGenerate(opening: Opening): Promise<boolean> {
  return opening.ask ? Promise.resolve(!opening.signal.aborted) : stayedLongEnough(opening.signal);
}

@Injectable()
export class SummariesService implements BeforeApplicationShutdown {
  private readonly generations = new ThreadGenerations();

  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(CLAUDE_DEPS) private readonly claude: ClaudeDeps | undefined,
    @InjectPinoLogger(SummariesService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * The summaries of a thread, as events: those kept at once; then those Claude writes for what is
   * missing, made at once when asked for, after a delay for a thread only opened, unless the reader
   * leaves (`signal`) before their generation starts; started, it goes to its end. A thread never
   * summarized and not asked for tells `notRequested` alone. While the thread is being summarized
   * for another opening, heartbeats only, then what it kept. The events end once all is told.
   * @throws AppError AI_NOT_CONFIGURED, THREAD_NOT_FOUND, before any event.
   */
  async events(
    threadId: string,
    { timeZone, ask }: SummariesQuery,
    signal: AbortSignal,
  ): Promise<Observable<SummaryEvent>> {
    const claude = this.claude;
    if (claude === undefined) {
      throw new AppError('AI_NOT_CONFIGURED', 'The AI is not configured on this instance');
    }
    const state = isStoredId(threadId)
      ? await findThreadSummaryState(this.database, threadId)
      : undefined;
    if (state === undefined) {
      throw new AppError('THREAD_NOT_FOUND', 'Thread not found', { details: { threadId } });
    }
    if (!ask && !state.hasSummary && this.generations.of(threadId) === undefined) {
      return of({ type: 'notRequested' });
    }
    return new Observable((subscriber) => {
      const emit = (event: SummaryEvent) => subscriber.next(event);
      const opening = { threadId, timeZone, ask, signal, emit };
      // While Claude is silent too: a reader who hears nothing knows the connection is dead.
      const heartbeat = setInterval(() => emit({ type: 'heartbeat' }), SUMMARIES_HEARTBEAT_MS);
      this.tell(claude, state, opening).then(
        () => subscriber.complete(),
        (error: unknown) => this.fail(subscriber, threadId, error),
      );
      // Run once the stream ends, fails or loses its reader: what is being made goes on.
      return () => clearInterval(heartbeat);
    });
  }

  /** Before the database closes: the generations under way are cut, and end without keeping. */
  beforeApplicationShutdown(): Promise<void> {
    return this.generations.stop();
  }

  // The stream of a reader who left drops what it is told: an error must reach the log another way.
  private fail(subscriber: Subscriber<SummaryEvent>, threadId: string, error: unknown): void {
    if (subscriber.closed) {
      this.logger.error({ err: error, threadId }, 'The summaries of a thread failed');
      return;
    }
    subscriber.error(error);
  }

  // A generation of the thread met under way, at the start or after the delay, is waited for: this
  // opening then starts again from what it kept. A reader who left meanwhile is told nothing more.
  private async tell(
    claude: ClaudeDeps,
    first: ThreadSummaryState,
    opening: Opening,
  ): Promise<void> {
    const { threadId, ask: asked, signal } = opening;
    let state: ThreadSummaryState | undefined = first;
    while (state !== undefined) {
      const running = this.generations.of(threadId);
      if (running === undefined) {
        const told = await this.round(claude, state, opening);
        if (told !== undefined) {
          this.logger.info({ threadId, asked, ...told }, 'Summaries of a thread told');
          return;
        }
      } else {
        await running;
        state = signal.aborted ? undefined : await findThreadSummaryState(this.database, threadId);
      }
    }
  }

  // Tells what is kept, then has what is missing made when it may. Undefined when another opening
  // of the thread started a generation meanwhile, while this one read what is kept or waited.
  private async round(
    claude: ClaudeDeps,
    state: ThreadSummaryState,
    opening: Opening,
  ): Promise<Told | undefined> {
    if (!opening.ask && !state.hasSummary) {
      opening.emit({ type: 'notRequested' });
      return { reusedCount: 0, madeCount: 0 };
    }
    const stored = await findStoredSummaries(this.database, state.messageIds);
    const plan = planOpening(state.messageIds, stored);
    for (const event of plan.kept) {
      opening.emit(event);
    }
    const { reusedCount } = plan;
    const missing = plan.conversationOf !== undefined || plan.missingIds.length > 0;
    if (!missing || !(await mayGenerate(opening))) {
      return { reusedCount, madeCount: 0 };
    }
    const { threadId, timeZone, emit } = opening;
    const made = this.generations.start(threadId, (signal) => {
      const generation = { claude, database: this.database, subject: state.subject, timeZone };
      return this.generate({ ...generation, emit, signal }, { threadId, state, plan });
    });
    return made === undefined ? undefined : { reusedCount, madeCount: await made };
  }

  // The summary of the conversation and those of the messages, written at once: two calls.
  private async generate(
    generation: SummaryGeneration,
    { threadId, state, plan }: { threadId: string; state: ThreadSummaryState; plan: OpeningPlan },
  ): Promise<number> {
    const { mailboxAddress, messageIds } = state;
    const messages = await loadMessagesForSummaries(this.database, messageIds, mailboxAddress);
    const parts = await Promise.allSettled([
      plan.conversationOf === undefined
        ? 0
        : generateConversationSummary(generation, messages, plan.conversationOf),
      generateMessageSummaries(generation, {
        messages,
        idOfRef: messageIdOfRef(messageIds),
        missingIds: new Set(plan.missingIds),
      }),
    ]);
    return this.madeCountOf(parts, threadId);
  }

  // Each part runs to its end whatever the other does. The first error ends the stream, and the
  // other one, if both failed, is logged: the stream can carry one only.
  private madeCountOf(parts: PromiseSettledResult<number>[], threadId: string): number {
    const errors: unknown[] = parts.flatMap((part) =>
      part.status === 'rejected' ? [part.reason] : [],
    );
    const [first, ...others] = errors;
    for (const other of others) {
      this.logger.error({ err: other, threadId }, 'A part of the summaries of a thread failed');
    }
    if (errors.length > 0) {
      throw first;
    }
    return parts.reduce((sum, part) => sum + (part.status === 'fulfilled' ? part.value : 0), 0);
  }
}
