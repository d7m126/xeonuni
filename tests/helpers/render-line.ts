import { createElement } from "react";
import { LearningPath } from "../../src/components/learning-path";
import { render } from "./render";

/** The markup of a line with a single step, which has both a start and an end date. */
export function oneStepLine(locale: "en" | "ar", start: string, end: string) {
  const steps = [
    { id: "one", title: "Invented step", status: "todo" as const, due: end, isOverdue: false, isCurrent: true },
  ];
  return render(
    locale,
    createElement(LearningPath, { steps, labelledBy: "invented", official: true, start, headingLevel: 3 }),
  );
}
