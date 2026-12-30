import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test as base, expect } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { serverUrl } from "./database-url";

async function onServer(sql: string) {
  const client = new Client({ connectionString: serverUrl });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

/** A new, empty database of its own. */
export async function createDatabase() {
  const name = `journey_tmp_${randomUUID().replaceAll("-", "")}`;
  await onServer(`CREATE DATABASE ${name} ENCODING 'UTF8' TEMPLATE template0`);
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  return { url: url.toString(), drop: () => onServer(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`) };
}

/** Runs a command against one database and returns how it ended, without throwing. */
export function run(
  file: string,
  args: string[],
  databaseUrl: string | undefined,
  options: { cwd?: string; env?: Record<string, string> } = {},
) {
  const env: NodeJS.ProcessEnv = { ...process.env, ...options.env };
  if (databaseUrl === undefined) delete env.DATABASE_URL;
  else env.DATABASE_URL = databaseUrl;
  return new Promise<{ code: number; output: string }>((resolve) => {
    execFile(file, args, { env, cwd: options.cwd, timeout: 60_000 }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === "number" ? error.code : -1) : 0;
      resolve({ code, output: stdout + stderr });
    });
  });
}

export const prisma = (args: string[], databaseUrl: string) =>
  run("node_modules/.bin/prisma", args, databaseUrl);

/**
 * `databaseUrl`: a migrated temporary database, one per worker.
 * `db`: a connection to it inside a transaction that is rolled back after the test.
 */
export const test = base.extend<{ db: Client }, { databaseUrl: string }>({
  databaseUrl: [
    async ({}, provide) => {
      const database = await createDatabase();
      try {
        const migrated = await prisma(["migrate", "deploy"], database.url);
        expect(migrated.code, migrated.output).toBe(0);
        await provide(database.url);
      } finally {
        await database.drop();
      }
    },
    { scope: "worker" },
  ],
  db: async ({ databaseUrl }, provide) => {
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      await client.query("BEGIN");
      await provide(client);
      await client.query("ROLLBACK");
    } finally {
      await client.end();
    }
  },
});

/** Inserts one row and returns it. An id is made up unless given or the table has none. */
export async function insert(db: Client, table: string, row: Record<string, unknown>) {
  const withoutId = table === "MentorAssignment" || table === "RoleSkill";
  const full: Record<string, unknown> = withoutId ? row : { id: randomUUID(), ...row };
  const columns = Object.keys(full);
  const result = await db.query(
    `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(", ")})
     VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING *`,
    Object.values(full),
  );
  return result.rows[0];
}

/** The database refuses the change, naming this constraint; the transaction stays usable. */
export async function refused(db: Client, change: () => Promise<unknown>, code: string, constraint: string) {
  await db.query("SAVEPOINT refused");
  await expect(change()).rejects.toMatchObject({ code, constraint });
  await db.query("ROLLBACK TO SAVEPOINT refused");
}

export const CHECK = "23514";
export const UNIQUE = "23505";
export const FOREIGN_KEY = "23503";

export async function seedDatabase(url: string, env: Record<string, string> = {}) {
  const result = await run(
    process.execPath,
    ["--require", path.resolve("tests/helpers/preload.cjs"), "--import", pathToFileURL(require.resolve("tsx")).href, "prisma/seed.ts"],
    url,
    { env },
  );
  expect(result.code, result.output).toBe(0);
}

/** A migrated temporary database with the sample data; `seed` fills it again. */
export async function createSampleDatabase(env: Record<string, string> = {}) {
  const database = await createDatabase();
  const migrated = await prisma(["migrate", "deploy"], database.url);
  expect(migrated.code, migrated.output).toBe(0);
  const seed = () => seedDatabase(database.url, env);
  await seed();
  return { ...database, seed };
}
