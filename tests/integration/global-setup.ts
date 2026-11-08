import "dotenv/config";
import { runMigrations } from "@/server/db/migrate";
import { testDatabaseUrl } from "./test-db";

export default async function setup() {
  await runMigrations(testDatabaseUrl());
}
