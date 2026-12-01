import { mailboxListSchema, setupResponseSchema } from '@mailbox/shared';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiError } from './api-error.ts';
import { fetchApi, postApi, sendApi } from './fetch-api.ts';
import { ServerUnreachableError } from './server-unreachable-error.ts';

function answer(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(body, { status })),
  );
}

describe('fetchApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('gives the answer once it follows the contract', async () => {
    answer(200, { mailboxes: [] });

    await expect(fetchApi('/mailboxes', mailboxListSchema)).resolves.toEqual({ mailboxes: [] });
  });

  test('turns an error of the contract into an ApiError with its code', async () => {
    answer(404, { code: 'THREAD_NOT_FOUND', message: 'Thread not found' });

    await expect(fetchApi('/threads/thread-0', mailboxListSchema)).rejects.toEqual(
      new ApiError('THREAD_NOT_FOUND', 404),
    );
  });

  test('keeps the details the contract adds to an error', async () => {
    answer(429, {
      code: 'TOO_MANY_ATTEMPTS',
      message: 'Too many failed attempts',
      details: { retryAfterSeconds: 42 },
    });

    await expect(fetchApi('/auth/status', mailboxListSchema)).rejects.toMatchObject({
      code: 'TOO_MANY_ATTEMPTS',
      details: { retryAfterSeconds: 42 },
    });
  });

  test('tells a server that does not answer apart from an error it answers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    await expect(fetchApi('/mailboxes', mailboxListSchema)).rejects.toBeInstanceOf(
      ServerUnreachableError,
    );
  });

  test('rejects an answer that breaks the contract', async () => {
    answer(200, { mailboxes: [{ id: 'mailbox-1' }] });

    await expect(fetchApi('/mailboxes', mailboxListSchema)).rejects.toThrow();
  });
});

describe('postApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('sends its body as JSON, and gives the answer once it follows the contract', async () => {
    const answered = { recoveryCodes: Array.from({ length: 10 }, () => 'ABCD-EFGH-JKLM') };
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json(answered, { status: 201 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      postApi('/auth/setup', { username: 'alex' }, setupResponseSchema),
    ).resolves.toEqual(answered);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/auth/setup');
    expect(init).toMatchObject({ method: 'POST', body: '{"username":"alex"}' });
  });
});

/** AbortSignal.timeout, on the fake clock of the test, which it does not follow by itself. */
function timeoutOnFakeClock(milliseconds: number): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => {
    controller.abort(new DOMException('The request timed out', 'TimeoutError'));
  }, milliseconds);
  return controller.signal;
}

/** The api, answering after `delayMs`, unless the browser gives the request up first. */
function answerAfter(delayMs: number) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          const answering = setTimeout(() => resolve(Response.json({ mailboxes: [] })), delayMs);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(answering);
            reject(init.signal?.reason);
          });
        }),
    ),
  );
}

describe('waiting for the api', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(timeoutOnFakeClock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test('gives up a read the api leaves unanswered for 15 seconds', async () => {
    answerAfter(20_000);

    const read = expect(fetchApi('/mailboxes', mailboxListSchema)).rejects.toBeInstanceOf(
      ServerUnreachableError,
    );
    await vi.advanceTimersByTimeAsync(15_000);

    await read;
  });

  // Regression: removing a mailbox, or finishing its connection, waits on the provider, which may
  // take the api longer than 15 seconds; the app told a failure while the action succeeded.
  test('waits for the outcome of an action the api takes a minute to carry out', async () => {
    answerAfter(60_000);

    const removal = expect(sendApi('DELETE', '/mailboxes/mailbox-1', undefined)).resolves;
    await vi.advanceTimersByTimeAsync(60_000);

    await removal.toBeUndefined();
  });

  test('gives up an action the api leaves unanswered for 90 seconds', async () => {
    answerAfter(120_000);

    const removal = expect(sendApi('DELETE', '/mailboxes/mailbox-1', undefined)).rejects;
    await vi.advanceTimersByTimeAsync(90_000);

    await removal.toBeInstanceOf(ServerUnreachableError);
  });
});

describe('sendApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('removes what `path` names, sending nothing else', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) => new Response(null, { status: 204 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await sendApi('DELETE', '/auth/passkeys/passkey-1', undefined);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/auth/passkeys/passkey-1');
    expect(init?.method).toBe('DELETE');
    expect(init?.body).toBeUndefined();
    expect(new Headers(init?.headers).has('content-type')).toBe(false);
  });
});
