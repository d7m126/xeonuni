import { defineConfig, devices } from "@playwright/test";
import { suiteDatabaseUrl } from "./tests/helpers/database-url";

const port = 3100;

// Always the tests' own database, for the app and for tests that read it directly. This
// replaces any DATABASE_URL already set, and wins over .env.
process.env.DATABASE_URL = suiteDatabaseUrl();

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  use: { baseURL: `http://127.0.0.1:${port}` },
  projects: [
    { name: "computer", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `node --import tsx tests/helpers/prepare.ts && npm start -- -p ${port}`,
    // "View as" is off unless switched on.
    env: { DATABASE_URL: process.env.DATABASE_URL, VIEW_AS: "on" },
    url: `http://127.0.0.1:${port}/en`,
    timeout: 180_000,
  },
});
