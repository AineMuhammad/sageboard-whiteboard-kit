import "dotenv/config";
import { runMigrations } from "../src/server/db/migrate";

const url = process.argv.includes("--test") ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL (or TEST_DATABASE_URL with --test) before running migrations.");
  process.exit(1);
}

runMigrations(url)
  .then(() => console.log("Migrations applied."))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
