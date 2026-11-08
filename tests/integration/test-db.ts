import "dotenv/config";
import { createDb, type Database } from "@/server/db/client";

/** Integration tests truncate tables, so they refuse to run against anything not named like a test DB. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set. See .env.example.");
  const name = new URL(url).pathname.slice(1);
  if (!/test/i.test(name)) throw new Error(`Refusing to run tests against database "${name}": its name must contain "test".`);
  return url;
}

export function testDb(): Database {
  return createDb(testDatabaseUrl(), { max: 3 });
}

export async function resetDb(db: Database): Promise<void> {
  await db.$client`TRUNCATE share_links, boards CASCADE`;
}
