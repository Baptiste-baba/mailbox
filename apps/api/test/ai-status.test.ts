import type { Database } from '@mailbox/db';
import { AI_STATUS_PATH, aiStatusSchema } from '@mailbox/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type RunningApi, startApi } from './start-api.ts';
import { signInOnFreshInstance } from './test-account.ts';
import { openTestDatabase } from './test-database.ts';

let withoutKey: RunningApi;
let withKey: RunningApi;
let database: Database;
let cookie: string;

beforeAll(async () => {
  database = openTestDatabase();
  withoutKey = await startApi();
  // Both instances share the database, so the session of the first one is valid on the second.
  cookie = await signInOnFreshInstance(withoutKey, database);
  withKey = await startApi({ ANTHROPIC_API_KEY: 'test-key' });
});

afterAll(async () => {
  await withoutKey.close();
  await withKey.close();
  await database.$client.end();
});

describe('GET /api/ai/status', () => {
  it('says the AI is not set up when the instance has no Anthropic key', async () => {
    const response = await fetch(`${withoutKey.url}/api${AI_STATUS_PATH}`, {
      headers: { cookie: cookie },
    });

    expect(aiStatusSchema.parse(await response.json())).toEqual({ configured: false });
  });

  it('says the AI is set up when the instance has an Anthropic key', async () => {
    const response = await fetch(`${withKey.url}/api${AI_STATUS_PATH}`, {
      headers: { cookie: cookie },
    });

    expect(aiStatusSchema.parse(await response.json())).toEqual({ configured: true });
  });

  it('is closed to a visitor without a session', async () => {
    const response = await fetch(`${withKey.url}/api${AI_STATUS_PATH}`);

    expect(response.status).toBe(401);
  });
});
