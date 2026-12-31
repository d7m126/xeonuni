// Run by playwright.config.ts before the app starts: a fresh sample database, then the build.
import { execFileSync } from "node:child_process";
import { Client } from "pg";
import { serverUrl, suiteDatabaseUrl } from "./database-url";

async function main() {
  const url = suiteDatabaseUrl();
  const name = new URL(url).pathname.slice(1);
  const server = new Client({ connectionString: serverUrl });
  await server.connect();
  await server.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await server.query(`CREATE DATABASE "${name}" ENCODING 'UTF8' TEMPLATE template0`);
  await server.end();

  const npm = (script: string, databaseUrl: string) =>
    execFileSync("npm", ["run", script], { stdio: "inherit", env: { ...process.env, DATABASE_URL: databaseUrl } });
  npm("db:migrate", url);
  npm("db:seed", url);
  // Nothing listens there: the build must not need a database.
  npm("build", "postgresql://nobody@127.0.0.1:1/none");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
