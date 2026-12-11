import type { SummaryEvent } from '@mailbox/shared';

type FailedEvent = Extract<SummaryEvent, { type: 'failed' }>;
type MessagesEvent = Extract<SummaryEvent, { type: 'messages' }>;

/** Where a summary stands, as its box shows it. */
export type SummaryState =
  | { status: 'waiting' }
  | { status: 'writing' | 'done'; summary: string; expectedOfYou: string | null }
  | { status: 'missing' }
  | { status: 'failed'; code: FailedEvent['code'] };

/** The summaries of a thread: of the whole conversation, and of each message by its id. */
export interface Summaries {
  conversation: SummaryState;
  /** Empty for a mail alone, which has the summary of its conversation only. */
  messages: ReadonlyMap<string, SummaryState>;
}

/** The summaries of a thread, and where the stream telling them stands. */
export interface SummariesState extends Summaries {
  /** The last message of the thread as the stream opened: the conversation is summed up to it. */
  lastMessageId: string | undefined;
  /** Whether the stream still tells: a retry would only open another, for the same summaries. */
  streaming: boolean;
}

export type SummariesAction =
  /** A stream of summaries opens for the thread, made of these messages. */
  | { type: 'opened'; messageIds: string[] }
  | { type: 'told'; event: SummaryEvent }
  /** The stream ended, or broke: what it did not tell will not come. */
  | { type: 'ended' };

const WAITING: SummaryState = { status: 'waiting' };
const MISSING: SummaryState = { status: 'missing' };
// What a stream did not tell before it ended may come on another try.
const UNAVAILABLE: SummaryState = { status: 'failed', code: 'AI_UNAVAILABLE' };

function isPending(state: SummaryState): boolean {
  return state.status === 'waiting' || state.status === 'writing';
}

function settlePending(
  messages: ReadonlyMap<string, SummaryState>,
  outcome: SummaryState,
): ReadonlyMap<string, SummaryState> {
  return new Map(
    [...messages].map(([messageId, state]) => [messageId, isPending(state) ? outcome : state]),
  );
}

// Summed up to the same last message, the conversation stays as it is: the api tells it again at
// once. A reply came: its previous summary stays in sight until the new one starts to be written.
function reopenedConversation(
  previous: SummariesState,
  lastMessageId: string | undefined,
): SummaryState {
  const { conversation } = previous;
  const lasting = conversation.status === 'done' || conversation.status === 'missing';
  if (lasting && previous.lastMessageId === lastMessageId) {
    return conversation;
  }
  return conversation.status === 'done' ? { ...conversation, status: 'writing' } : WAITING;
}

// A summary of a message made or missing for good stays; the rest is asked again.
function opened(previous: SummariesState, messageIds: string[]): SummariesState {
  const summarized = messageIds.length < 2 ? [] : messageIds;
  const messages = new Map(
    summarized.map((messageId) => {
      const kept = previous.messages.get(messageId);
      const lasting = kept?.status === 'done' || kept?.status === 'missing';
      return [messageId, lasting ? kept : WAITING];
    }),
  );
  const lastMessageId = messageIds.at(-1);
  const conversation = reopenedConversation(previous, lastMessageId);
  return { conversation, messages, lastMessageId, streaming: true };
}

function withMessages(
  messages: ReadonlyMap<string, SummaryState>,
  told: MessagesEvent['summaries'],
): ReadonlyMap<string, SummaryState> {
  const next = new Map(messages);
  for (const { messageId, summary } of told) {
    next.set(
      messageId,
      summary === null ? MISSING : { status: 'done', summary, expectedOfYou: null },
    );
  }
  return next;
}

// Conversation and messages are told apart, in either order: an event changes its part alone.
function told(state: SummariesState, event: SummaryEvent): SummariesState {
  switch (event.type) {
    case 'conversation': {
      const { summary, expectedOfYou, complete } = event;
      const status = complete ? 'done' : 'writing';
      return { ...state, conversation: { status, summary, expectedOfYou } };
    }
    case 'conversationMissing':
      return { ...state, conversation: MISSING };
    case 'messages':
      return { ...state, messages: withMessages(state.messages, event.summaries) };
    case 'failed': {
      const failure: SummaryState = { status: 'failed', code: event.code };
      return event.part === 'conversation'
        ? { ...state, conversation: failure }
        : { ...state, messages: settlePending(state.messages, failure) };
    }
    // Heard by the reading of the stream, which it keeps alive: nothing changes.
    case 'heartbeat':
      return state;
    // The summaries of this thread were not asked for: nothing to tell.
    case 'notRequested':
      return state;
  }
}

/** The summaries of a thread, after `action`. */
export function nextSummaries(state: SummariesState, action: SummariesAction): SummariesState {
  switch (action.type) {
    case 'opened':
      return opened(state, action.messageIds);
    case 'told':
      return told(state, action.event);
    case 'ended':
      return {
        ...state,
        conversation: isPending(state.conversation) ? UNAVAILABLE : state.conversation,
        messages: settlePending(state.messages, UNAVAILABLE),
        streaming: false,
      };
  }
}

/**
 * Whether a summary of the thread is being written, written, or settled as missing: a box that shows
 * one stays on screen, whatever the thread says of being followed when it is read again.
 */
export function holdsWritten({ conversation, messages }: Summaries): boolean {
  return [conversation, ...messages.values()].some(
    ({ status }) => status === 'writing' || status === 'done' || status === 'missing',
  );
}

/** The summaries of a thread made of these messages, as its stream opens. */
export function initialSummaries(messageIds: string[]): SummariesState {
  const nothing = { conversation: WAITING, messages: new Map(), lastMessageId: undefined };
  return opened({ ...nothing, streaming: false }, messageIds);
}
