import "dotenv/config";
import { readCollabSecret } from "../../src/server/collab-token";
import { createDb } from "../../src/server/db/client";
import { postgresPersistence } from "./persistence";
import { createCollabServer } from "./server";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set.");

  const db = createDb(databaseUrl, { max: 10 });
  const collab = await createCollabServer({
    secret: readCollabSecret(),
    persistence: postgresPersistence(db),
    port: Number(process.env.PORT ?? process.env.COLLAB_PORT ?? 1234),
    host: process.env.COLLAB_HOST ?? "0.0.0.0",
    allowedOrigins: (process.env.COLLAB_ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    revalidateIntervalMs: Number(process.env.COLLAB_REVALIDATE_MS ?? 30_000),
  });
  console.log(`[collab] Yjs server listening on :${collab.port}`);

  const shutdown = async (signal: string) => {
    console.log(`[collab] ${signal} received, saving open boards…`);
    await collab.close();
    await db.$client.end();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error) => {
  console.error("[collab] Failed to start", error);
  process.exit(1);
});
