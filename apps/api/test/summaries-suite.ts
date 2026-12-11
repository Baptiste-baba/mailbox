import type { Database } from '@mailbox/db';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { FakeClaudeByPrompt } from './fake-claude-by-prompt.ts';
import { type RunningApi, startApi } from './start-api.ts';
import { signInOnFreshInstance } from './test-account.ts';
import { openTestDatabase } from './test-database.ts';
import { insertTestMailbox, resetMailTables } from './test-mail.ts';

/** What every test of the summaries works with. */
export interface SummariesSuite {
  readonly database: Database;
  /** The session of the user, valid on every api of the suite: they share the database. */
  readonly cookie: string;
  /** A connected mailbox, with no thread until a test inserts one. */
  readonly mailboxId: string;
  /** An api with an Anthropic key, a new one for each test. */
  readonly api: RunningApi;
  /** The Claude of that api, installed before it started: its client keeps the `fetch` it finds. */
  readonly claude: FakeClaudeByPrompt;
}

interface ApiWithClaude {
  api: RunningApi;
  claude: FakeClaudeByPrompt;
  restoreFetch: () => void;
}

async function startApiWithClaude(): Promise<ApiWithClaude> {
  const claude = new FakeClaudeByPrompt();
  const restoreFetch = claude.install();
  return { api: await startApi({ ANTHROPIC_API_KEY: 'test-key' }), claude, restoreFetch };
}

/**
 * Signs in once, starts each test with a fresh api and a fresh Claude, and leaves no mail behind:
 * the hooks of a test file of the summaries.
 */
export function useSummariesSuite(): SummariesSuite {
  const database = openTestDatabase();
  let cookie = '';
  let mailboxId = '';
  let current: ApiWithClaude | undefined;
  const started = (): ApiWithClaude => {
    if (current === undefined) {
      throw new Error('The api of the test is not started');
    }
    return current;
  };
  beforeAll(async () => {
    const signingIn = await startApi();
    cookie = await signInOnFreshInstance(signingIn, database);
    await signingIn.close();
    await resetMailTables(database);
    mailboxId = await insertTestMailbox(database, {
      name: 'Travail',
      address: 'alex@studio.example',
    });
  });
  afterAll(async () => {
    await resetMailTables(database);
    await database.$client.end();
  });
  beforeEach(async () => {
    current = await startApiWithClaude();
  });
  afterEach(async () => {
    const { api, restoreFetch } = started();
    await api.close();
    restoreFetch();
    current = undefined;
  });
  return {
    database,
    get cookie() {
      return cookie;
    },
    get mailboxId() {
      return mailboxId;
    },
    get api() {
      return started().api;
    },
    get claude() {
      return started().claude;
    },
  };
}
