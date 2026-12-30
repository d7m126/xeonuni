import { expect, test } from "@playwright/test";
import { getTraineeDashboard, getTrack } from "../src/lib/dashboard/get-trainee-dashboard";
import {
  getCurrentStep,
  getProgress,
  getSkillGaps,
  isOverdue,
} from "../src/lib/dashboard/progress";
import { sampleData } from "../src/lib/dashboard/sample-data";
import type { PathState, SkillLevel, StepStatus, TraineeDashboard } from "../src/lib/dashboard/types";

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

function texts(data: TraineeDashboard) {
  return [
    data.traineeName,
    data.mentorName,
    ...[data.path, ...data.tracks].flatMap((p) => [
      p.title,
      p.goal,
      ...p.steps.flatMap((s) => [s.title, s.description, s.notes, s.skill, s.returned?.comment, s.hint?.text, s.hint?.authorName]),
    ]),
    ...data.skillGaps.map((s) => s.name),
    data.latestFeedback?.comment,
    data.latestFeedback?.mentorName,
  ].filter((text) => text !== undefined);
}

for (const locale of ["en", "ar"] as const) {
  test.describe(`dashboard data ${locale}`, () => {
    // Noon in Riyadh.
    const load = () => at("2027-03-15T09:00:00Z", () => getTraineeDashboard(locale));

    test("path has 8 steps in due date order with the expected states", async () => {
      const { today, path } = await load();
      const { steps } = path;
      expect(today).toBe("2027-03-15");
      expect(steps).toHaveLength(8);
      expect(steps.map((s) => s.dueDate)).toEqual(steps.map((s) => s.dueDate).sort());
      expect(new Set(steps.map((s) => s.status))).toEqual(new Set(statuses));
      expect(steps.filter((s) => s.isCurrent)).toHaveLength(1);
      expect(steps.findIndex((s) => s.isCurrent)).toBe(3);
      expect(steps.flatMap((s, i) => (s.isOverdue ? [i + 1] : []))).toEqual([4]);
      expect(steps.some((s) => s.returned?.comment.trim())).toBe(true);
    });

    test("has 3 skill gaps, the newest feedback and a track in each state", async () => {
      const data = await load();
      expect(data.skillGaps.map((s) => s.id)).toEqual(["accessibility", "css", "typescript"]);

      // The newest comment is the one on the returned step, from yesterday.
      const returned = data.path.steps.find((s) => s.returned)!;
      expect(data.latestFeedback).toEqual({
        ...returned.returned,
        mentorName: data.mentorName,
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
      for (const skill of sampleData.skills) {
        for (const level of [skill.requiredLevel, skill.mentorRating, skill.selfRating]) {
          expect([1, 2, 3], skill.id).toContain(level);
        }
      }
      expect(data.path.steps.filter((s) => s.hint).map((s) => [s.id, s.isCurrent])).toEqual([["form", true]]);
      expect(data.path.steps.find((s) => s.hint)!.hint!.authorName).toBe(data.mentorName);
      expect([data.path, ...data.tracks].map((p) => [p.id, p.startDate])).toEqual([
        ["company", "2027-01-18"],
        ["design", "2027-03-01"],
        ["speaking", undefined],
        ["terminal", undefined],
        ["testing-habits", undefined],
      ]);
      expect(data).not.toHaveProperty("nextCheckIn");
    });

    test("only an official path has overdue steps, even when every date is past", async () => {
      const samples = sampleData.tracks.flatMap((t) => t.steps);
      const before = samples.map((s) => s.dueInDays);
      samples.forEach((s) => (s.dueInDays = -5));
      try {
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
        samples.forEach((s, i) => (s.dueInDays = before[i]));
      }
    });

    test("latest feedback takes a newer returned step from an official track, never an unofficial one", async () => {
      const before = await load();
      const comment = { en: "Invented newer comment", ar: "تعليق أحدث مختلق" };
      for (const track of sampleData.tracks) {
        const step = track.steps[0];
        const original = step.returned;
        // Today, so newer than every other comment.
        step.returned = { comment, inDays: 0 };
        try {
          const { latestFeedback } = await load();
          expect(latestFeedback, track.state).toEqual(
            track.state === "official"
              ? {
                  comment: comment[locale],
                  date: "2027-03-15",
                  mentorName: before.mentorName,
                }
              : before.latestFeedback,
          );
        } finally {
          step.returned = original;
        }
      }
      expect((await load()).latestFeedback).toEqual(before.latestFeedback);
    });

    test("has no empty text, and is in the right language", async () => {
      for (const text of texts(await load())) {
        expect(text.trim()).not.toBe("");
        if (locale === "ar") expect(text).toMatch(/\p{Script=Arabic}/u);
        else expect(text).not.toMatch(/\p{Script=Arabic}/u);
      }
    });

    // Riyadh is UTC+3 all year.
    for (const [instant, today] of [
      ["2026-12-31T20:59:59Z", "2026-12-31"],
      ["2026-12-31T21:00:00Z", "2027-01-01"],
    ]) {
      test(`today at ${instant} is ${today} in Riyadh`, async () => {
        const data = await at(instant, () => getTraineeDashboard(locale));
        expect(data.today).toBe(today);
        expect(data.path.steps.flatMap((s, i) => (s.isOverdue ? [i + 1] : []))).toEqual([4]);
      });
    }
  });
}

for (const locale of ["en", "ar"] as const) {
  test.describe(`one track ${locale}`, () => {
    test("getTrack returns the matching track in the asked language", async () => {
      const { tracks } = await getTraineeDashboard(locale);
      expect(tracks.map((track) => track.id)).toEqual(["design", "speaking", "terminal", "testing-habits"]);
      for (const track of tracks) {
        const found = await getTrack(locale, track.id);
        expect(found).toEqual(track);
        expect(found!.title).toBe(sampleData.tracks.find(({ id }) => id === track.id)!.title[locale]);
      }
    });

    for (const id of ["", "nope", "company", "Design", "design ", "__proto__", "constructor", "toString"]) {
      test(`getTrack finds nothing for ${JSON.stringify(id)}`, async () => {
        expect(await getTrack(locale, id)).toBeUndefined();
      });
    }
  });
}
