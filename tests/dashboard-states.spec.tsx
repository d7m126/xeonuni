// Renders the dashboard blocks on their own, for the states the sample data never reaches.
import { expect, test } from "@playwright/test";
import React, { createElement, type ReactElement } from "react";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
// Must come before the components: it replaces the navigation module they import.
import "./helpers/stub-navigation";
import { render } from "./helpers/render";
import { BigStepPage } from "../src/components/big-step-page";
import { LatestFeedback } from "../src/components/dashboard/latest-feedback";
import { NextStep } from "../src/components/dashboard/next-step";
import { SkillGaps } from "../src/components/dashboard/skill-gaps";
import { Tracks } from "../src/components/dashboard/tracks";
import { LearningPath, type LineStep } from "../src/components/learning-path";
import { PathBlock } from "../src/components/path-block";
import { getTraineeDashboard } from "../src/lib/dashboard/get-trainee-dashboard";
import { daysBetween, isReturned } from "../src/lib/dashboard/progress";
import type { BigStep, PathKindAndState, PathStep, PathView, StepStatus } from "../src/lib/dashboard/types";

// No browser needed, so run once instead of once per screen size.
test.skip(({ isMobile }) => isMobile, "does not depend on the screen size");

/** The block's text, one line per element, without the tags. */
function lines(locale: "en" | "ar", element: ReactElement) {
  return render(locale, element)
    .replace(/<[^>]*>/g, "\n")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .split("\n")
    .filter(Boolean);
}

const today = "2027-03-15";
const inDays = (days: number) => new Date(Date.UTC(2027, 2, 15 + days)).toISOString().slice(0, 10);

function step(status: StepStatus, extra: Partial<PathStep> = {}): PathStep {
  return {
    id: `step-${status}`,
    title: "Invented step",
    description: "Invented description",
    dueDate: today,
    status,
    isOverdue: false,
    isCurrent: false,
    ...extra,
  };
}

function big(steps: PathStep[], extra: Partial<BigStep> = {}): BigStep {
  return {
    id: "big",
    title: "Invented big step",
    steps,
    status: "todo",
    progress: { done: steps.filter((s) => s.status === "done").length, total: steps.length },
    isCurrent: steps.some((s) => s.isCurrent),
    ...extra,
  };
}

/** A path made of the given big steps, or of one that holds the given steps. */
function view(extra: Partial<Omit<PathView, "kind" | "state">> & Partial<PathKindAndState> = {}): PathView {
  const bigSteps = extra.bigSteps ?? (extra.steps?.length ? [big(extra.steps)] : []);
  const steps = bigSteps.flatMap((b) => b.steps);
  return {
    id: "invented",
    kind: "self_learning",
    state: "private",
    title: "Invented track",
    goal: "Invented goal",
    bigSteps,
    steps,
    progress: { done: steps.filter((s) => s.status === "done").length, total: steps.length },
    ...extra,
  } as PathView;
}

/** Every kind and state a path can have. */
const pairs: PathKindAndState[] = [
  { kind: "company", state: "official" },
  { kind: "shared_plan", state: "waiting_approval" },
  { kind: "shared_plan", state: "official" },
  { kind: "self_learning", state: "private" },
  { kind: "self_learning", state: "shared" },
  { kind: "self_learning", state: "waiting_approval" },
  { kind: "self_learning", state: "official" },
];

const lineStep = (extra: Partial<LineStep> = {}): LineStep => ({
  id: "one",
  title: "Invented step",
  status: "todo",
  isOverdue: false,
  isCurrent: true,
  ...extra,
});

const line = (steps: LineStep[], official = false, start?: string) =>
  createElement(LearningPath, { steps, labelledBy: "title", official, start });

/**
 * Renders with one step selected, as after a click. No step is open at first and static markup
 * cannot be clicked, so the line's only useState() without a value (the selection) is given one.
 */
function selecting<T>(id: string, run: () => T): T {
  const react = React as { useState: unknown };
  const real = React.useState;
  react.useState = (...args: unknown[]) => (args.length ? real(args[0]) : [id, () => {}]);
  try {
    return run();
  } finally {
    react.useState = real;
  }
}

/** The markup and the text of a line with its first step's details open. */
const openHtml = (locale: "en" | "ar", steps: LineStep[], official = false) =>
  selecting(steps[0].id, () => render(locale, line(steps, official)));
const openLines = (locale: "en" | "ar", steps: LineStep[], official = false) =>
  selecting(steps[0].id, () => lines(locale, line(steps, official)));

const current = (days: number) =>
  step("in_progress", { isCurrent: true, isOverdue: days < 0, dueDate: inDays(days) });

test("days between two calendar dates", () => {
  for (const [from, to, days] of [
    ["2027-03-15", "2027-03-15", 0],
    ["2027-01-31", "2027-02-01", 1],
    ["2027-12-31", "2028-01-01", 1],
    ["2028-02-28", "2028-03-01", 2],
    ["2028-02-28", "2028-02-29", 1],
    ["2027-02-28", "2027-03-01", 1],
    ["2028-01-01", "2029-01-01", 366],
    ["2027-03-15", "2027-03-05", -10],
    ["2028-01-01", "2027-12-31", -1],
  ] as const) {
    expect(daysBetween(from, to), `${from} to ${to}`).toBe(days);
  }
});

const returned = { comment: "Invented comment", date: today };

test("a step is returned only while it is still to work on", () => {
  for (const [status, expected] of [
    ["todo", true],
    ["in_progress", true],
    ["waiting_review", false],
    ["done", false],
  ] as const) {
    expect(isReturned({ status, returned }), status).toBe(expected);
    expect(isReturned({ status }), `${status} without a comment`).toBe(false);
  }
});

// The plural form each number takes. "other" covers 100, and English counts above 1.
const forms = {
  en: { 1: "one", 2: "other", 3: "other", 10: "other", 11: "other", 100: "other" },
  ar: { 1: "one", 2: "two", 3: "few", 10: "few", 11: "many", 100: "other" },
} as const;

/** One form of a plural message, as written in the messages file. */
function form(message: string, name: string, count: number) {
  const found = message.match(new RegExp(`\\b${name} \\{((?:[^{}]|\\{number\\})*)\\}`));
  expect(found, `"${name}" form in ${message}`).not.toBeNull();
  return found![1].replace("{number}", String(count));
}

for (const locale of ["en", "ar"] as const) {
  const text = locale === "ar" ? ar : en;

  test.describe(`dashboard blocks ${locale}`, () => {
    // The invented words here are English, so the Arabic page marks them as English.
    const open = locale === "ar" ? '<bdi lang="en">' : "<bdi>";

    for (const [count, name] of Object.entries(forms[locale])) {
      const n = Number(count);

      test(`plural text for ${n} days`, () => {
        const late = lines(locale, createElement(NextStep, { official: true, today, steps: [current(-n)] }));
        expect(late).toContain(form(text.nextStep.late, name, n));
        const due = lines(locale, createElement(NextStep, { official: true, today, steps: [current(n)] }));
        expect(due).toContain(form(text.nextStep.dueIn, name, n));
      });
    }

    test("0 days reads as today", () => {
      const due = lines(locale, createElement(NextStep, { official: true, today, steps: [current(0)] }));
      expect(due).toContain(text.nextStep.today);
      expect(due).not.toContain(text.learningPath.overdue);
    });

    for (const [name, steps, expected] of [
      ["no steps", [], text.learningPath.empty],
      ["all done", [step("done"), step("done", { id: "two" })], text.nextStep.allDone],
      ["only waiting for review", [step("done"), step("waiting_review")], text.nextStep.waiting],
    ] as const) {
      test(`next step with ${name}`, () => {
        expect(lines(locale, createElement(NextStep, { official: true, today, steps: [...steps] }))).toEqual([
          text.nextStep.title,
          expected,
        ]);
      });
    }

    for (const [name, element, expected] of [
      ["no feedback", createElement(LatestFeedback, {}), [text.feedback.title, text.feedback.none]],
      ["no skill gaps", createElement(SkillGaps, { skills: [] }), [text.skillGaps.title, text.skillGaps.none]],
      ["no tracks", createElement(Tracks, { tracks: [] }), [text.tracks.title, text.tracks.none]],
    ] as const) {
      test(name, () => {
        expect(lines(locale, element)).toEqual(expected);
      });
    }

    test("a returned current step is said to be returned", () => {
      const shown = lines(locale, createElement(NextStep, { official: true, today, steps: [{ ...current(2), returned }] }));
      expect(shown).toContain(text.nextStep.returnedCurrent);
    });

    test("a returned step now waiting for review or done is not reported", () => {
      const steps = (["waiting_review", "done"] as const).map((status) => step(status, { returned }));
      expect(lines(locale, createElement(NextStep, { official: true, today, steps }))).toEqual([
        text.nextStep.title,
        text.nextStep.waiting,
      ]);
    });

    const feedback = { comment: "Invented comment", mentorName: "Invented mentor", date: today };
    const hint = { text: "Invented hint", authorName: "Invented admin" };

    for (const [name, props, expected] of [
      ["feedback shows the comment and the name only", { feedback }, [text.feedback.title, "Invented comment", "Invented mentor"]],
      [
        "a hint follows the feedback, with its own title and author",
        { feedback, hint },
        [text.feedback.title, "Invented comment", "Invented mentor", text.feedback.hintTitle, "Invented hint", "Invented admin"],
      ],
      [
        "a hint shows without any feedback",
        { hint },
        [text.feedback.title, text.feedback.none, text.feedback.hintTitle, "Invented hint", "Invented admin"],
      ],
      [
        "a hint names its step",
        { feedback, hint, stepTitle: "Invented step" },
        [text.feedback.title, "Invented comment", "Invented mentor", text.feedback.hintTitle, "Invented step", "Invented hint", "Invented admin"],
      ],
      ["no hint means no step name", { feedback, stepTitle: "Invented step" }, [text.feedback.title, "Invented comment", "Invented mentor"]],
    ] as const) {
      test(name, () => {
        expect(lines(locale, createElement(LatestFeedback, props))).toEqual(expected);
      });
    }

    test("the hint's title is these exact words", () => {
      expect(text.feedback.hintTitle).toBe(locale === "en" ? "Hint for this step" : "تلميح لهذه الخطوة");
    });

    test("each skill says its level then the required one, with no self-rating", () => {
      const skills = [
        { id: "a", name: "Invented first", requiredLevel: 3, mentorRating: 1, selfRating: 2 },
        { id: "b", name: "Invented second", requiredLevel: 2, mentorRating: 1, selfRating: 3 },
      ] as const;
      const level = (have: number, need: number) =>
        ({ en: `Level ${have}, needs ${need}`, ar: `المستوى ${have}، والمطلوب ${need}` })[locale];
      const element = createElement(SkillGaps, { skills: [...skills] });
      expect(lines(locale, element)).toEqual([
        { en: "Skills to improve", ar: "مهارات تحتاج إلى تطوير" }[locale],
        "Invented first",
        level(1, 3),
        "Invented second",
        level(1, 2),
      ]);
      expect(render(locale, element)).not.toMatch(/<(dl|dt|dd|svg)\b/);
    });

    test("next step on an official overdue step says late once, with the icon, and the deadline", () => {
      const element = createElement(NextStep, { official: true, today, steps: [current(-3)] });
      const late = form(text.nextStep.late, locale === "en" ? "other" : "few", 3);
      const deadline = text.nextStep.dueDate.replace("{date}", locale === "en" ? "12 March 2027" : "12 مارس 2027");
      expect(deadline).toContain(locale === "en" ? "Deadline" : "الموعد النهائي");
      expect(lines(locale, element)).toEqual([
        { en: "What to do now", ar: "المطلوب الآن" }[locale],
        "Invented step",
        late,
        deadline,
      ]);
      const html = render(locale, element);
      expect(html.match(/<svg\b/g)).toHaveLength(1);
      expect(html).toMatch(/<span class="[^"]*text-destructive[^"]*"><svg [^>]*triangle-alert[^>]*aria-hidden="true"/);
    });

    for (const days of [0, 1, 5]) {
      test(`next step due in ${days} days is not marked late`, () => {
        const element = createElement(NextStep, { official: true, today, steps: [current(days)] });
        const html = render(locale, element);
        expect(html).not.toContain("<svg");
        expect(html).not.toContain("text-destructive");
        expect(lines(locale, element)).toHaveLength(4);
      });
    }

    test("track with no steps says so, without progress or a next step", () => {
      const element = createElement(Tracks, { tracks: [view()] });
      expect(lines(locale, element)).toEqual([
        text.tracks.title,
        "Invented track",
        text.pathBlock.state.private.label,
        text.learningPath.empty,
      ]);
      expect(render(locale, element)).not.toContain('role="progressbar"');
    });

    for (const pair of pairs) {
      const { kind, state } = pair;
      test(`${kind} block in state ${state} names its kind, state and who can see it`, () => {
        const path = view({ ...pair, steps: [step("done"), step("todo", { isCurrent: true })] });
        const element = createElement(PathBlock, { path, headingLevel: 2 });
        const shown = lines(locale, element);
        const { state: states, sharedPlanState, approvedTrack } = text.pathBlock;
        const own = pair.kind === "shared_plan" ? sharedPlanState[pair.state] : states[pair.state];
        // A company path has no badge and no audience text.
        const label = kind === "company" ? undefined : own.label;
        const who =
          kind === "company" ? undefined : "who" in own && !(kind === "self_learning" && state === "official") ? own.who : approvedTrack;
        expect(shown[0]).toBe(text.pathBlock.kind[kind]);
        if (label) expect(shown).toContain(label);
        if (who) expect(shown).toContain(who);
        // No text that belongs to another kind or state.
        const all = [...Object.values(states), ...Object.values(sharedPlanState)];
        for (const other of [...all.flatMap((s) => ("who" in s ? [s.who] : [])), approvedTrack]) {
          if (other !== who) expect(shown).not.toContain(other);
        }
        for (const other of all.map((s) => s.label)) {
          if (other !== label) expect(shown).not.toContain(other);
        }
        if (kind === "company") expect(render(locale, element).split("<ol")[0]).not.toContain("<svg");
        expect(shown).toContain(
          text.dashboard.progress
            .replace("{done}", "1")
            .replace(/\{count, plural,.*\}\}/, form(text.dashboard.progress, locale === "en" ? "other" : "two", 2))
            .trim(),
        );
        // Only a track has a "next" line. No step is open at first.
        const next = text.tracks.next.replace("{title}", "").trim();
        expect(shown.some((line) => line.startsWith(next))).toBe(kind === "self_learning");
        const html = render(locale, element);
        expect(html).not.toContain('role="region"');
        expect(html).not.toContain('aria-expanded="true"');
        expect(html).toMatch(kind === "self_learning" ? /^<article / : /^<section /);
      });
    }

    test("waiting for approval says it is not official yet", () => {
      for (const who of [
        text.pathBlock.state.waiting_approval.who,
        text.pathBlock.sharedPlanState.waiting_approval.who,
      ]) {
        expect(who).toMatch(locale === "en" ? /not official until/ : /ولا (يصبح رسميًا|تصبح رسمية) حتى/);
      }
    });

    for (const [name, element] of [
      ["company path", createElement(PathBlock, { path: view({ kind: "company", state: "official" }), headingLevel: 2 })],
      ["shared plan", createElement(PathBlock, { path: view({ kind: "shared_plan", state: "official" }), headingLevel: 2 })],
      ["track", createElement(PathBlock, { path: view(), headingLevel: 1 })],
    ] as const) {
      test(`an empty ${name} renders no empty list`, () => {
        const html = render(locale, element);
        expect(lines(locale, element)).toContain(text.learningPath.empty);
        expect(html).not.toContain("<ul");
        expect(html).not.toContain("<ol");
      });
    }

    test("multi-line notes, description and comments keep their line breaks", () => {
      const many = "First line\nSecond line";
      const kept = (html: string) =>
        html.match(new RegExp(`<p class="[^"]*\\bwhitespace-pre-line\\b[^"]*">${open}First line\nSecond line</bdi></p>`, "g")) ?? [];
      const steps = [lineStep({ description: many, notes: many, returned: { comment: many, date: today } })];
      expect(kept(openHtml(locale, steps))).toHaveLength(3);
      const element = createElement(LatestFeedback, {
        feedback: { comment: many, mentorName: "Invented mentor", date: today },
        hint: { text: many, authorName: "Invented admin" },
      });
      expect(kept(render(locale, element))).toHaveLength(2);
    });

    for (const [name, words, attributes] of [
      ["English", "Invented words", { en: "", ar: ' lang="en"' }],
      ["Arabic", "كلمات مختلقة", { en: ' lang="ar"', ar: "" }],
      ["Arabic that begins in English", "HTML كلمات", { en: ' lang="ar" dir="rtl"', ar: ' dir="rtl"' }],
      ["English quoting one Arabic word", "Say مرحبا to them", { en: "", ar: ' lang="en"' }],
      // A text that starts in Arabic is Arabic, however many Latin words follow.
      ["mostly English that begins with an Arabic word", "مرحبا means hello", { en: ' lang="ar"', ar: "" }],
      ["Arabic naming an English tool", "لغة TypeScript", { en: ' lang="ar"', ar: "" }],
      ["Arabic with a link", "راجع https://example.com/layout من فضلك", { en: ' lang="ar"', ar: "" }],
      ["Arabic with a dotted name", "إعداد Node.js", { en: ' lang="ar"', ar: "" }],
      ["Arabic naming a two-word tool", "استخدم React Native", { en: ' lang="ar"', ar: "" }],
      ["Arabic that begins with a tool's name", "Git و HTML مهمان", { en: ' lang="ar" dir="rtl"', ar: ' dir="rtl"' }],
      ["as many Arabic words as English, so Arabic", "Say مرحبا", { en: ' lang="ar" dir="rtl"', ar: ' dir="rtl"' }],
      ["neither", "123 !", { en: "", ar: "" }],
    ] as const) {
      // Arabic when it starts in Arabic or has no fewer Arabic words; words are split at spaces.
      test(`a person's words in ${name} are marked with their language and direction`, () => {
        const element = createElement(SkillGaps, {
          skills: [{ id: "a", name: words, requiredLevel: 3, mentorRating: 1, selfRating: 2 }],
        });
        expect(render(locale, element)).toContain(`<bdi${attributes[locale]}>${words}</bdi>`);
      });
    }

    test("shared says it is not official", () => {
      expect(text.pathBlock.state.shared.who).toContain(locale === "en" ? "not official" : "غير رسمي");
    });

    test("a shared plan block says it is a shared plan", () => {
      const path = view({ kind: "shared_plan", state: "official" });
      const shown = lines(locale, createElement(PathBlock, { path, headingLevel: 2 }));
      expect(shown[0]).toBe(locale === "en" ? "Shared plan" : "خطة مشتركة");
      expect(shown).not.toContain(text.pathBlock.kind.company);
      expect(shown).not.toContain(text.pathBlock.kind.self_learning);
    });

    test("a track with nothing left to start says all done or waiting", () => {
      const block = (steps: PathStep[]) =>
        lines(locale, createElement(PathBlock, { path: view({ steps }), headingLevel: 1 }));
      const done = block([step("done")]);
      expect(done).toContain(text.tracks.allDone);
      expect(done).not.toContain(text.nextStep.waiting);
      const waiting = block([step("waiting_review")]);
      expect(waiting).toContain(text.nextStep.waiting);
      expect(waiting).not.toContain(text.tracks.allDone);
    });

    test("a current step without a date shows no date and leaves no empty paragraph", () => {
      const element = createElement(NextStep, {
        official: true,
        today,
        steps: [step("todo", { isCurrent: true, dueDate: undefined })],
      });
      expect(lines(locale, element)).toEqual([text.nextStep.title, "Invented step"]);
      for (const html of [render(locale, element), openHtml(locale, [lineStep()])]) {
        expect(html).not.toMatch(/<(p|dd)\b[^>]*><\/\1>/);
      }
      expect(render(locale, element).match(/<p\b/g)).toHaveLength(1);
    });

    test("no step is open at first, with or without a current step", () => {
      for (const steps of [
        [lineStep({ isCurrent: false, status: "done" }), lineStep({ id: "two" })],
        [lineStep({ isCurrent: false, status: "done" }), lineStep({ id: "two", isCurrent: false, status: "waiting_review" })],
      ]) {
        const html = render(locale, line(steps));
        expect(html).not.toContain('role="region"');
        expect(html).not.toContain("aria-controls");
        expect(html.match(/aria-expanded="false"/g)).toHaveLength(2);
      }
    });

    for (const level of [1, 2] as const) {
      test(`a path block with heading level ${level} has that one heading and no step buttons`, () => {
        const steps = [step("todo", { isCurrent: true, returned })];
        const html = render(locale, createElement(PathBlock, { path: view({ steps }), headingLevel: level }));
        expect(html.match(/<h[1-6]\b/g)).toEqual([`<h${level}`]);
        expect(html).not.toContain("<button");
        expect(html).not.toContain('role="region"');
      });
    }

    test("an open step's panel has a level 2 title and a level 3 comment", () => {
      const html = openHtml(locale, [lineStep({ returned: { comment: "Invented comment", date: today } })]);
      expect(html.match(/<h[1-6]\b/g)).toEqual(["<h2", "<h3"]);
    });

    const doneOf = (done: number, total: number) =>
      ({ en: `${done} of ${total} done`, ar: `أُنجز ${done} من ${total}` })[locale];
    const bigSteps = [
      big([step("done"), step("done", { id: "b" })], { id: "first", title: "Invented first", status: "done" }),
      big([step("todo", { id: "c", isCurrent: true, isOverdue: true }), step("in_progress", { id: "d", returned })], {
        id: "second",
        title: "Invented second",
        status: "in_progress",
        endDate: inDays(3),
      }),
      big([step("waiting_review", { id: "e", returned })], {
        id: "third",
        title: "Invented third",
        status: "waiting_review",
        endDate: inDays(9),
      }),
    ];

    for (const [kind, base] of [
      ["company", "/dashboard/steps"],
      ["shared_plan", "/dashboard/steps"],
      ["self_learning", "/dashboard/tracks/invented"],
    ] as const) {
      test(`the big steps of a ${kind} path are links with their address, progress and marks`, () => {
        const path = view({ kind, state: "official", bigSteps, startDate: inDays(-5) });
        const html = render(locale, createElement(PathBlock, { path, headingLevel: 2 }));
        const links = html.match(/<a [\s\S]*?<\/a>/g)!;
        expect(links.map((a) => a.match(/href="([^"]*)"/)![1])).toEqual(
          ["first", "second", "third"].map((id) => `${base}/${id}`),
        );
        const words = links.map((a) => a.replace(/<[^>]*>/g, "\n").split("\n").filter(Boolean));
        const { status, overdueStep, returnedStep } = text.learningPath;
        expect(words).toEqual([
          ["Invented first", status.done, doneOf(2, 2)],
          ["Invented second", status.in_progress, doneOf(0, 2), overdueStep, returnedStep],
          ["Invented third", status.waiting_review, doneOf(0, 1)],
        ]);
        expect(links.map((a) => a.includes('aria-current="step"'))).toEqual([false, true, false]);
        // Only the path's start, above the first, and the last big step's end.
        const items = html.split("<li").slice(1);
        expect(items.map((li) => li.match(/<p\b/g)?.length ?? 0)).toEqual([1, 0, 1]);
        expect(items[0]).toContain(text.learningPath.start);
        expect(items[0]).toContain("10 ");
        expect(items[2]).toContain(text.learningPath.end);
        expect(items[2]).toContain("24 ");
        expect(html).not.toContain("<button");
      });
    }

    test("a path's goal is written with its label, and no goal means no label", () => {
      const label = { en: "Goal:", ar: "الهدف:" }[locale];
      const block = (goal?: string) => render(locale, createElement(PathBlock, { path: view({ goal }), headingLevel: 2 }));
      expect(block("Invented goal")).toContain(`>${label}</span> ${open}Invented goal</bdi>`);
      expect(block(undefined)).not.toContain(label);
    });

    /** A big step's own page, made of invented data. */
    const bigPage = (
      steps: PathStep[],
      extra: {
        path?: Parameters<typeof view>[0];
        feedback?: boolean;
        skills?: boolean;
      } = {},
    ) =>
      createElement(BigStepPage, {
        today,
        path: view(extra.path),
        bigStep: big(steps),
        latestFeedback: extra.feedback
          ? { comment: "Invented feedback", mentorName: "Invented mentor", date: today }
          : undefined,
        skillGaps: extra.skills
          ? [{ id: "a", name: "Invented skill", requiredLevel: 3, mentorRating: 1, selfRating: 2 }]
          : [],
      });
    const elsewhere = { en: "Nothing to do in this big step right now.", ar: "ليس عليك شيء في هذه الخطوة الكبرى الآن." }[locale];

    for (const [name, steps, expected] of [
      ["the current step elsewhere", [step("todo"), step("todo", { id: "two" })], elsewhere],
      ["only work waiting for review", [step("done"), step("waiting_review")], elsewhere],
      ["all done", [step("done")], text.nextStep.allDone],
    ] as const) {
      test(`a big step page with ${name} says so, and leaves out empty feedback and skills`, () => {
        const shown = lines(locale, bigPage([...steps]));
        const at = shown.indexOf(text.nextStep.title);
        expect(shown.slice(at)).toEqual([text.nextStep.title, expected]);
        for (const title of [text.feedback.title, text.feedback.hintTitle, text.skillGaps.title, text.tracks.title]) {
          expect(shown).not.toContain(title);
        }
      });
    }

    test("a big step page shows feedback, hint and skills only when it has them", () => {
      const plain = [step("done")];
      const onlyFeedback = lines(locale, bigPage(plain, { feedback: true }));
      expect(onlyFeedback).toContain("Invented feedback");
      expect(onlyFeedback).not.toContain(text.skillGaps.title);
      expect(onlyFeedback).not.toContain(text.feedback.hintTitle);
      const onlySkills = lines(locale, bigPage(plain, { skills: true }));
      expect(onlySkills).toContain("Invented skill");
      expect(onlySkills).not.toContain(text.feedback.title);
      const hint = { text: "Invented hint", authorName: "Invented admin" };
      const onlyHint = lines(locale, bigPage([step("todo", { isCurrent: true, hint })]));
      const at = onlyHint.indexOf(text.feedback.title);
      expect(onlyHint.slice(at)).toEqual([
        text.feedback.title,
        text.feedback.none,
        text.feedback.hintTitle,
        "Invented step",
        "Invented hint",
        "Invented admin",
      ]);
    });

    // What a big step shows when the path's current step is in another one.
    const hinted = { hint: { text: "Invented hint", authorName: "Invented admin" } };
    const first = (status: StepStatus, extra: Partial<PathStep> = {}) =>
      step(status, { id: "one", title: "Invented first", dueDate: undefined, ...hinted, ...extra });
    for (const [name, steps, shownTitle] of [
      ["holding the current step", [step("in_progress", { id: "x" }), first("todo", { isCurrent: true })], "Invented first"],
      ["with a step in progress", [step("done"), first("in_progress")], "Invented first"],
      ["with a returned step", [step("done"), first("todo", { returned })], "Invented first"],
      ["with an overdue step", [step("done"), first("todo", { isOverdue: true, dueDate: inDays(-2) })], "Invented first"],
      ["with one step done and the rest to do", [step("done"), first("todo"), step("todo", { id: "x" })], "Invented first"],
      ["with one step waiting for review and the rest to do", [step("waiting_review"), first("todo")], "Invented first"],
      ["not started yet", [first("todo"), step("todo")], undefined],
      ["with only waiting and done steps", [step("done"), first("waiting_review")], undefined],
    ] as const) {
      test(`a big step ${name}: what to do now and the hint`, () => {
        const shown = lines(locale, bigPage([...steps]));
        const now = shown.slice(shown.indexOf(text.nextStep.title) + 1);
        if (shownTitle) {
          expect(now[0]).toBe(shownTitle);
          expect(shown).not.toContain(elsewhere);
          const at = shown.indexOf(text.feedback.hintTitle);
          expect(shown.slice(at, at + 4)).toEqual([text.feedback.hintTitle, shownTitle, "Invented hint", "Invented admin"]);
        } else {
          expect(now).toEqual([elsewhere]);
          expect(shown).not.toContain(text.feedback.hintTitle);
          expect(shown).not.toContain("Invented hint");
        }
      });
    }

    test("a returned step shown as the one to do is called this step", () => {
      const shown = lines(locale, bigPage([step("done"), first("todo", { returned })]));
      expect(shown).toContain(text.nextStep.returnedCurrent);
    });

    test("an overdue step in another big step says how late it is", () => {
      const steps = [first("todo", { isOverdue: true, dueDate: inDays(-2) })];
      const shown = lines(locale, bigPage(steps, { path: { kind: "company", state: "official" } }));
      expect(shown).toContain(form(text.nextStep.late, locale === "en" ? "other" : "two", 2));
    });

    for (const pair of [
      { kind: "company", state: "official" },
      { kind: "self_learning", state: "private" },
    ] satisfies PathKindAndState[]) {
      const { kind } = pair;
      test(`a ${kind} big step page names its kind and goes back to the right place`, () => {
        const html = render(locale, bigPage([step("done")], { path: pair }));
        expect(html.match(/<a [^>]*href="([^"]*)"/)![1]).toBe(
          kind === "company" ? "/dashboard" : "/dashboard/tracks/invented",
        );
        expect(html).toContain(`${open}Invented track</bdi>`);
        expect(html.match(/<h1\b/g)).toHaveLength(1);
        expect(html).toContain(`>${{ en: "Big step", ar: "خطوة كبرى" }[locale]}</p>`);
      });
    }

    for (const state of ["private", "shared", "waiting_approval"] as const) {
      test(`a ${state} track's big step page shows only target dates, never late`, () => {
        // Even if the data wrongly called it overdue.
        const steps = [step("todo", { isCurrent: true, dueDate: inDays(-4) })];
        const shown = lines(locale, bigPage(steps, { path: { state } })).join("\n");
        expect(shown).toContain(text.nextStep.targetDate.replace("{date}", locale === "en" ? "11 March 2027" : "11 مارس 2027"));
        expect(shown).not.toMatch(locale === "en" ? /late|overdue|deadline|\bdue\b/i : /متأخر|تأخر|النهائي/);
      });
    }

    test("a line shows only the title and the marks; status and date are for screen readers", () => {
      const steps = [lineStep({ isOverdue: true, due: "Invented date", returned: { comment: "Invented comment", date: today } })];
      const html = render(locale, line(steps, true));
      const button = html.match(/<button[\s\S]*<\/button>/)![0];
      expect(button).toContain('aria-current="step"');
      const hidden = button.match(/<span class="sr-only">[\s\S]*?<\/span>/g)!.map((h) => h.replace(/<[^>]*>/g, ""));
      expect(hidden).toEqual([text.learningPath.status.todo, `${text.learningPath.due} Invented date`]);
      const seen = button
        .replace(/<span class="sr-only">[\s\S]*?<\/span>/g, "")
        .replace(/<[^>]*>/g, "\n")
        .split("\n")
        .filter(Boolean);
      expect(seen).toEqual(["Invented step", text.learningPath.overdue, text.learningPath.returned]);
    });

    // The end date is the last step's due or target date.
    const two = (first?: string, last?: string) => [
      lineStep({ id: "one", due: first }),
      lineStep({ id: "two", isCurrent: false, due: last }),
    ];
    for (const [name, start, steps, expected] of [
      ["both dates", "Start date", two("First date", "Last date"), [["start", "Start date"], ["end", "Last date"]]],
      ["only a start date", "Start date", two("First date"), [["start", "Start date"]]],
      ["only an end date", undefined, two(undefined, "Last date"), [["end", "Last date"]]],
      ["no date", undefined, two("First date"), []],
    ] as const) {
      test(`a line with ${name}`, () => {
        const html = render(locale, line([...steps], true, start));
        const items = html.split("<li").slice(1);
        const found = items.flatMap((item, index) =>
          [...item.matchAll(/<span class="block [^"]*">([^<]*)<\/span><span class="block [^"]*">([^<]*)<\/span>/g)].map(
            (m) => ({ index, label: m[1], date: m[2] }),
          ),
        );
        expect(found).toEqual(
          expected.map(([key, date]) => ({ index: key === "start" ? 0 : 1, label: text.learningPath[key], date })),
        );
        expect(html.match(/<p\b/g) ?? []).toHaveLength(expected.length);
      });
    }

    // The line opens with the item before the current one at its start edge.
    for (const [current, anchor] of [[0, 0], [1, 0], [2, 1], [3, 2], [undefined, 3]] as const) {
      test(`with ${current === undefined ? "every step done" : `step ${current + 1} current`}, the line starts at step ${anchor + 1}`, () => {
        const steps = [0, 1, 2, 3, 4].map((i) =>
          lineStep({ id: `s${i}`, status: current === undefined ? "done" : "todo", isCurrent: i === current }),
        );
        // With every step done the anchor is the one before the last.
        const items = render(locale, line(steps)).split("<li").slice(1);
        expect(items.flatMap((item, i) => (item.includes("data-anchor") ? [i] : []))).toEqual([anchor]);
      });
    }

    test("the date labels are these exact words", () => {
      expect([text.learningPath.start, text.learningPath.end, text.learningPath.due]).toEqual(
        { en: ["Start", "End", "Deadline"], ar: ["البداية", "النهاية", "الموعد النهائي"] }[locale],
      );
    });

    test("a path with one step shows both dates above it", () => {
      const html = render(locale, line([lineStep({ due: "Last date" })], true, "Start date"));
      expect(html.match(/<p\b/g)).toHaveLength(1);
      expect(html.indexOf("Start date")).toBeLessThan(html.indexOf("Last date"));
      expect(html.indexOf("Last date")).toBeLessThan(html.indexOf("<button"));
    });

    // A shared plan waiting for approval is not official: its past date is only an aim.
    for (const days of [-11, -1, 0, 5]) {
      test(`next step on an unofficial plan, ${days} days from today, says only the target date`, () => {
        const date = inDays(days);
        const [year, month, day] = date.split("-").map(Number);
        const monthName = { en: "March", ar: "مارس" }[locale];
        expect([year, month]).toEqual([2027, 3]);
        // Even if the data wrongly called it overdue.
        for (const isOverdue of [false, true]) {
          const steps = [step("todo", { isCurrent: true, dueDate: date, isOverdue })];
          const element = createElement(NextStep, { today, steps, official: false });
          expect(lines(locale, element)).toEqual([
            text.nextStep.title,
            "Invented step",
            text.nextStep.targetDate.replace("{date}", `${day} ${monthName} ${year}`),
          ]);
          const html = render(locale, element);
          expect(html).not.toContain("<svg");
          const banned = {
            en: [/late/i, /overdue/i, /deadline/i, /due/i],
            ar: [/متأخر/, /تأخر/, new RegExp(text.learningPath.overdue), new RegExp(text.learningPath.due), /النهائي/],
          }[locale];
          for (const word of banned) expect(lines(locale, element).join("\n")).not.toMatch(word);
        }
      });
    }

    // The marks a track's card in the dashboard list can carry: [name, steps, overdue, returned].
    const late = step("todo", { id: "late", isOverdue: true });
    const sentBack = step("in_progress", { id: "back", returned });
    const next = step("todo", { id: "next", isCurrent: true });
    for (const [name, steps, overdue, isBack] of [
      ["an overdue step", [next, late], true, false],
      ["a returned step that is current", [{ ...sentBack, isCurrent: true }, next], false, true],
      ["a returned step that is not current", [next, sentBack], false, true],
      ["an overdue step and a returned one", [next, late, sentBack], true, true],
      ["a returned step now resubmitted", [next, step("waiting_review", { returned })], false, false],
      ["a returned step now done", [next, step("done", { returned })], false, false],
      ["neither", [next], false, false],
    ] as const) {
      test(`track card with ${name}`, () => {
        const element = createElement(Tracks, { tracks: [view({ state: "official", steps: [...steps] })] });
        const shown = lines(locale, element);
        const { overdueStep: overdueWord, returnedStep: returnedWord } = text.learningPath;
        // The card's words speak of a step; the line's own labels are not used here.
        expect(shown).not.toContain(text.learningPath.overdue);
        expect(shown).not.toContain(text.learningPath.returned);
        expect(shown.filter((line) => line === overdueWord)).toHaveLength(overdue ? 1 : 0);
        expect(shown.filter((line) => line === returnedWord)).toHaveLength(isBack ? 1 : 0);
        const html = render(locale, element);
        // Each word comes with its own icon, hidden from assistive technology; the state has one too.
        const icons = html.match(/<svg\b[^>]*>/g)!;
        expect(icons).toHaveLength(1 + Number(overdue) + Number(isBack));
        for (const icon of icons) expect(icon).toContain('aria-hidden="true"');
        expect(html.includes("lucide-triangle-alert")).toBe(overdue);
        expect(html.includes("lucide-undo-2")).toBe(isBack);
        // The "current" mark belongs to the line of steps, not to the card.
        expect(shown).not.toContain(text.learningPath.current);
      });
    }

    test("no sample track's card says overdue or returned", async () => {
      const { tracks } = await getTraineeDashboard(locale);
      const shown = lines(locale, createElement(Tracks, { tracks }));
      expect(tracks).toHaveLength(4);
      for (const key of ["overdue", "returned", "overdueStep", "returnedStep"] as const) {
        expect(shown, key).not.toContain(text.learningPath[key]);
      }
    });

    test("the card's words are these exact ones", () => {
      const expected = {
        en: ["Overdue step", "Returned step"],
        ar: ["خطوة متأخرة", "خطوة مُعادة إليك"],
      }[locale];
      expect([text.learningPath.overdueStep, text.learningPath.returnedStep]).toEqual(expected);
      const steps = [step("todo", { isCurrent: true, isOverdue: true, returned })];
      const shown = lines(locale, createElement(Tracks, { tracks: [view({ state: "official", steps })] }));
      for (const word of expected) expect(shown).toContain(word);
    });

    for (const official of [false, true]) {
      test(`${official ? "official" : "unofficial"} line calls the date a ${official ? "deadline" : "target date"}`, () => {
        const shown = openLines(locale, [lineStep({ due: "Invented date" })], official);
        const word = text.learningPath[official ? "due" : "target"];
        const wrong = text.learningPath[official ? "target" : "due"];
        // With the date for assistive technology on the line, and as a label in the panel.
        expect(shown.filter((line) => line === `${word} Invented date`)).toHaveLength(1);
        expect(shown.filter((line) => line === word)).toHaveLength(1);
        expect(shown.map((line) => line.trim())).not.toContain(wrong);
      });
    }

    test("a web link opens in a new tab, safely, and says so", () => {
      for (const link of ["http://example.com/a", "https://example.com/a", "HTTPS://example.com/a"]) {
        const anchor = openHtml(locale, [lineStep({ link })]).match(/<a [^>]*>/)?.[0] ?? "";
        expect(anchor).toContain(`href="${link}"`);
        expect(anchor).toContain('target="_blank"');
        expect(anchor).toContain('rel="noopener noreferrer"');
        expect(openLines(locale, [lineStep({ link })]).join("\n").replace(/&#x27;/g, "'")).toContain(text.learningPath.link);
      }
      expect(text.learningPath.link).toContain(locale === "en" ? "new tab" : "علامة تبويب جديدة");
    });

    test("a web link with spaces around it works", () => {
      for (const link of ["  https://example.com/a  ", "\n\thttp://example.com/a\n"]) {
        const anchor = openHtml(locale, [lineStep({ link })]).match(/<a [^>]*>/)?.[0] ?? "";
        expect(anchor).toContain(`href="${link.trim()}"`);
        expect(anchor).toContain('rel="noopener noreferrer"');
      }
    });

    for (const link of [
      "www.example.com/x",
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      " javascript:alert(1)",
      "javascript:alert('https://example.com')",
      "data:text/html,invented",
      "vbscript:invented",
      "//example.com/a",
    ]) {
      test(`the link ${JSON.stringify(link)} is plain text, never a link`, () => {
        const html = openHtml(locale, [lineStep({ link })]);
        expect(html.replace(/&#x27;/g, "'")).toContain(`${open}${link.trim()}</bdi>`);
        expect(html).not.toContain("<a ");
        expect(html).not.toContain("href=");
      });
    }

    test("a blank link adds nothing", () => {
      const plain = openHtml(locale, [lineStep()]);
      // Ids differ between renders only by React's counter, which starts over each time.
      for (const link of ["", "   "]) expect(openHtml(locale, [lineStep({ link })])).toBe(plain);
    });

    test("an overdue mark shows on the step and in its details", () => {
      const shown = openLines(locale, [lineStep({ isOverdue: true, due: "Invented date" })], true);
      expect(shown.filter((line) => line === text.learningPath.overdue)).toHaveLength(2);
    });
  });
}

test("English text on the Arabic page is kept apart with <bdi>", () => {
  const title = "Learn C++";
  const comment = "Please fix it.";
  const isolatedTitle = `<bdi lang="en">${title}</bdi>`;

  const next = render(
    "ar",
    createElement(NextStep, {
      official: true,
      today,
      steps: [
        { ...current(1), title },
        step("todo", { id: "other", title, returned: { comment, date: today } }),
      ],
    }),
  );
  // The current step's title, and the title inside the "returned" sentence.
  expect(next.split(isolatedTitle)).toHaveLength(3);

  const feedback = render(
    "ar",
    createElement(LatestFeedback, {
      feedback: { comment, mentorName: "Invented mentor", date: today },
      hint: { text: title, authorName: "Invented admin" },
    }),
  );
  for (const words of [comment, "Invented mentor", title, "Invented admin"]) {
    expect(feedback).toContain(`<bdi lang="en">${words}</bdi>`);
  }

  const track = view({
    title,
    goal: comment,
    steps: [step("todo", { title, isCurrent: true })],
  });
  const tracks = render("ar", createElement(Tracks, { tracks: [track] }));
  // In the list: the track's name and the title inside the "next" sentence.
  expect(tracks.split(isolatedTitle)).toHaveLength(3);
  const named = view({ title, goal: comment, bigSteps: [big(track.steps, { title })] });
  const trackPage = render("ar", createElement(PathBlock, { path: named, headingLevel: 1 }));
  // The track's name, the "next" sentence and the big step on the line.
  expect(trackPage.split(isolatedTitle)).toHaveLength(4);
  expect(trackPage).toContain(`<bdi lang="en">${comment}</bdi>`);

  const panel = openHtml("ar", [
    lineStep({ title, description: "Read it.", notes: "Take notes.", skill: "CSS", returned: { comment, date: today } }),
  ]);
  for (const words of ["Read it.", "Take notes.", "CSS", comment]) expect(panel).toContain(`<bdi lang="en">${words}</bdi>`);
  // On the line and as the panel's heading.
  expect(panel.split(isolatedTitle)).toHaveLength(3);
});
