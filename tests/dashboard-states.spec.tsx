// Renders the dashboard blocks on their own, for the states the sample data never reaches.
import { expect, test } from "@playwright/test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, Fragment, type ElementType, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { LatestFeedback } from "../src/components/dashboard/latest-feedback";
import { NextCheckIn } from "../src/components/dashboard/next-check-in";
import { NextStep } from "../src/components/dashboard/next-step";
import { SkillGaps } from "../src/components/dashboard/skill-gaps";
import { Tracks } from "../src/components/dashboard/tracks";
import { daysBetween, isReturned } from "../src/lib/dashboard/progress";
import type { PathStep, StepStatus } from "../src/lib/dashboard/types";

// No browser needed, so run once instead of once per screen size.
test.skip(({ isMobile }) => isMobile, "does not depend on the screen size");

// Playwright compiles JSX into its own objects, so turn them into React elements before rendering.
type PwElement = { __pw_type: "jsx"; type: unknown; props: Record<string, unknown>; key?: string };
const wrappers = new Map<unknown, ElementType>();

function toReact(node: unknown): ReactNode {
  if (Array.isArray(node)) return node.map(toReact);
  if (!node || typeof node !== "object" || !("__pw_type" in node)) return node as ReactNode;
  const { type, props, key } = node as PwElement;
  const all = { ...props, key, children: undefined };
  // Written-out siblings are passed one by one, as React does, so it asks no keys of them.
  const children = (Array.isArray(props.children) ? props.children : [props.children]).map(toReact);
  if (typeof type === "string") return createElement(type, all, ...children);
  if (typeof type === "function") {
    if (!wrappers.has(type)) {
      wrappers.set(type, function Wrapper(p: object) {
        return toReact((type as (p: object) => unknown)(p));
      });
    }
    return createElement(wrappers.get(type)!, all, ...children);
  }
  // A fragment, or a component made by React itself (the icons).
  const fragment = (type as { __pw_jsx_fragment?: true }).__pw_jsx_fragment;
  return createElement(fragment ? Fragment : (type as ElementType), all, ...children);
}

function render(locale: "en" | "ar", element: ReactElement) {
  // The block itself also has to go through toReact, so its own output is converted.
  const block = { __pw_type: "jsx", type: element.type, props: element.props };
  const html = renderToStaticMarkup(
    // The types want the children among the props, not as a third argument.
    // eslint-disable-next-line react/no-children-prop
    createElement(NextIntlClientProvider, {
      locale,
      messages: locale === "ar" ? ar : en,
      timeZone: "UTC",
      children: toReact(block),
    }),
  );
  return html;
}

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
    for (const [count, name] of Object.entries(forms[locale])) {
      const n = Number(count);

      test(`plural text for ${n} days`, () => {
        const late = lines(locale, createElement(NextStep, { today, steps: [current(-n)] }));
        expect(late).toContain(form(text.nextStep.late, name, n));
        expect(late).toContain(text.learningPath.overdue);
        const due = lines(locale, createElement(NextStep, { today, steps: [current(n)] }));
        expect(due).toContain(form(text.nextStep.dueIn, name, n));
        expect(due).not.toContain(text.learningPath.overdue);
        const ahead = lines(locale, createElement(NextCheckIn, { today, date: inDays(n) }));
        expect(ahead).toContain(form(text.checkIn.in, name, n));
        const past = lines(locale, createElement(NextCheckIn, { today, date: inDays(-n) }));
        expect(past).toContain(form(text.checkIn.late, name, n));
      });
    }

    test("0 days reads as today", () => {
      const due = lines(locale, createElement(NextStep, { today, steps: [current(0)] }));
      expect(due).toContain(text.nextStep.today);
      expect(due).not.toContain(text.learningPath.overdue);
      expect(lines(locale, createElement(NextCheckIn, { today, date: today }))).toContain(text.checkIn.today);
    });

    for (const [name, steps, expected] of [
      ["no steps", [], text.learningPath.empty],
      ["all done", [step("done"), step("done", { id: "two" })], text.nextStep.allDone],
      ["only waiting for review", [step("done"), step("waiting_review")], text.nextStep.waiting],
    ] as const) {
      test(`next step with ${name}`, () => {
        expect(lines(locale, createElement(NextStep, { today, steps: [...steps] }))).toEqual([
          text.nextStep.title,
          expected,
        ]);
      });
    }

    for (const [name, element, expected] of [
      ["no check-in", createElement(NextCheckIn, { today }), [text.checkIn.title, text.checkIn.none]],
      ["no feedback", createElement(LatestFeedback, {}), [text.feedback.title, text.feedback.none]],
      ["no skill gaps", createElement(SkillGaps, { skills: [] }), [text.skillGaps.title, text.skillGaps.none]],
      ["no tracks", createElement(Tracks, { tracks: [] }), [text.tracks.title, text.tracks.intro, text.tracks.none]],
    ] as const) {
      test(name, () => {
        expect(lines(locale, element)).toEqual(expected);
      });
    }

    test("a returned current step is said to be returned", () => {
      const shown = lines(locale, createElement(NextStep, { today, steps: [{ ...current(2), returned }] }));
      expect(shown).toContain(text.nextStep.returnedCurrent);
    });

    test("a returned step now waiting for review or done is not reported", () => {
      const steps = (["waiting_review", "done"] as const).map((status) => step(status, { returned }));
      expect(lines(locale, createElement(NextStep, { today, steps }))).toEqual([
        text.nextStep.title,
        text.nextStep.waiting,
      ]);
    });

    test("a check-in in the past reads as late", () => {
      const expected = {
        en: { 1: "1 day late", 2: "2 days late", 3: "3 days late", 11: "11 days late" },
        ar: { 1: "متأخرة يومًا واحدًا", 2: "متأخرة يومين", 3: "متأخرة 3 أيام", 11: "متأخرة 11 يومًا" },
      }[locale];
      for (const [days, words] of Object.entries(expected)) {
        expect(lines(locale, createElement(NextCheckIn, { today, date: inDays(-days) }))).toContain(words);
      }
    });

    test("feedback without a step leaves the step line out", () => {
      const feedback = { comment: "Invented comment", mentorName: "Invented mentor", date: today };
      const shown = lines(locale, createElement(LatestFeedback, { feedback }));
      expect(shown.slice(0, 3)).toEqual([text.feedback.title, "Invented comment", "Invented mentor"]);
      expect(shown).toHaveLength(4);
    });

    test("track with no steps says so, without a progress bar", () => {
      const track = {
        id: "empty",
        name: "Invented track",
        goal: "Invented goal",
        isPublic: false,
        steps: [],
        progress: { done: 0, total: 0 },
      };
      const element = createElement(Tracks, { tracks: [track] });
      expect(lines(locale, element)).toEqual([
        text.tracks.title,
        text.tracks.intro,
        "Invented track",
        "Invented goal",
        text.learningPath.empty,
        text.tracks.private.label,
        text.tracks.private.who,
      ]);
    });
  });
}

test("English text on the Arabic page is kept apart with <bdi>", () => {
  const title = "Learn C++";
  const comment = "Please fix it.";
  const isolatedTitle = `<bdi>${title}</bdi>`;

  const next = render(
    "ar",
    createElement(NextStep, {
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
      feedback: { comment, mentorName: "Invented mentor", date: today, stepTitle: title },
    }),
  );
  expect(feedback).toContain(`<bdi>${comment}</bdi>`);
  expect(feedback).toContain(isolatedTitle);

  const track = {
    id: "english",
    name: title,
    goal: comment,
    isPublic: true,
    steps: [{ id: "one", title, done: false }],
    progress: { done: 0, total: 1 },
    nextStep: { id: "one", title, done: false },
  };
  const tracks = render("ar", createElement(Tracks, { tracks: [track] }));
  // The track's name, and the title inside the "next" sentence.
  expect(tracks.split(isolatedTitle)).toHaveLength(3);
  expect(tracks).toContain(`<bdi>${comment}</bdi>`);
});
