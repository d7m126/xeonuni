import { expect, test as base } from "@playwright/test";
import { Client } from "pg";
import * as sample from "../prisma/sample-data";
import { getBigStep, getTrack } from "../src/lib/dashboard/get-trainee-dashboard";
import {
  getBigStepDates,
  getBigStepStatus,
  getCurrentStep,
  getProgress,
  getSkillGaps,
  getStepToDo,
  isOverdue,
} from "../src/lib/dashboard/progress";
import type { PathState, SkillLevel, StepStatus, TraineeDashboard } from "../src/lib/dashboard/types";
import { createSampleDatabase, insert } from "./helpers/database";
import { omar, omarsDashboard } from "./helpers/people";

// Noon in Riyadh. The frozen database is seeded as of this moment, so its dates are known.
const noon = "2027-03-15T09:00:00Z";
type Frozen = { url: string; db: Client; reseed: () => Promise<void> };

/** `frozen`: a database of the worker's own, which the data functions read during the test. */
const test = base.extend<{ frozen: Frozen }, { frozenDatabase: Frozen }>({
  frozenDatabase: [
    async ({}, provide) => {
      const database = await createSampleDatabase({ FAKE_NOW: noon });
      const db = new Client({ connectionString: database.url });
      try {
        await db.connect();
        await provide({ url: database.url, db, reseed: database.seed });
      } finally {
        await db.end();
        await database.drop();
      }
    },
    { scope: "worker" },
  ],
  frozen: async ({ frozenDatabase }, provide) => {
    // getDb keeps its client on globalThis, so swap both, and put them back.
    const holder = globalThis as unknown as { db?: { $disconnect(): Promise<void> } };
    const before = { url: process.env.DATABASE_URL, db: holder.db };
    process.env.DATABASE_URL = frozenDatabase.url;
    holder.db = undefined;
    try {
      await provide(frozenDatabase);
    } finally {
      await (holder.db as { $disconnect(): Promise<void> } | undefined)?.$disconnect();
      process.env.DATABASE_URL = before.url;
      holder.db = before.db;
    }
  },
});

const khalid = { en: "Khalid Nasser", ar: "خالد ناصر" };
const pickText = (text: { en?: string; ar?: string }, locale: "en" | "ar") =>
  (text[locale] ?? text[locale === "en" ? "ar" : "en"])!;

// No browser needed, so run once instead of once per screen size.
test.skip(({ isMobile }) => isMobile, "data rules do not depend on the screen size");

const statuses: StepStatus[] = ["todo", "in_progress", "waiting_review", "done"];
const states: PathState[] = ["private", "shared", "waiting_approval", "official"];

test.describe("overdue", () => {
  const today = "2027-01-01";
  const days = { yesterday: "2026-12-31", today, tomorrow: "2027-01-02" };

  for (const state of states) {
    for (const status of statuses) {
      for (const [day, dueDate] of Object.entries(days)) {
        const expected =
          state === "official" && day === "yesterday" && (status === "todo" || status === "in_progress");
        test(`${state} ${status} step due ${day} is ${expected ? "" : "not "}overdue`, () => {
          expect(isOverdue({ status, dueDate }, today, state)).toBe(expected);
        });
      }
      test(`${state} ${status} step without a date is not overdue`, () => {
        expect(isOverdue({ status }, today, state)).toBe(false);
      });
    }
  }
});

test("current step is the first one still to work on", () => {
  const steps = (...list: StepStatus[]) => list.map((status, id) => ({ id, status }));
  expect(getCurrentStep(steps("done", "waiting_review", "in_progress", "todo"))?.id).toBe(2);
  expect(getCurrentStep(steps("done", "todo", "in_progress"))?.id).toBe(1);
  expect(getCurrentStep(steps("done", "waiting_review", "done"))).toBeUndefined();
  expect(getCurrentStep([])).toBeUndefined();
});

test("skill gaps keep only skills below the required level, largest first", () => {
  const skill = (id: string, requiredLevel: SkillLevel, mentorRating: SkillLevel) =>
    Object.freeze({ id, requiredLevel, mentorRating });
  const skills = [skill("small", 3, 2), skill("equal", 3, 3), skill("large", 3, 1), skill("above", 1, 3), skill("middle", 2, 1)];
  const before = [...skills];

  expect(getSkillGaps(skills).map((s) => s.id)).toEqual(["large", "small", "middle"]);
  expect(skills).toEqual(before);
  expect(getSkillGaps([])).toEqual([]);
});

test("path progress and next step", () => {
  const path = (...list: StepStatus[]) => list.map((status, id) => ({ id, status }));
  const cases = [
    { steps: path("done", "todo", "done", "todo"), done: 2, next: 1 },
    { steps: path("todo", "todo"), done: 0, next: 0 },
    { steps: path("done", "done"), done: 2, next: undefined },
    { steps: path("done", "waiting_review"), done: 1, next: undefined },
    { steps: path(), done: 0, next: undefined },
  ];
  for (const { steps, done, next } of cases) {
    expect(getProgress(steps)).toEqual({ done, total: steps.length });
    expect(getCurrentStep(steps)?.id).toBe(next);
  }
});

const list = (...all: StepStatus[]) => all.map((status) => ({ status }));

for (const [name, steps, expected] of [
  ["all done", list("done", "done"), "done"],
  ["all to do", list("todo", "todo"), "todo"],
  ["one waiting for review, the rest done", list("done", "waiting_review"), "waiting_review"],
  ["all waiting for review", list("waiting_review"), "waiting_review"],
  ["one in progress", list("in_progress"), "in_progress"],
  ["done and to do", list("done", "todo"), "in_progress"],
  ["waiting and to do", list("waiting_review", "todo"), "in_progress"],
  ["waiting and in progress", list("waiting_review", "in_progress", "done"), "in_progress"],
] as const) {
  test(`a big step with ${name} is ${expected}`, () => {
    expect(getBigStepStatus(steps)).toBe(expected);
  });
}

test("an empty big step is to do, not done", () => {
  expect(getBigStepStatus([])).toBe("todo");
});

const item = (status: StepStatus, extra: { isCurrent?: boolean; isOverdue?: boolean; returned?: object } = {}) => ({
  status,
  isCurrent: false,
  isOverdue: false,
  ...extra,
});

// [name, a big step's steps, the index of the one to do, or none]
for (const [name, steps, expected] of [
  ["holds the path's current step", [item("in_progress"), item("todo", { isCurrent: true })], 1],
  ["has a step in progress", [item("done"), item("in_progress")], 1],
  ["has a to-do step before the one in progress", [item("todo"), item("in_progress")], 0],
  ["has a returned step", [item("done"), item("todo", { returned: {} })], 1],
  ["has an overdue step", [item("done"), item("todo", { isOverdue: true })], 1],
  ["has one step done and the rest to do", [item("done"), item("todo"), item("todo")], 1],
  ["has one step waiting for review and the rest to do", [item("waiting_review"), item("todo")], 1],
  ["is an untouched future one", [item("todo"), item("todo")], undefined],
  ["is finished", [item("done"), item("done")], undefined],
  ["only waits for review", [item("done"), item("waiting_review", { returned: {} })], undefined],
  ["is empty", [], undefined],
] as const) {
  test(`the step to do when a big step ${name}`, () => {
    expect(getStepToDo(steps)).toBe(expected === undefined ? undefined : steps[expected]);
  });
}

test("big steps start where the one before ends; a missing date stays missing", () => {
  const big = (...dates: (string | undefined)[]) => ({ steps: dates.map((dueDate) => ({ dueDate })) });
  const bigSteps = [big("2027-01-02", "2027-01-05"), big("2027-01-09", undefined), big("2027-01-20"), big()];
  expect(getBigStepDates(bigSteps, "2027-01-01")).toEqual([
    { startDate: "2027-01-01", endDate: "2027-01-05" },
    { startDate: "2027-01-05", endDate: undefined },
    { startDate: undefined, endDate: "2027-01-20" },
    { startDate: "2027-01-20", endDate: undefined },
  ]);
  expect(getBigStepDates(bigSteps)[0].startDate).toBeUndefined();
  expect(getBigStepDates([], "2027-01-01")).toEqual([]);
});

/** Runs the callback while "now" is the given instant. */
async function at<T>(instant: string, run: () => Promise<T>) {
  const RealDate = Date;
  globalThis.Date = class extends RealDate {
    constructor(...args: unknown[]) {
      super(...((args.length ? args : [instant]) as [string]));
    }
  } as DateConstructor;
  try {
    return await run();
  } finally {
    globalThis.Date = RealDate;
  }
}

function pathTexts(p: NonNullable<TraineeDashboard["path"]>) {
  return [
    p.title,
    p.goal,
    ...p.bigSteps.map((b) => b.title),
    ...p.steps.flatMap((s) => [s.title, s.description, s.notes]),
  ].filter((text) => text !== undefined);
}

for (const locale of ["en", "ar"] as const) {
  test.describe(`dashboard data ${locale}`, () => {
    test.beforeEach(({ frozen }) => void frozen);
    const load = () => at(noon, () => omarsDashboard(locale));

    test("path has 26 steps in due date order with the expected states", async () => {
      const { today, path } = await load();
      const { steps } = path;
      expect(today).toBe("2027-03-15");
      expect(steps).toHaveLength(26);
      expect(steps.map((s) => s.dueDate)).toEqual(steps.map((s) => s.dueDate).sort());
      expect(new Set(steps.map((s) => s.status))).toEqual(new Set(statuses));
      expect(steps.filter((s) => s.isCurrent)).toHaveLength(1);
      expect(steps.findIndex((s) => s.isCurrent)).toBe(9);
      expect(steps.flatMap((s, i) => (s.isOverdue ? [i + 1] : []))).toEqual([10]);
      expect(steps.some((s) => s.returned?.comment.trim())).toBe(true);
    });

    test("has 3 skill gaps, the newest feedback and a track in each state", async () => {
      const data = await load();
      expect(data.skillGaps.map((s) => s.id)).toEqual(["accessibility", "css", "typescript"]);

      // The newest comment is the one on the returned step, from yesterday.
      const returned = data.path.steps.find((s) => s.returned)!;
      expect(data.latestFeedback).toEqual({
        ...returned.returned,
        mentorName: khalid[locale],
      });
      expect(data.latestFeedback?.date).toBe("2027-03-14");

      expect([data.path.kind, data.path.state]).toEqual(["company", "official"]);
      expect(data.tracks).toHaveLength(4);
      expect(data.tracks.map((t) => t.kind)).toEqual(Array(4).fill("self_learning"));
      expect(data.tracks.map((t) => t.state).sort()).toEqual([...states].sort());
      const paths = [data.path, ...data.tracks];
      expect(new Set(paths.map((p) => p.id)).size).toBe(5);
      for (const path of paths) {
        expect(path.progress).toEqual(getProgress(path.steps));
        const current = getCurrentStep(path.steps);
        expect(path.steps.filter((s) => s.isCurrent).map((s) => s.id)).toEqual(current ? [current.id] : []);
        expect(new Set(path.steps.map((s) => s.id)).size).toBe(path.steps.length);
      }
    });

    test("levels are within 1 to 3, only the current step has a hint and two paths have a start date", async () => {
      const data = await load();
      expect(data.skillGaps.length).toBeGreaterThan(0);
      for (const skill of data.skillGaps) {
        for (const level of [skill.requiredLevel, skill.mentorRating, skill.selfRating]) {
          expect([1, 2, 3], skill.id).toContain(level);
        }
      }
      expect(data.path.steps.filter((s) => s.hint).map((s) => [s.id, s.isCurrent])).toEqual([["week-10", true]]);
      expect(data.path.steps.find((s) => s.hint)!.hint!.authorName).toBe(khalid[locale]);
      expect([data.path, ...data.tracks].map((p) => [p.id, p.startDate])).toEqual([
        ["company", "2027-01-01"],
        ["design", "2027-03-01"],
        ["speaking", undefined],
        ["terminal", undefined],
        ["testing-habits", undefined],
      ]);
      expect(data).not.toHaveProperty("nextCheckIn");
    });

    test("only an official path has overdue steps, even when every date is past", async ({ frozen }) => {
      try {
        await frozen.db.query(
          `UPDATE "Step" SET "dueDate" = '2027-03-10' WHERE "bigStepId" IN
             (SELECT b."id" FROM "BigStep" b JOIN "LearningPath" p ON p."id" = b."pathId" WHERE p."kind" = 'self_learning')`,
        );
        const { tracks } = await load();
        for (const track of tracks) {
          expect(track.steps.map((s) => s.dueDate)).toEqual(track.steps.map(() => "2027-03-10"));
          expect(
            track.steps.filter((s) => s.isOverdue).map((s) => s.id),
            track.state,
          ).toEqual(
            track.state === "official"
              ? track.steps.filter((s) => s.status === "todo" || s.status === "in_progress").map((s) => s.id)
              : [],
          );
        }
        expect(tracks.find((t) => t.state === "official")!.steps.some((s) => s.isOverdue)).toBe(true);
      } finally {
        await frozen.reseed();
      }
    });

    test("latest feedback takes a newer returned step from an official track, never an unofficial one", async ({ frozen }) => {
      const before = await load();
      const comment = "Invented newer comment";
      for (const track of before.tracks) {
        const step = track.steps[0];
        try {
          await frozen.db.query(`UPDATE "Step" SET "status" = 'in_progress' WHERE "id" = $1`, [step.id]);
          // Now, so newer than every other comment.
          await insert(frozen.db, "StepReview", { stepId: step.id, reviewerId: "khalid", decision: "returned", comment, createdAt: noon });
          const { latestFeedback } = await load();
          expect(latestFeedback, track.state).toEqual(
            track.state === "official" ? { comment, date: "2027-03-15", mentorName: khalid[locale] } : before.latestFeedback,
          );
        } finally {
          await frozen.reseed();
        }
      }
      expect((await load()).latestFeedback).toEqual(before.latestFeedback);
    });

    test("company text is in the page's language, and typed text stays as typed", async () => {
      const data = await load();
      const arabic = /\p{Script=Arabic}/u;
      const inPageLanguage = [data.traineeName, ...pathTexts(data.path), ...data.skillGaps.map((s) => s.name), ...data.path.steps.flatMap((s) => [s.skill, s.hint?.authorName].filter((t) => t !== undefined)), data.latestFeedback!.mentorName];
      for (const text of inPageLanguage) {
        expect(text.trim()).not.toBe("");
        if (locale === "ar") expect(text).toMatch(arabic);
        else expect(text).not.toMatch(arabic);
      }
      const typed = { design: "en", terminal: "en", speaking: "ar", "testing-habits": "ar" } as const;
      expect(data.tracks.map((t) => t.id).sort()).toEqual(Object.keys(typed).sort());
      for (const track of data.tracks) {
        const language = typed[track.id as keyof typeof typed];
        for (const text of pathTexts(track)) {
          expect(text.trim()).not.toBe("");
          if (language === "ar") expect(text, track.id).toMatch(arabic);
          else expect(text, track.id).not.toMatch(arabic);
        }
      }
      const hint = data.path.steps.find((s) => s.hint)!.hint!.text;
      const returned = data.path.steps.find((s) => s.returned)!.returned!.comment;
      for (const text of [hint, returned, data.latestFeedback!.comment]) {
        expect(text.trim()).not.toBe("");
        expect(text).not.toMatch(arabic);
      }
      expect(hint).toBe(sample.paths[0].bigSteps[2].steps[1].hint!.text);
      expect(returned).toBe(sample.paths[0].bigSteps[2].steps[2].returned!.comment);
    });

    test("today is the company's day, and a step is late from the company's midnight", async () => {
      // The current step is due on the 12th. The 9th step is waiting for review, so never late.
      for (const [instant, today, late] of [
        ["2027-03-12T20:59:59Z", "2027-03-12", []],
        ["2027-03-12T21:00:00Z", "2027-03-13", [10]],
      ] as const) {
        const data = await at(instant, () => omarsDashboard(locale));
        expect(data.today).toBe(today);
        expect(data.path.steps.flatMap((s, i) => (s.isOverdue ? [i + 1] : []))).toEqual(late);
      }
    });

    // Riyadh is UTC+3 all year.
    for (const [instant, today] of [
      ["2026-12-31T20:59:59Z", "2026-12-31"],
      ["2026-12-31T21:00:00Z", "2027-01-01"],
    ]) {
      test(`today at ${instant} is ${today} in Riyadh`, async () => {
        const data = await at(instant, () => omarsDashboard(locale));
        expect(data.today).toBe(today);
        // The dates are stored: on New Year 2027 none of them has passed yet.
        expect(data.path.steps.filter((s) => s.isOverdue)).toEqual([]);
      });
    }
  });
}

for (const locale of ["en", "ar"] as const) {
  test.describe(`one track ${locale}`, () => {
    test("getTrack returns the matching track in the asked language", async () => {
      const { tracks } = await omarsDashboard(locale);
      expect(tracks.map((track) => track.id)).toEqual(["design", "speaking", "terminal", "testing-habits"]);
      for (const track of tracks) {
        const found = await getTrack(locale, omar, track.id);
        expect(found).toEqual(track);
        expect(found!.title).toBe(pickText(sample.paths.find(({ id }) => id === track.id)!.title, locale));
      }
    });

    for (const id of ["", "nope", "company", "Design", "design ", "__proto__", "constructor", "toString", "lina-photography", "lina-company"]) {
      test(`getTrack finds nothing for ${JSON.stringify(id)}`, async () => {
        expect(await getTrack(locale, omar, id)).toBeUndefined();
      });
    }
  });
}

for (const locale of ["en", "ar"] as const) {
  test.describe(`big steps ${locale}`, () => {
    test.beforeEach(({ frozen }) => void frozen);
    const load = () => at(noon, () => omarsDashboard(locale));
    const big = (id: string, trackId?: string) => at(noon, () => getBigStep(locale, omar, id, trackId));

    test("every path has its big steps, dates and one current big step or none", async () => {
      const { path, tracks } = await load();
      const all = [path, ...tracks];
      expect(
        all.map((p) => [p.id, ...p.bigSteps.map((b) => [b.id, b.status, b.startDate, b.endDate, b.isCurrent])]),
      ).toEqual([
        [
          "company",
          ["month-1", "done", "2027-01-01", "2027-01-29", false],
          ["month-2", "done", "2027-01-29", "2027-02-26", false],
          ["month-3", "in_progress", "2027-02-26", "2027-04-02", true],
          ["month-4", "todo", "2027-04-02", "2027-04-30", false],
          ["month-5", "todo", "2027-04-30", "2027-05-28", false],
          ["month-6", "todo", "2027-05-28", "2027-07-02", false],
        ],
        [
          "design",
          ["basics", "waiting_review", "2027-03-01", undefined, false],
          ["practice-design", "todo", undefined, undefined, true],
        ],
        [
          "speaking",
          ["prepare", "in_progress", undefined, "2027-03-25", true],
          ["present-talk", "todo", "2027-03-25", "2027-04-14", false],
        ],
        [
          "terminal",
          ["files-search", "done", undefined, undefined, false],
          ["project-scripts", "done", undefined, undefined, false],
        ],
        [
          "testing-habits",
          ["plan", "todo", undefined, "2027-03-27", true],
          ["use", "todo", "2027-03-27", "2027-04-04", false],
        ],
      ]);
      for (const p of all) {
        expect(p.steps).toEqual(p.bigSteps.flatMap((b) => b.steps));
        for (const b of p.bigSteps) {
          expect(b.progress).toEqual(getProgress(b.steps));
          expect(b.isCurrent).toBe(b.steps.some((s) => s.isCurrent));
        }
      }
      expect(path.bigSteps.map((b) => b.progress)).toEqual([
        { done: 4, total: 4 },
        { done: 4, total: 4 },
        { done: 0, total: 5 },
        { done: 0, total: 4 },
        { done: 0, total: 4 },
        { done: 0, total: 5 },
      ]);
      expect(path.goal?.trim()).toBeTruthy();
    });

    test("every big step opens with its own feedback and skills", async () => {
      const { path, tracks } = await load();
      const found = [];
      for (const [p, trackId] of [[path, undefined], ...tracks.map((t) => [t, t.id] as const)] as const) {
        for (const bigStep of p.bigSteps) {
          const data = (await big(bigStep.id, trackId))!;
          expect(data.bigStep).toEqual(bigStep);
          expect(data.path).toEqual(p);
          found.push([bigStep.id, data.latestFeedback?.date, data.skillGaps.map((s) => s.id)]);
          if (data.latestFeedback) expect(data.latestFeedback.mentorName).toBe(khalid[locale]);
        }
      }
      expect(found).toEqual([
        // The written comment on week 1; the general one belongs to no big step.
        ["month-1", "2027-01-10", ["accessibility", "css"]],
        ["month-2", undefined, []],
        ["month-3", "2027-03-14", ["typescript"]],
        ["month-4", undefined, []],
        ["month-5", undefined, []],
        ["month-6", undefined, []],
        ["basics", undefined, ["accessibility"]],
        ["practice-design", undefined, []],
        ["prepare", undefined, []],
        ["present-talk", undefined, []],
        ["files-search", undefined, []],
        ["project-scripts", undefined, []],
        ["plan", undefined, []],
        ["use", undefined, ["accessibility"]],
      ]);
    });

    test("a returned step is feedback on an official path only", async ({ frozen }) => {
      const comment = "Invented track comment";
      for (const track of (await load()).tracks) {
        const step = track.bigSteps[0].steps[0];
        try {
          await frozen.db.query(`UPDATE "Step" SET "status" = 'in_progress' WHERE "id" = $1`, [step.id]);
          await insert(frozen.db, "StepReview", { stepId: step.id, reviewerId: "khalid", decision: "returned", comment, createdAt: noon });
          const data = (await big(track.bigSteps[0].id, track.id))!;
          expect(data.latestFeedback?.comment, track.state).toBe(track.state === "official" ? comment : undefined);
          // The step itself still carries the comment for its details panel.
          expect(data.bigStep.steps[0].returned?.comment).toBe(comment);
        } finally {
          await frozen.reseed();
        }
      }
    });

    for (const [name, id, trackId] of [
      ["an unknown big step", "nope", undefined],
      ["an empty id", "", undefined],
      ["__proto__", "__proto__", undefined],
      ["a step's id", "week-10", undefined],
      ["a track's big step on the main path", "basics", undefined],
      ["the main path's big step on a track", "month-1", "design"],
      ["another track's big step", "prepare", "design"],
      ["an unknown track", "basics", "nope"],
      ["the main path as a track", "month-1", "company"],
      ["an empty track id", "basics", ""],
      ["another trainee's big step", "lina-welcome", undefined],
      ["another trainee's track", "lina-light", "lina-photography"],
      ["another trainee's big step under an own track", "lina-light", "design"],
    ] as const) {
      test(`getBigStep finds nothing for ${name}`, async () => {
        expect(await getBigStep(locale, omar, id, trackId)).toBeUndefined();
      });
    }
  });
}
