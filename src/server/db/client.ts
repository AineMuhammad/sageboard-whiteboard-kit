import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema> & { $client: postgres.Sql };

export function createDb(url: string, options: { max?: number } = {}): Database {
  // prepare: false keeps the client compatible with transaction-mode poolers such as Neon's.
  const client = postgres(url, { max: options.max ?? 5, prepare: false, onnotice: () => {} });
  return drizzle(client, { schema });
}

const globalForDb = globalThis as unknown as { __whiteboardDb?: Database };

/** Process-wide database handle, reused across hot reloads and serverless invocations. */
export function getDb(): Database {
  if (!globalForDb.__whiteboardDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
    globalForDb.__whiteboardDb = createDb(url);
  }
  return globalForDb.__whiteboardDb;
}
