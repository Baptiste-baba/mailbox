import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema/index.ts';

// One user only: a few connections cover concurrent requests and keep Postgres memory low on the NAS.
const MAX_CONNECTIONS = 5;

/** How long a new connection to Postgres may take before it fails, whoever opens it. */
export const DATABASE_CONNECTION_TIMEOUT_MS = 5_000;

export function createDatabase(databaseUrl: string, onIdleClientError: (error: Error) => void) {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: MAX_CONNECTIONS,
    connectionTimeoutMillis: DATABASE_CONNECTION_TIMEOUT_MS,
  });
  // The pool already discards the broken client; without a listener, a Postgres restart would crash the process.
  pool.on('error', onIdleClientError);
  // Columns are camelCase in the code, snake_case in Postgres.
  return drizzle({ client: pool, schema, casing: 'snake_case' });
}

export type Database = ReturnType<typeof createDatabase>;

/** What `database.transaction` hands its callback: queries that commit or roll back together. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export async function pingDatabase(database: Database): Promise<void> {
  await database.execute(sql`select 1`);
}
