// Pure rules for the dashboard. Keep this file free of Next.js imports so tests can use it directly.
import type { DateString, PathState, SkillLevel, StepStatus } from "./types";

/** A step the trainee still has to work on. A submitted step waits on the mentor instead. */
function isOpen(status: StepStatus) {
  return status === "todo" || status === "in_progress";
}

/** A step the mentor sent back that the trainee has not resubmitted yet. */
export function isReturned(step: { status: StepStatus; returned?: unknown }) {
  return step.returned !== undefined && isOpen(step.status);
}

/** Only an official path has overdue steps. */
export function isOverdue(
  step: { dueDate?: DateString; status: StepStatus },
  today: DateString,
  state: PathState,
) {
  if (state !== "official" || step.dueDate === undefined) return false;
  // "YYYY-MM-DD" strings sort in date order.
  return isOpen(step.status) && step.dueDate < today;
}

/** The first step, in path order, that the trainee still has to work on. */
export function getCurrentStep<T extends { status: StepStatus }>(steps: readonly T[]) {
  return steps.find((step) => isOpen(step.status));
}

/** Skills where the mentor's rating is below the required level, largest gap first. */
export function getSkillGaps<T extends { requiredLevel: SkillLevel; mentorRating: SkillLevel }>(
  skills: readonly T[],
) {
  const gap = (skill: T) => skill.requiredLevel - skill.mentorRating;
  return skills.filter((skill) => gap(skill) > 0).sort((a, b) => gap(b) - gap(a));
}

export function getProgress(steps: readonly { status: StepStatus }[]) {
  return { done: steps.filter((step) => step.status === "done").length, total: steps.length };
}

/** Whole calendar days from one date to another: negative when the other date is earlier. */
export function daysBetween(from: DateString, to: DateString) {
  // Date-only strings are read as UTC, so every day is exactly this long.
  return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}
