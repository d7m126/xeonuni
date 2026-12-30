import { expect, test } from "@playwright/test";
import { getTraineeDashboard } from "../src/lib/dashboard/get-trainee-dashboard";
import {
  getCurrentStep,
  getNextTrackStep,
  getSkillGaps,
  getTrackProgress,
  isOverdue,
} from "../src/lib/dashboard/progress";
import type { SkillLevel, StepStatus, TraineeDashboard } from "../src/lib/dashboard/types";

// No browser needed, so run once instead of once per screen size.
test.skip(({ isMobile }) => isMobile, "data rules do not depend on the screen size");

const statuses: StepStatus[] = ["todo", "in_progress", "waiting_review", "done"];

test.describe("overdue", () => {
  const today = "2027-01-01";
  const days = { yesterday: "2026-12-31", today, tomorrow: "2027-01-02" };

  for (const status of statuses) {
    for (const [day, dueDate] of Object.entries(days)) {
      const expected = day === "yesterday" && (status === "todo" || status === "in_progress");
      test(`${status} step due ${day} is ${expected ? "" : "not "}overdue`, () => {
        expect(isOverdue({ status, dueDate }, today)).toBe(expected);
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
  const skills = [skill("small", 3, 2), skill("equal", 3, 3), skill("large", 5, 1), skill("above", 2, 4), skill("middle", 4, 2)];
  const before = [...skills];

  expect(getSkillGaps(skills).map((s) => s.id)).toEqual(["large", "middle", "small"]);
  expect(skills).toEqual(before);
  expect(getSkillGaps([])).toEqual([]);
});

test("track progress and next step", () => {
  const track = (...list: boolean[]) => list.map((done, id) => ({ id, done }));
  const cases = [
    { steps: track(true, false, true, false), done: 2, next: 1 },
    { steps: track(false, false), done: 0, next: 0 },
    { steps: track(true, true), done: 2, next: undefined },
    { steps: track(), done: 0, next: undefined },
  ];
  for (const { steps, done, next } of cases) {
    expect(getTrackProgress(steps)).toEqual({ done, total: steps.length });
    expect(getNextTrackStep(steps)?.id).toBe(next);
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
    data.path.title,
    ...data.path.steps.flatMap((s) => [s.title, s.description, s.skill, s.returned?.comment]),
    ...data.skillGaps.map((s) => s.name),
    data.latestFeedback?.comment,
    data.latestFeedback?.mentorName,
    data.latestFeedback?.stepTitle,
    ...data.tracks.flatMap((t) => [t.name, t.goal, ...t.steps.flatMap((s) => [s.title, s.notes, s.skill])]),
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

    test("has 3 skill gaps, the newest feedback and both kinds of track", async () => {
      const data = await load();
      expect(data.skillGaps.map((s) => s.id)).toEqual(["accessibility", "css", "typescript"]);

      // The newest comment is the one on the returned step, from yesterday.
      const returned = data.path.steps.find((s) => s.returned)!;
      expect(data.latestFeedback).toEqual({
        ...returned.returned,
        mentorName: data.mentorName,
        stepTitle: returned.title,
      });
      expect(data.latestFeedback?.date).toBe("2027-03-14");

      expect(new Set(data.tracks.map((t) => t.isPublic))).toEqual(new Set([true, false]));
      for (const track of data.tracks) {
        expect(track.progress).toEqual(getTrackProgress(track.steps));
        expect(track.nextStep).toEqual(getNextTrackStep(track.steps));
      }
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
