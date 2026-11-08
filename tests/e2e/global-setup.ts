import "dotenv/config";
import { runMigrations } from "../../src/server/db/migrate";
import { resetDb, testDatabaseUrl, testDb } from "../integration/test-db";

export default async function globalSetup() {
  const url = testDatabaseUrl();
  await runMigrations(url);
  const db = testDb();
  await resetDb(db);
  await db.$client.end();
}
