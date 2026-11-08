import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

/**
 * E2E tests run a production build against TEST_DATABASE_URL on separate ports (3100 / 1235),
 * so they never touch dev data and can run while `npm run dev` is up.
 */
const testDb = process.env.TEST_DATABASE_URL;
if (!testDb) throw new Error("TEST_DATABASE_URL is not set. See .env.example.");

const WEB_PORT = 3100;
const COLLAB_PORT = 1235;
const env = {
  DATABASE_URL: testDb,
  COLLAB_SECRET: "e2e-collab-secret-0123456789abcdef-0123",
  COLLAB_PUBLIC_URL: `ws://localhost:${COLLAB_PORT}`,
  COLLAB_PORT: String(COLLAB_PORT),
  PORT: String(COLLAB_PORT),
  COLLAB_ALLOWED_ORIGINS: "",
  COLLAB_REVALIDATE_MS: "500",
};

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } }, testIgnore: /mobile/ },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 375, height: 740 } }, testMatch: /mobile/ },
  ],
  webServer: [
    {
      command: "npx tsx server/collab/index.ts",
      url: `http://localhost:${COLLAB_PORT}/healthz`,
      env,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: process.env.E2E_SKIP_BUILD ? `npx next start -p ${WEB_PORT}` : `npx next build && npx next start -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      env,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
