import { setTimeout as wait } from 'node:timers/promises';
import type { ClaudeDeps } from '@mailbox/ai';
import type { Database } from '@mailbox/db';
import { AppError, SUMMARIES_HEARTBEAT_MS, type SummaryEvent } from '@mailbox/shared';
import { Inject, Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { Observable, type Subscriber } from 'rxjs';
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

// A thread left sooner costs nothing: browsing the list with J/K shows each thread for less. The
// first words of Claude take longer than this to come anyway, so the wait does not show.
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

/** One opening of a thread: who reads its events, in which time zone, until when. */
type Opening = Pick<SummaryGeneration, 'timeZone' | 'signal' | 'emit'> & { threadId: string };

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

@Injectable()
export class SummariesService {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(CLAUDE_DEPS) private readonly claude: ClaudeDeps | undefined,
    @InjectPinoLogger(SummariesService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * The summaries of a thread, as events: those kept at once; then, unless `signal` is cut first,
   * those Claude writes for what is missing. The events end once all is told.
   * @throws AppError AI_NOT_CONFIGURED, THREAD_NOT_FOUND, before any event.
   */
  async events(
    threadId: string,
    timeZone: string,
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
    const stored = await findStoredSummaries(this.database, state.messageIds);
    return new Observable((subscriber) => {
      const emit = (event: SummaryEvent) => subscriber.next(event);
      const opening = { threadId, timeZone, signal, emit };
      // While Claude is silent too: a reader who hears nothing knows the connection is dead.
      const heartbeat = setInterval(() => emit({ type: 'heartbeat' }), SUMMARIES_HEARTBEAT_MS);
      this.tell(claude, state, planOpening(state.messageIds, stored), opening).then(
        () => subscriber.complete(),
        (error: unknown) => this.fail(subscriber, threadId, error),
      );
      // Run once the stream ends, fails or loses its reader.
      return () => clearInterval(heartbeat);
    });
  }

  // The stream of a reader who left drops what it is told: an error must reach the log another way.
  private fail(subscriber: Subscriber<SummaryEvent>, threadId: string, error: unknown): void {
    if (subscriber.closed) {
      this.logger.error({ err: error, threadId }, 'The summaries of a thread failed');
      return;
    }
    subscriber.error(error);
  }

  private async tell(
    claude: ClaudeDeps,
    state: ThreadSummaryState,
    plan: OpeningPlan,
    opening: Opening,
  ): Promise<void> {
    for (const event of plan.kept) {
      opening.emit(event);
    }
    const missing = plan.conversationOf !== undefined || plan.missingIds.length > 0;
    const madeCount =
      missing && (await stayedLongEnough(opening.signal))
        ? await this.generate(claude, state, plan, opening)
        : 0;
    this.logger.info(
      { threadId: opening.threadId, reusedCount: plan.reusedCount, madeCount },
      'Summaries of a thread told',
    );
  }

  // The summary of the conversation and those of the messages, written at once: two calls.
  private async generate(
    claude: ClaudeDeps,
    state: ThreadSummaryState,
    plan: OpeningPlan,
    opening: Opening,
  ): Promise<number> {
    const { mailboxAddress, messageIds, subject } = state;
    const messages = await loadMessagesForSummaries(this.database, messageIds, mailboxAddress);
    const { timeZone, signal, emit } = opening;
    const generation = { claude, database: this.database, subject, timeZone, signal, emit };
    const missingIds = new Set(plan.missingIds);
    const parts = await Promise.allSettled([
      plan.conversationOf === undefined
        ? 0
        : generateConversationSummary(generation, messages, plan.conversationOf),
      generateMessageSummaries(generation, {
        messages,
        idOfRef: messageIdOfRef(messageIds),
        missingIds,
      }),
    ]);
    return this.madeCountOf(parts, opening.threadId);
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
