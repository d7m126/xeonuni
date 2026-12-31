import { expect } from "@playwright/test";
import { Client } from "pg";
import { CHECK, createDatabase, FOREIGN_KEY, insert, prisma, refused, run, test, UNIQUE } from "./helpers/database";

// No browser needed, so run once instead of once per screen size.
test.skip(({ isMobile }) => isMobile, "database rules do not depend on the screen size");

const models = [
  "BigStep", "Feedback", "JobRole", "LearningPath", "MentorAssignment", "Person",
  "RoleSkill", "Skill", "SkillRating", "Step", "StepReview", "StepSubmission",
];
const drift = ["migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--exit-code"];
const arabic = "مراجعة إمكانية الوصول: ١٢٣، (HTML) «ممتاز»؟";

test("the migration applies to an empty database and matches schema.prisma", async () => {
  const database = await createDatabase();
  const client = new Client({ connectionString: database.url });
  const tables = async () =>
    (await client.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)).rows
      .map((row) => row.tablename)
      .sort();
  try {
    await client.connect();
    expect(await tables()).toEqual([]);

    const first = await prisma(["migrate", "deploy"], database.url);
    expect(first.code, first.output).toBe(0);
    expect(await tables()).toEqual([...models, "_prisma_migrations"].sort());

    const again = await prisma(["migrate", "deploy"], database.url);
    expect(again.code, again.output).toBe(0);
    expect(again.output).toContain("No pending migrations");

    const same = await prisma(drift, database.url);
    expect(same.code, same.output).toBe(0);

    // Proves that the comparison above can fail.
    await client.query(`ALTER TABLE "Person" ADD COLUMN "extra" TEXT`);
    const different = await prisma(drift, database.url);
    expect(different.code, different.output).toBe(2);
  } finally {
    await client.end();
    await database.drop();
  }
});

type Db = Client;
const person = (db: Db, role = "trainee", row = {}) => insert(db, "Person", { nameEn: "Test Person", role, ...row });
const skill = (db: Db) => insert(db, "Skill", { nameEn: "Test skill" });
const path = (db: Db, traineeId: string, kind = "self_learning", state = kind === "self_learning" ? "private" : "official") =>
  insert(db, "LearningPath", { traineeId, kind, state, titleEn: "Test path" });
async function bigStep(db: Db) {
  const trainee = await person(db);
  const track = await path(db, trainee.id);
  return insert(db, "BigStep", { pathId: track.id, position: 1, titleEn: "Test big step" });
}
async function step(db: Db, row = {}) {
  const parent = await bigStep(db);
  return insert(db, "Step", { bigStepId: parent.id, position: 1, titleEn: "Test step", ...row });
}

const named: { table: string; column: string; row: (db: Db) => Promise<Record<string, unknown>> }[] = [
  { table: "Person", column: "name", row: async () => ({ role: "mentor" }) },
  { table: "JobRole", column: "name", row: async () => ({}) },
  { table: "Skill", column: "name", row: async () => ({}) },
  {
    table: "LearningPath",
    column: "title",
    row: async (db) => ({ traineeId: (await person(db)).id, kind: "self_learning", state: "private" }),
  },
  {
    table: "BigStep",
    column: "title",
    row: async (db) => ({ pathId: (await path(db, (await person(db)).id)).id, position: 2 }),
  },
  { table: "Step", column: "title", row: async (db) => ({ bigStepId: (await bigStep(db)).id, position: 2 }) },
];

for (const { table, column, row } of named) {
  const en = `${column}En`;
  const ar = `${column}Ar`;
  const constraint = `${table}_${column}_check`;

  test(`${table}: English, Arabic or both ${column}s are accepted and Arabic round trips`, async ({ db }) => {
    const base = await row(db);
    expect(await insert(db, table, { ...base, [en]: "English only" })).toMatchObject({ [en]: "English only", [ar]: null });
    const arabicOnly = await insert(db, table, { ...base, [ar]: arabic });
    expect(arabicOnly[en]).toBeNull();
    const read = await db.query(`SELECT "${ar}" AS text FROM "${table}" WHERE "id" = $1`, [arabicOnly.id]);
    expect(read.rows[0].text).toBe(arabic);
    await insert(db, table, { ...base, [en]: "Both", [ar]: arabic });
    // One character is not blank.
    await insert(db, table, { ...base, [ar]: "و" });
  });

  test(`${table}: a missing or blank ${column} is refused`, async ({ db }) => {
    const base = await row(db);
    const bad = [
      {},
      { [en]: "" },
      { [ar]: "" },
      { [en]: "   " },
      { [ar]: " \t\n " },
      { [en]: "Good", [ar]: " " },
      { [en]: "", [ar]: arabic },
    ];
    for (const values of bad) {
      await refused(db, () => insert(db, table, { ...base, ...values }), CHECK, constraint);
    }
    const good = await insert(db, table, { ...base, [en]: "Good" });
    await refused(db, () => db.query(`UPDATE "${table}" SET "${en}" = NULL WHERE "id" = $1`, [good.id]), CHECK, constraint);
  });
}

test("required and rating levels run from 1 to 3", async ({ db }) => {
  const trainee = await person(db);
  const role = await insert(db, "JobRole", { nameEn: "Test role" });
  const rating = { traineeId: trainee.id, raterId: trainee.id };
  for (const level of [-1, 0, 4]) {
    const skillId = (await skill(db)).id;
    await refused(db, () => insert(db, "RoleSkill", { jobRoleId: role.id, skillId, requiredLevel: level }), CHECK, "RoleSkill_requiredLevel_check");
    await refused(db, () => insert(db, "SkillRating", { ...rating, skillId, level }), CHECK, "SkillRating_level_check");
  }
  for (const level of [1, 2, 3]) {
    const skillId = (await skill(db)).id;
    await insert(db, "RoleSkill", { jobRoleId: role.id, skillId, requiredLevel: level });
    await insert(db, "SkillRating", { ...rating, skillId, level });
  }
});

test("past ratings are kept, and a role lists a skill once", async ({ db }) => {
  const trainee = await person(db);
  const mentor = await person(db, "mentor");
  const skillId = (await skill(db)).id;
  for (const level of [1, 2, 2]) {
    await insert(db, "SkillRating", { traineeId: trainee.id, raterId: mentor.id, skillId, level });
  }
  const kept = await db.query(`SELECT * FROM "SkillRating" WHERE "traineeId" = $1`, [trainee.id]);
  expect(kept.rows).toHaveLength(3);
  expect(kept.rows.every((rating) => rating.createdAt instanceof Date)).toBe(true);

  const role = await insert(db, "JobRole", { nameAr: "دور تجريبي" });
  const required = { jobRoleId: role.id, skillId, requiredLevel: 2 };
  await insert(db, "RoleSkill", required);
  await refused(db, () => insert(db, "RoleSkill", required), UNIQUE, "RoleSkill_pkey");
});

const allowed: Record<string, string[]> = {
  company: ["official"],
  shared_plan: ["waiting_approval", "official"],
  self_learning: ["private", "shared", "waiting_approval", "official"],
};
for (const [kind, states] of Object.entries(allowed)) {
  test(`a ${kind} path can only be ${states.join(", ")}`, async ({ db }) => {
    for (const state of ["private", "shared", "waiting_approval", "official"]) {
      const trainee = await person(db);
      const add = () => path(db, trainee.id, kind, state);
      if (states.includes(state)) await add();
      else await refused(db, add, CHECK, "LearningPath_state_check");
    }
  });
}

for (const first of ["company", "shared_plan"]) {
  test(`with a ${first} path there is no second main path, but several tracks`, async ({ db }) => {
    const trainee = await person(db);
    await path(db, trainee.id, first);
    for (const second of ["company", "shared_plan"]) {
      await refused(db, () => path(db, trainee.id, second), UNIQUE, "LearningPath_one_main_key");
    }
    const track = await path(db, trainee.id);
    await path(db, trainee.id);
    await path(db, trainee.id, "self_learning", "official");
    await refused(
      db,
      () => db.query(`UPDATE "LearningPath" SET "kind" = 'shared_plan', "state" = 'official' WHERE "id" = $1`, [track.id]),
      UNIQUE,
      "LearningPath_one_main_key",
    );
    // Another trainee has their own main path.
    await path(db, (await person(db)).id, first);
  });
}

test("a returned review needs a comment that is not blank", async ({ db }) => {
  const { id: stepId } = await step(db);
  const reviewerId = (await person(db, "mentor")).id;
  const review = (decision: string, comment: string | null) =>
    insert(db, "StepReview", { stepId, reviewerId, decision, comment });
  for (const comment of [null, "", "  \n\t"]) {
    await refused(db, () => review("returned", comment), CHECK, "StepReview_returned_comment_check");
  }
  await review("approved", null);
  expect((await review("returned", arabic)).comment).toBe(arabic);
});

test("a new step needs approval, and a submission holds something and gets one decision", async ({ db }) => {
  const added = await step(db);
  expect(added).toMatchObject({ needsApproval: true, completedAt: null });
  const stepId = added.id;
  const submit = (note: string | null, link: string | null) => insert(db, "StepSubmission", { stepId, note, link });
  for (const [note, link] of [[null, null], ["", null], ["  \n\t", null], [null, " "], ["Work", ""]] as const) {
    await refused(db, () => submit(note, link), CHECK, "StepSubmission_content_check");
  }
  await submit(null, "https://example.com");
  const sent = await submit(arabic, null);
  const reviewerId = (await person(db, "mentor")).id;
  const review = (submissionId: string | null) =>
    insert(db, "StepReview", { stepId, submissionId, reviewerId, decision: "approved" });
  await review(sent.id);
  await refused(db, () => review(sent.id), UNIQUE, "StepReview_submissionId_key");
  // Reviews from before submissions have none, and there can be several.
  await review(null);
  await review(null);
});

test("a hint and its author go together", async ({ db }) => {
  const parent = await bigStep(db);
  const author = await person(db, "mentor");
  const add = (row: Record<string, unknown>) =>
    insert(db, "Step", { bigStepId: parent.id, position: 1, titleAr: "خطوة", ...row });
  await refused(db, () => add({ hint: "A hint" }), CHECK, "Step_hint_author_check");
  await refused(db, () => add({ hintAuthorId: author.id }), CHECK, "Step_hint_author_check");
  expect(await add({})).toMatchObject({ status: "todo", hint: null, hintAuthorId: null });
  const hinted = await add({ hint: arabic, hintAuthorId: author.id });
  expect(hinted.hint).toBe(arabic);
  await refused(db, () => db.query(`UPDATE "Step" SET "hint" = NULL WHERE "id" = $1`, [hinted.id]), CHECK, "Step_hint_author_check");
  // Deleting the author must not leave the hint behind without one.
  await refused(db, () => db.query(`DELETE FROM "Person" WHERE "id" = $1`, [author.id]), FOREIGN_KEY, "Step_hintAuthorId_fkey");
});

test("a trainee can have two mentors, each once, and nobody mentors themselves", async ({ db }) => {
  const trainee = await person(db);
  const [one, two] = [await person(db, "mentor"), await person(db, "mentor")];
  const assign = (mentorId: string, traineeId: string) => insert(db, "MentorAssignment", { mentorId, traineeId });
  await assign(one.id, trainee.id);
  await assign(two.id, trainee.id);
  await assign(one.id, (await person(db)).id);
  await refused(db, () => assign(one.id, trainee.id), UNIQUE, "MentorAssignment_pkey");
  await refused(db, () => assign(one.id, one.id), CHECK, "MentorAssignment_not_self_check");
  await refused(db, () => assign("nobody", trainee.id), FOREIGN_KEY, "MentorAssignment_mentorId_fkey");
});

test("a due date stays the same calendar day", async ({ db }) => {
  const { id } = await step(db, { dueDate: "2027-01-01" });
  const read = await db.query(`SELECT "dueDate"::text AS due FROM "Step" WHERE "id" = $1`, [id]);
  expect(read.rows[0].due).toBe("2027-01-01");
});

// db.ts is loaded in its own process, so DATABASE_URL can differ.
const node = (code: string, databaseUrl: string | undefined) =>
  run(process.execPath, ["--import", "tsx", "-e", code], databaseUrl);

for (const [name, url] of [["missing", undefined], ["empty", ""]] as const) {
  test(`getDb says what to do when DATABASE_URL is ${name}`, async () => {
    const result = await node(`require("./src/lib/db.ts").getDb()`, url);
    expect(result.code, result.output).not.toBe(0);
    expect(result.output).toContain("DATABASE_URL is not set. Copy .env.example to .env (see README.md).");
  });
}

test("getDb makes one client, which reads Arabic from the database", async ({ databaseUrl }) => {
  const result = await node(
    `const { getDb } = require("./src/lib/db.ts");
     (async () => {
       const db = getDb();
       await db.$transaction(async (tx) => {
         const made = await tx.skill.create({ data: { nameAr: ${JSON.stringify(arabic)} } });
         const read = await tx.skill.findUniqueOrThrow({ where: { id: made.id } });
         console.log(JSON.stringify({ same: db === getDb(), nameEn: read.nameEn, nameAr: read.nameAr }));
         throw new Error("roll back");
       }).catch((error) => { if (error.message !== "roll back") throw error; });
       await db.$disconnect();
     })();`,
    databaseUrl,
  );
  expect(result.code, result.output).toBe(0);
  expect(JSON.parse(result.output.trim())).toEqual({ same: true, nameEn: null, nameAr: arabic });
});
