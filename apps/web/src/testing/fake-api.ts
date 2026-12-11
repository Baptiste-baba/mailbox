import type {
  AiStatus,
  AuthStatus,
  MailboxAuthorization,
  MailboxList,
  MailboxSummary,
  MailProviderList,
  MessageBody,
  PasskeyCreationOptions,
  PasskeyList,
  PasskeyRequestOptions,
  SetupResponse,
  Thread,
  ThreadPage,
  ThreadSummary,
  TotpEnrollment,
} from '@mailbox/shared';
import { vi } from 'vitest';
import { FakeEventSource } from './fake-event-source.ts';
import { personalMailbox } from './test-mailboxes.ts';

export const testMailboxes: MailboxList = {
  mailboxes: [
    { ...personalMailbox, id: 'mailbox-personal', address: 'alex@example.com', unreadCount: 1 },
  ],
};

export function testThread(id: string, unread: boolean): ThreadSummary {
  return {
    id,
    mailboxId: 'mailbox-personal',
    subject: `Sujet ${id}`,
    sender: { name: `Expéditeur ${id}`, address: `${id}@example.com` },
    snippet: 'Bonjour,',
    lastMessageAt: '2026-11-08T08:00:00.000Z',
    unread,
    messageCount: 1,
    hasAttachments: false,
  };
}

/** What a fake route answers: the data of the contract or a response, at once or late. */
type Answer<Data = never> = Data | Response | Promise<Data | Response>;

interface FakeApi {
  threadPages?: (url: URL) => Answer<ThreadPage>;
  thread?: (threadId: string) => Answer<Thread>;
  /** The HTML body of a message, given its id. */
  messageBody?: (messageId: string) => Answer<MessageBody>;
  /** Whether the AI is set up: not, unless the test says so. */
  aiStatus?: () => Answer<AiStatus>;
  /** The stream of the summaries of a thread, given what the app asked and its signal. */
  threadSummaries?: (url: URL, signal: AbortSignal | undefined) => Answer;
  mailboxes?: () => Answer<MailboxList>;
  /** The providers the server has a client for. */
  mailProviders?: () => Answer<MailProviderList>;
  /** Answers the start of a mailbox connection, given what the app sent. */
  startMailboxConnection?: (body: unknown) => Answer<MailboxAuthorization>;
  /** Answers the end of a mailbox connection, given what the provider sent the browser back with. */
  completeMailboxConnection?: (body: unknown) => Answer<MailboxSummary>;
  /** Answers the start of a reconnection, given the mailbox it is for. */
  startMailboxReconnection?: (mailboxId: string) => Answer<MailboxAuthorization>;
  removeMailbox?: (mailboxId: string) => Answer;
  authStatus?: () => Answer<AuthStatus>;
  /** Answers the setup requests, given the body the app sent. */
  setupEnrollment?: (body: unknown) => Answer<TotpEnrollment>;
  setup?: (body: unknown) => Answer<SetupResponse>;
  /** Answers the sign-in, given the body the app sent. */
  login?: (body: unknown) => Answer;
  /** Answers the sign-in with a passkey: its options, then the passkey the app sent. */
  passkeyLoginOptions?: () => Answer<PasskeyRequestOptions>;
  passkeyLogin?: (body: unknown) => Answer;
  /** The passkeys of the account, for the security settings. */
  passkeys?: () => Answer<PasskeyList>;
  /** Answers the changes of the passkeys, given what the app sent. */
  passkeyCreationOptions?: () => Answer<PasskeyCreationOptions>;
  addPasskey?: (body: unknown) => Answer;
  removePasskey?: (passkeyId: string) => Answer;
  /** Answers the confirmation of the identity: its options, then the proof the app sent. */
  identityConfirmationOptions?: () => Answer<PasskeyRequestOptions>;
  confirmIdentity?: (body: unknown) => Answer;
  /** Answers the sign-out of this device, and of the other ones. */
  logout?: () => Answer;
  logoutOthers?: () => Answer;
  /** Answers the requests replacing the authenticator app. */
  authenticatorSecret?: () => Answer<TotpEnrollment>;
  authenticatorReplacement?: (body: unknown) => Answer;
}

/** An error of the api contract, as the api answers it. */
export function apiError(status: number, code: string, details?: object) {
  return () => Response.json({ code, message: code, details }, { status });
}

/** What the api answers when it fails on its side. */
export const serverError = apiError(500, 'INTERNAL_ERROR');

/** What the api answers to an action done, with nothing to say. */
export const noContent = () => new Response(null, { status: 204 });

/** What the api answers to a request without a valid session. */
export const unauthenticated = apiError(401, 'UNAUTHENTICATED');

const notFound = apiError(404, 'THREAD_NOT_FOUND');

const TEST_TOTP_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

/** A secret for the authenticator app, as the api gives it. */
export const testEnrollment: TotpEnrollment = {
  secret: TEST_TOTP_SECRET,
  otpauthUri: `otpauth://totp/MailBox:alex?secret=${TEST_TOTP_SECRET}&issuer=MailBox`,
};

const signedIn = (): AuthStatus => ({ state: 'signedIn', username: 'alex' });
const noThread = (): ThreadPage => ({ threads: [], nextCursor: null });

interface FakeRequest {
  /** The body the app sent, parsed. */
  sent: unknown;
  url: URL;
  /** What stands for `:id` in the route's path. */
  id: string;
  /** Cut when the app stops waiting for the answer. */
  signal: AbortSignal | undefined;
}

type FakeRoute = (request: FakeRequest) => Answer<object>;

/**
 * The route for `METHOD /path`, else the one whose path has `:id` in place of one part of it, with
 * what stands for its id.
 */
function findRoute(routes: Record<string, FakeRoute>, method: string, path: string) {
  const exact = routes[`${method} ${path}`];
  if (exact !== undefined) {
    return { route: exact, id: '' };
  }
  const parts = path.split('/');
  for (const [position, part] of parts.entries()) {
    const withId = parts.map((kept, index) => (index === position ? ':id' : kept)).join('/');
    const route = routes[`${method} ${withId}`];
    if (route !== undefined) {
      return { route, id: decodeURIComponent(part) };
    }
  }
  return undefined;
}

/** The fetch of the browser, answering from `routes`: a request no route expects fails, naming it. */
function fetchFrom(routes: Record<string, FakeRoute>) {
  return vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, window.location.origin);
    const method = init?.method ?? 'GET';
    const found = findRoute(routes, method, url.pathname);
    if (found === undefined) {
      throw new Error(`The fake api has no route for ${method} ${url.pathname}`);
    }
    const sent: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const signal = init?.signal ?? undefined;
    const body = await found.route({ sent, url, id: found.id, signal });
    return body instanceof Response ? body : Response.json(body);
  });
}

/**
 * Answers the app's requests to the api as the given functions say, and records them. A request
 * no route expects fails, naming it. The events of the server are told by the test, through
 * serverEvents().
 */
export function fakeApi({
  threadPages = noThread,
  thread = notFound,
  messageBody = apiError(404, 'MESSAGE_NOT_FOUND'),
  aiStatus = () => ({ configured: false }),
  threadSummaries = apiError(409, 'AI_NOT_CONFIGURED'),
  mailboxes = () => testMailboxes,
  mailProviders = () => ({ providers: ['gmail'] }),
  startMailboxConnection = serverError,
  completeMailboxConnection = serverError,
  startMailboxReconnection = serverError,
  removeMailbox = serverError,
  authStatus = signedIn,
  setupEnrollment = serverError,
  setup = serverError,
  login = serverError,
  passkeyLoginOptions = serverError,
  passkeyLogin = serverError,
  passkeys = () => ({ passkeys: [] }),
  passkeyCreationOptions = serverError,
  addPasskey = serverError,
  removePasskey = serverError,
  identityConfirmationOptions = serverError,
  confirmIdentity = serverError,
  logout = serverError,
  logoutOthers = serverError,
  authenticatorSecret = serverError,
  authenticatorReplacement = serverError,
}: FakeApi = {}) {
  const routes: Record<string, FakeRoute> = {
    'GET /api/threads': ({ url }) => threadPages(url),
    'GET /api/threads/:id': ({ id }) => thread(id),
    'GET /api/messages/:id/body': ({ id }) => messageBody(id),
    'GET /api/ai/status': () => aiStatus(),
    'GET /api/threads/:id/summaries': ({ url, signal }) => threadSummaries(url, signal),
    'GET /api/mailboxes': () => mailboxes(),
    'GET /api/mail-providers': () => mailProviders(),
    'POST /api/mailboxes/connection': ({ sent }) => startMailboxConnection(sent),
    'POST /api/mailboxes/connection/completion': ({ sent }) => completeMailboxConnection(sent),
    'POST /api/mailboxes/:id/reconnection': ({ id }) => startMailboxReconnection(id),
    'DELETE /api/mailboxes/:id': ({ id }) => removeMailbox(id),
    'GET /api/auth/status': () => authStatus(),
    'POST /api/auth/setup/totp-secret': ({ sent }) => setupEnrollment(sent),
    'POST /api/auth/setup': ({ sent }) => setup(sent),
    'POST /api/auth/login': ({ sent }) => login(sent),
    'POST /api/auth/passkey-login/options': () => passkeyLoginOptions(),
    'POST /api/auth/passkey-login': ({ sent }) => passkeyLogin(sent),
    'GET /api/auth/passkeys': () => passkeys(),
    'POST /api/auth/passkeys': ({ sent }) => addPasskey(sent),
    'POST /api/auth/passkeys/options': () => passkeyCreationOptions(),
    'DELETE /api/auth/passkeys/:id': ({ id }) => removePasskey(id),
    'POST /api/auth/identity-confirmation/options': () => identityConfirmationOptions(),
    'POST /api/auth/identity-confirmation': ({ sent }) => confirmIdentity(sent),
    'POST /api/auth/logout': () => logout(),
    'POST /api/auth/logout/others': () => logoutOthers(),
    'POST /api/auth/totp/secret': () => authenticatorSecret(),
    'PUT /api/auth/totp': ({ sent }) => authenticatorReplacement(sent),
  };
  const fetchMock = fetchFrom(routes);
  vi.stubGlobal('fetch', fetchMock);
  // The server's events too: a test tells them through serverEvents().
  FakeEventSource.opened = [];
  vi.stubGlobal('EventSource', FakeEventSource);
  return fetchMock;
}

/** What the app last sent to `path` in a request with a body, as it was parsed. */
export function lastBodySentTo(fetchMock: ReturnType<typeof fakeApi>, path: string): unknown {
  const sent = fetchMock.mock.calls.findLast(
    ([url, init]) => url === path && init?.body !== undefined,
  )?.[1]?.body;
  return sent === undefined ? undefined : JSON.parse(String(sent));
}

/** How many requests the app made to `path`, whatever their query. */
export function requestsTo(fetchMock: ReturnType<typeof fakeApi>, path: string): number {
  return fetchMock.mock.calls.filter(([url]) => url.split('?')[0] === path).length;
}
