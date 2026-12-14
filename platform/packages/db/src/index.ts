import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export * from './schema';

export type Database = ReturnType<typeof createDb>;

/**
 * Create a Drizzle client. Call once per process (or per request in edge-less
 * Node runtimes). `max` keeps the pool small on a single VPS.
 */
export function createDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL is required');
  const client = postgres(url, { max: 10, idle_timeout: 20, connect_timeout: 10 });
  return drizzle(client, { schema });
}
