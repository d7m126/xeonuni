import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import * as data from "../prisma/sample-data";
import { createDatabase, prisma, run } from "./helpers/database";

// No browser needed, so run once instead of once per screen size.
test.skip(({ isMobile }) => isMobile, "the sample data does not depend on the screen size");

const preload = path.resolve("tests/helpers/preload.cjs");

/** Runs prisma/seed.ts, reporting its connections; see helpers/preload.cjs. */
const seed = (databaseUrl: string | undefined, options: { cwd?: string; env?: Record<string, string> } = {}) =>
  run(
    process.execPath,
    ["--require", preload, "--import", pathToFileURL(require.resolve("tsx")).href, path.resolve("prisma/seed.ts")],
    databaseUrl,
    options,
  );

async function seeded(databaseUrl: string, env?: Record<string, string>) {
  const result = await seed(databaseUrl, { env });
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain("Sample data loaded.");
}

/** Gives the test its own migrated database and a connection to it. */
async function withDatabase(body: (db: Client, url: string) => Promise<void>) {
  const database = await createDatabase();
  const db = new Client({ connectionString: database.url });
  try {
    const migrated = await prisma(["migrate", "deploy"], database.url);
    expect(migrated.code, migrated.output).toBe(0);
    await db.connect();
    await body(db, database.url);
  } finally {
    await db.end();
    await database.drop();
  }
}

const rows = async (db: Client, sql: string) => (await db.query(sql)).rows;

const tables = [
  "BigStep", "Feedback", "JobRole", "LearningPath", "MentorAssignment", "Person",
  "RoleSkill", "Skill", "SkillRating", "Step", "StepReview",
];
// These three get a new id each time; nothing refers to it.
const generatedIds = ["Feedback", "SkillRating", "StepReview"];

async function content(db: Client) {
  const result: Record<string, string[]> = {};
  for (const table of tables) {
    const found = await rows(db, `SELECT * FROM "${table}"`);
    result[table] = found
      .map((row) => JSON.stringify(generatedIds.includes(table) ? { ...row, id: undefined } : row))
      .sort();
  }
  return result;
}

/** Changes of every sort: an added row, a changed one and a removed one. */
async function disturb(db: Client) {
  await db.query(`INSERT INTO "Person" ("id", "nameEn", "role") VALUES ('extra', 'Extra Person', 'admin')`);
  await db.query(
    `INSERT INTO "LearningPath" ("id", "traineeId", "kind", "state", "titleEn")
     VALUES ('extra-track', 'extra', 'self_learning', 'private', 'Extra track')`,
  );
  await db.query(`UPDATE "Step" SET "titleEn" = 'Changed' WHERE "id" = 'week-10'`);
  await db.query(`DELETE FROM "Feedback"`);
}

test("npm run db:seed fills the database, and again gives the same content without what was added", async () => {
  await withDatabase(async (db, url) => {
    const result = await run("npm", ["run", "db:seed"], url);
    expect(result.code, result.output).toBe(0);
    for (const table of tables) expect((await content(db))[table].length, table).toBeGreaterThan(0);

    // A fixed clock: today's moments are capped at "now", which would differ between two runs.
    const again = () => seeded(url, { FAKE_NOW: fakeNow });
    await again();
    const first = await content(db);
    await again();
    expect(await content(db)).toEqual(first);
    await disturb(db);
    await again();
    expect(await content(db)).toEqual(first);
  });
});

test("if seeding fails near the end, the old data stays", async () => {
  await withDatabase(async (db, url) => {
    await seeded(url);
    await disturb(db);
    const before = await content(db);
    // Feedback is written last, after everything has been deleted and most rows written again.
    await db.query(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'made to fail'; END $$`);
    await db.query(`CREATE TRIGGER fail BEFORE INSERT ON "Feedback" FOR EACH ROW EXECUTE FUNCTION fail()`);
    const result = await seed(url);
    expect(result.code, result.output).toBe(1);
    expect(result.output).toContain("made to fail");
    expect(result.output).not.toContain("Sample data loaded.");
    expect(await content(db)).toEqual(before);
  });
});

// 22:30 UTC on the 14th is already the 15th for the company (Asia/Riyadh).
const fakeNow = "2027-03-14T22:30:00Z";
const onDay = (offset: number) =>
  new Date(Date.parse("2027-03-15T00:00:00Z") + offset * 86_400_000).toISOString().slice(0, 10);

test("dates count from today in the company's time zone, whatever the computer's", async () => {
  await withDatabase(async (db, url) => {
    await seeded(url, { FAKE_NOW: fakeNow, TZ: "America/Los_Angeles" });

    const due = await rows(db, `SELECT "id", "dueDate"::text AS date FROM "Step"`);
    const expected = data.paths.flatMap((p) =>
      p.bigSteps.flatMap((b) =>
        b.steps.map((s) => ({ id: s.id, date: s.dueInDays === undefined ? null : onDay(s.dueInDays) })),
      ),
    );
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
    expect(due.sort(byId)).toEqual(expected.sort(byId));
    expect(due.find((s) => s.id === "week-10")?.date).toBe("2027-03-12");

    const starts = await rows(db, `SELECT "id", "startDate"::text AS date FROM "LearningPath" WHERE "startDate" IS NOT NULL ORDER BY "id"`);
    expect(starts).toEqual([
      { id: "company", date: onDay(-73) },
      { id: "design", date: onDay(-14) },
      { id: "lina-company", date: onDay(-7) },
    ]);

    // It is 01:30 for the company: today's 09:00 UTC has not come yet, so those moments are "now".
    const capped = new Date(fakeNow).toISOString();
    const nineOn = (offset: number) => `${onDay(offset)}T09:00:00.000Z`;
    const moments = async (table: string) =>
      (await rows(db, `SELECT "traineeOrStep" AS "of", "createdAt" FROM (${table}) t ORDER BY 2, 1`)).map((r) => [
        r.of,
        r.createdAt.toISOString(),
      ]);
    expect(await moments(`SELECT "stepId" AS "traineeOrStep", "createdAt" FROM "StepReview"`)).toEqual([
      ["week-11", nineOn(-1)],
      ["lina-meet", capped],
    ]);
    expect(await moments(`SELECT "traineeId" AS "traineeOrStep", "createdAt" FROM "Feedback"`)).toEqual([
      ["omar", nineOn(-64)],
      ["omar", nineOn(-6)],
      ["lina", capped],
    ]);

    // After 09:00 UTC, today's moments are at 09:00 again.
    await seeded(url, { FAKE_NOW: "2027-03-15T10:00:00Z" });
    const [welcome] = await rows(db, `SELECT "createdAt" FROM "Feedback" WHERE "traineeId" = 'lina'`);
    expect(welcome.createdAt.toISOString()).toBe(nineOn(0));

    // Seeding on a later day moves the dates on.
    await seeded(url, { FAKE_NOW: "2027-03-20T08:00:00Z" });
    const [current] = await rows(db, `SELECT "dueDate"::text AS date FROM "Step" WHERE "id" = 'week-10'`);
    expect(current.date).toBe("2027-03-17");
  });
});

test("saved moments are right when the database's time zone is not UTC", async () => {
  await withDatabase(async (db, url) => {
    await db.query(`ALTER DATABASE ${new URL(url).pathname.slice(1)} SET timezone = 'Asia/Riyadh'`);
    await seeded(url, { FAKE_NOW: fakeNow });
    const [first] = await rows(db, `SELECT "createdAt" FROM "Feedback" ORDER BY "createdAt" LIMIT 1`);
    expect(first.createdAt.toISOString()).toBe(`${onDay(-64)}T09:00:00.000Z`);
  });
});

test("a time zone in the address does not move saved moments", async () => {
  await withDatabase(async (db, url) => {
    const address = new URL(url);
    address.searchParams.set("options", "-c TimeZone=Asia/Riyadh");
    await seeded(address.toString(), { FAKE_NOW: fakeNow });
    const [first] = await rows(db, `SELECT "createdAt" FROM "Feedback" ORDER BY "createdAt" LIMIT 1`);
    expect(first.createdAt.toISOString()).toBe(`${onDay(-64)}T09:00:00.000Z`);
  });
});

test("no saved moment is in the future", async () => {
  await withDatabase(async (db, url) => {
    // The real clock, then just after the company's midnight, when "today at 09:00 UTC" is ahead.
    for (const now of [undefined, "2027-03-14T21:00:01Z"]) {
      await seeded(url, now ? { FAKE_NOW: now } : undefined);
      const limit = now ? Date.parse(now) : Date.now();
      for (const table of generatedIds) {
        const found = await rows(db, `SELECT "createdAt" FROM "${table}"`);
        expect(found.length, table).toBeGreaterThan(0);
        for (const row of found) expect(row.createdAt.getTime(), table).toBeLessThanOrEqual(limit);
      }
    }
  });
});

test("the sample people, languages, ratings and the two trainees are as decided", async () => {
  await withDatabase(async (db, url) => {
    await seeded(url);

    await test.step("two mentors for Omar, one for Lina", async () => {
      expect(await rows(db, `SELECT "traineeId", "mentorId" FROM "MentorAssignment" ORDER BY 1, 2`)).toEqual([
        { traineeId: "lina", mentorId: "sara" },
        { traineeId: "omar", mentorId: "khalid" },
        { traineeId: "omar", mentorId: "sara" },
      ]);
      expect(await rows(db, `SELECT "id", "nameEn", "nameAr", "role" FROM "Person" ORDER BY "id"`)).toEqual([
        { id: "khalid", nameEn: "Khalid Nasser", nameAr: "خالد ناصر", role: "mentor" },
        { id: "lina", nameEn: "Lina Hassan", nameAr: "لينا حسن", role: "trainee" },
        { id: "noura", nameEn: "Noura Fahad", nameAr: "نورة فهد", role: "admin" },
        { id: "omar", nameEn: "Omar Salem", nameAr: "عمر سالم", role: "trainee" },
        { id: "sara", nameEn: "Sara Ali", nameAr: "سارة علي", role: "mentor" },
      ]);
    });

    await test.step("roles, skills and company paths are in both languages", async () => {
      for (const table of ["JobRole", "Skill", "Person"]) {
        expect(await rows(db, `SELECT * FROM "${table}" WHERE "nameEn" IS NULL OR "nameAr" IS NULL`)).toEqual([]);
      }
      const missing = await rows(
        db,
        `SELECT s."id" FROM "LearningPath" p
         JOIN "BigStep" b ON b."pathId" = p."id" JOIN "Step" s ON s."bigStepId" = b."id"
         WHERE p."kind" = 'company' AND (
           p."titleEn" IS NULL OR p."titleAr" IS NULL OR p."goalEn" IS NULL OR p."goalAr" IS NULL OR
           b."titleEn" IS NULL OR b."titleAr" IS NULL OR s."titleEn" IS NULL OR s."titleAr" IS NULL OR
           (s."descriptionEn" IS NULL) <> (s."descriptionAr" IS NULL))`,
      );
      expect(missing).toEqual([]);
    });

    await test.step("each track is typed in one language", async () => {
      const languages = { design: "En", terminal: "En", speaking: "Ar", "testing-habits": "Ar", "lina-photography": "Ar" };
      for (const [id, language] of Object.entries(languages)) {
        const texts = await rows(
          db,
          `SELECT p."titleEn", p."titleAr", p."goalEn", p."goalAr", b."titleEn" AS "bigEn", b."titleAr" AS "bigAr",
             s."titleEn" AS "stepEn", s."titleAr" AS "stepAr", s."descriptionEn", s."descriptionAr", s."notes"
           FROM "LearningPath" p JOIN "BigStep" b ON b."pathId" = p."id" JOIN "Step" s ON s."bigStepId" = b."id"
           WHERE p."id" = '${id}'`,
        );
        expect(texts.length, id).toBeGreaterThan(0);
        const other = language === "En" ? "Ar" : "En";
        for (const row of texts) {
          for (const column of ["title", "big", "step"]) {
            expect(row[column + language], `${id} ${column}`).toBeTruthy();
          }
          for (const column of ["title", "goal", "big", "step", "description"]) {
            expect(row[column + other], `${id} ${column}${other}`).toBeNull();
          }
          if (row.notes !== null) expect(/[؀-ۿ]/.test(row.notes), id).toBe(language === "Ar");
        }
      }
    });

    await test.step("the hint, the returned comment and the feedback", async () => {
      const arabic = /[؀-ۿ]/;
      const [hinted, ...otherHints] = await rows(db, `SELECT "id", "hint", "hintAuthorId" FROM "Step" WHERE "hint" IS NOT NULL`);
      expect(otherHints).toEqual([]);
      expect(hinted).toMatchObject({ id: "week-10", hintAuthorId: "khalid" });
      expect(hinted.hint).not.toMatch(arabic);
      const [returned, linaReturned, ...otherReviews] = await rows(db, `SELECT * FROM "StepReview" ORDER BY "createdAt"`);
      expect(otherReviews).toEqual([]);
      expect(returned).toMatchObject({ stepId: "week-11", reviewerId: "khalid", decision: "returned" });
      expect(returned.comment).not.toMatch(arabic);
      expect(linaReturned).toMatchObject({ stepId: "lina-meet", reviewerId: "sara", decision: "returned" });
      expect(linaReturned.comment).toMatch(arabic);
      expect(await rows(db, `SELECT "status" FROM "Step" WHERE "id" = 'lina-meet'`)).toEqual([{ status: "in_progress" }]);
      const [onGit, general, welcome, ...more] = await rows(db, `SELECT * FROM "Feedback" ORDER BY "createdAt"`);
      expect(more).toEqual([]);
      expect(onGit).toMatchObject({ traineeId: "omar", authorId: "khalid", stepId: "week-1" });
      expect(general).toMatchObject({ traineeId: "omar", authorId: "sara", stepId: null });
      expect(onGit.comment).toMatch(arabic);
      expect(general.comment).toMatch(arabic);
      // Newer than any comment to Omar, so a query that forgets the trainee would show it.
      expect(welcome).toMatchObject({ traineeId: "lina", authorId: "sara", stepId: null });
      expect(welcome.comment).not.toMatch(arabic);
      expect(welcome.createdAt.getTime()).toBeGreaterThan(general.createdAt.getTime());
    });

    await test.step("the latest rating counts, and an older lower one is kept", async () => {
      const latest = await rows(
        db,
        `SELECT DISTINCT ON ("skillId", "raterId") "skillId", "raterId", "level" FROM "SkillRating"
         WHERE "traineeId" = 'omar' ORDER BY "skillId", "raterId", "createdAt" DESC`,
      );
      const of = (skill: string, rater: string) => latest.find((r) => r.skillId === skill && r.raterId === rater)?.level;
      const levels = Object.fromEntries(
        ["git", "css", "javascript", "typescript", "accessibility", "communication"].map((s) => [s, [of(s, "khalid"), of(s, "omar")]]),
      );
      // [mentor, self], as the pages show today.
      expect(levels).toEqual({ git: [3, 3], css: [2, 2], javascript: [3, 2], typescript: [1, 2], accessibility: [1, 2], communication: [3, 2] });
      const css = await rows(
        db,
        `SELECT "level" FROM "SkillRating" WHERE "skillId" = 'css' AND "raterId" = 'khalid' ORDER BY "createdAt"`,
      );
      expect(css.map((r) => r.level)).toEqual([1, 2]);
    });

    await test.step("Lina's data is separate from Omar's", async () => {
      const owned = await rows(
        db,
        `SELECT p."traineeId", p."id" AS path, b."id" AS "bigStep", s."id" AS step FROM "LearningPath" p
         JOIN "BigStep" b ON b."pathId" = p."id" JOIN "Step" s ON s."bigStepId" = b."id"`,
      );
      for (const row of owned) {
        for (const id of [row.path, row.bigStep, row.step]) {
          expect(id.startsWith("lina-"), id).toBe(row.traineeId === "lina");
        }
      }
      expect(await rows(db, `SELECT "id", "kind", "state" FROM "LearningPath" WHERE "traineeId" = 'lina' ORDER BY "id"`)).toEqual([
        { id: "lina-company", kind: "company", state: "official" },
        { id: "lina-photography", kind: "self_learning", state: "private" },
      ]);
      // Only CSS is rated, at other levels than Omar's (self 2, mentor 2) and more recently.
      expect(
        await rows(db, `SELECT "skillId", "raterId", "level" FROM "SkillRating" WHERE "traineeId" = 'lina' ORDER BY "raterId"`),
      ).toEqual([
        { skillId: "css", raterId: "lina", level: 1 },
        { skillId: "css", raterId: "sara", level: 3 },
      ]);
      const newest = await rows(db, `SELECT "traineeId" FROM "SkillRating" ORDER BY "createdAt" DESC LIMIT 2`);
      expect(newest).toEqual([{ traineeId: "lina" }, { traineeId: "lina" }]);
      // Nobody rates or comments on the other trainee.
      expect(
        await rows(db, `SELECT * FROM "SkillRating" WHERE "raterId" IN ('omar', 'lina') AND "raterId" <> "traineeId"`),
      ).toEqual([]);
    });
  });
});

const refusal = "Not seeding: it deletes all data";
// Port 1: nothing listens there, so even a wrongly accepted address changes nothing.
const refusedUrls = {
  "a remote host": "postgresql://postgres@db.example.com:1/journey",
  "a remote IP address": "postgresql://postgres@10.0.0.5:1/journey",
  "0.0.0.0": "postgresql://postgres@0.0.0.0:1/journey",
  "a name that begins with localhost": "postgresql://postgres@localhost.evil.example:1/journey",
  "a name that begins with 127.0.0.1": "postgresql://postgres@127.0.0.1.evil.example:1/journey",
  "localhost as the user": "postgresql://localhost@evil.example:1/journey",
  "localhost as the password": "postgresql://postgres:@localhost@evil.example:1/journey",
  "?host= naming another computer": "postgresql://postgres@localhost:1/journey?host=evil.example",
  "?host= twice, local last": "postgresql://postgres@localhost:1/journey?host=evil.example&host=localhost",
  "?host= twice, local first": "postgresql://postgres@localhost:1/journey?host=localhost&host=evil.example",
  "an encoded ?host= name": "postgresql://postgres@localhost:1/journey?h%6Fst=evil.example",
  "an encoded ?host= value": "postgresql://postgres@localhost:1/journey?host=%65vil.example",
  "an empty ?host=": "postgresql://postgres@localhost:1/journey?host=",
  "a remote host with a local ?host=": "postgresql://postgres@evil.example:1/journey?host=localhost",
  "several hosts": "postgresql://postgres@localhost:1,evil.example:1/journey",
  "several hosts without ports": "postgresql://postgres@localhost,evil.example/journey",
  "several ?host= names": "postgresql://postgres@localhost:1/journey?host=localhost,evil.example",
  "an encoded remote host": "postgresql://postgres@%65vil.example:1/journey",
  "an encoded dot after localhost": "postgresql://postgres@localhost%2Eevil.example:1/journey",
  "no host": "postgresql:///journey",
  "another protocol": "mysql://postgres@localhost:1/journey",
  "a socket address": "socket:/var/run/postgresql?db=journey",
  "a key=value string": "host=evil.example dbname=journey",
};

for (const [name, url] of Object.entries(refusedUrls)) {
  test(`seeding is refused before connecting: ${name}`, async () => {
    const result = await seed(url);
    expect(result.code, result.output).toBe(1);
    expect(result.output).toContain(refusal);
    expect(result.output).not.toContain("CONNECT ");
  });
}

test("seeding is refused when there is no address", async () => {
  // An empty folder, so that no .env is read.
  const cwd = await mkdtemp(path.join(tmpdir(), "journey-seed-"));
  try {
    for (const url of [undefined, ""]) {
      const result = await seed(url, { cwd });
      expect(result.code, result.output).toBe(1);
      expect(result.output).toContain(refusal);
      expect(result.output).not.toContain("CONNECT ");
    }
  } finally {
    await rm(cwd, { recursive: true });
  }
});

// The driver does not use `hostaddr`, so what matters is that the connection stays local.
const localUrls = {
  localhost: "postgresql://postgres@localhost:1/journey",
  "127.0.0.1": "postgresql://postgres@127.0.0.1:1/journey",
  "[::1]": "postgresql://postgres@[::1]:1/journey",
  "a local ?host=": "postgresql://postgres@localhost:1/journey?host=127.0.0.1",
  "?hostaddr= naming another computer": "postgresql://postgres@127.0.0.1:1/journey?hostaddr=10.0.0.5",
};

for (const [name, url] of Object.entries(localUrls)) {
  test(`seeding connects only to this computer: ${name}`, async () => {
    const result = await seed(url);
    expect(result.output).not.toContain(refusal);
    const hosts = [...result.output.matchAll(/^CONNECT (.*)$/gm)].map((match) => match[1]);
    expect(hosts.length, result.output).toBeGreaterThan(0);
    for (const host of hosts) expect(["localhost", "127.0.0.1", "::1"]).toContain(host);
  });
}
