// Pure rules for the dashboard. Keep this file free of Next.js imports so tests can use it directly.
import type { DateString, SkillLevel, StepStatus } from "./types";

/** A step the trainee still has to work on. A submitted step waits on the mentor instead. */
function isOpen(status: StepStatus) {
  return status === "todo" || status === "in_progress";
}

export function isOverdue(step: { dueDate: DateString; status: StepStatus }, today: DateString) {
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

export function getTrackProgress(steps: readonly { done: boolean }[]) {
  return { done: steps.filter((step) => step.done).length, total: steps.length };
}

export function getNextTrackStep<T extends { done: boolean }>(steps: readonly T[]) {
  return steps.find((step) => !step.done);
}
