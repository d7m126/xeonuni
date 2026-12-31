import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

/** The PostgreSQL server for tests. Its database is only used to create and drop others. */
export const serverUrl = process.env.TEST_DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5432/journey_test";

/**
 * The database the suite's app reads: its own, dropped and filled again on every run. Its name is
 * made from the test database's, so it is never the development database.
 */
export function suiteDatabaseUrl() {
  const url = new URL(serverUrl);
  url.pathname += "_playwright_suite";
  const development = existsSync(".env") ? parseEnv(readFileSync(".env", "utf8")).DATABASE_URL : undefined;
  if (development && new URL(development).pathname === url.pathname) {
    throw new Error(`.env points at ${url.pathname}, which the tests would delete. Use another database.`);
  }
  return url.toString();
}
