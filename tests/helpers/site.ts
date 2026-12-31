// An app with its own sample database, for tests that change data. One per worker; `reset` puts the
// sample data back, so a test that uses it must call it first and no other test is disturbed.
import { test as base } from "@playwright/test";
import { Client } from "pg";
import { startApp } from "./app";
import { createSampleDatabase } from "./database";

export type Site = {
  url: string;
  databaseUrl: string;
  db: Client;
  /** The sample data, fresh. */
  reset: () => Promise<void>;
};

export const test = base.extend<{ site: Site }, { sharedSite: Site }>({
  sharedSite: [
    async ({}, provide) => {
      const database = await createSampleDatabase();
      const db = new Client({ connectionString: database.url });
      try {
        await db.connect();
        const app = await startApp(database.url);
        try {
          await provide({ url: app.url, databaseUrl: database.url, db, reset: database.seed });
        } finally {
          await app.stop();
        }
      } finally {
        await db.end();
        await database.drop();
      }
    },
    { scope: "worker", timeout: 60_000 },
  ],
  site: async ({ sharedSite }, provide) => {
    await sharedSite.reset();
    await provide(sharedSite);
  },
});

/** Everything a step change can touch, to show that nothing did. */
export async function stepState(db: Client) {
  const rows = async (sql: string) => (await db.query(sql)).rows;
  return {
    steps: await rows(`SELECT "id", "status", "completedAt" FROM "Step" ORDER BY "id"`),
    submissions: await rows(`SELECT "id", "stepId", "note", "link" FROM "StepSubmission" ORDER BY "id"`),
    reviews: await rows(
      `SELECT "id", "stepId", "submissionId", "reviewerId", "decision", "comment" FROM "StepReview" ORDER BY "id"`,
    ),
  };
}
