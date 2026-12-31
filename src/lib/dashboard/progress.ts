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

/** How many steps wait for a mentor's answer. */
export function countWaiting(steps: readonly { status: StepStatus; needsApproval?: boolean }[]) {
  return steps.filter((step) => step.status === "waiting_review" && step.needsApproval).length;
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

/**
 * The step to show as the one to do now: the path's current step when it is among these. Otherwise,
 * for a big step with a step that is past "todo", returned or overdue, its first open step.
 */
export function getStepToDo<
  T extends { status: StepStatus; isCurrent: boolean; isOverdue: boolean; returned?: unknown },
>(steps: readonly T[]) {
  const current = steps.find((step) => step.isCurrent);
  if (current) return current;
  const started = steps.some(
    (step) => step.status !== "todo" || step.isOverdue || isReturned(step),
  );
  return started ? getCurrentStep(steps) : undefined;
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

/** A big step has no status of its own: it follows its steps. */
export function getBigStepStatus(steps: readonly { status: StepStatus }[]): StepStatus {
  if (steps.every((step) => step.status === "todo")) return "todo";
  if (steps.every((step) => step.status === "done")) return "done";
  return steps.some((step) => isOpen(step.status)) ? "in_progress" : "waiting_review";
}

/**
 * A big step ends on its last step's date and starts where the one before it ends; the first starts
 * with the path. A missing date stays missing.
 */
export function getBigStepDates(
  bigSteps: readonly { steps: readonly { dueDate?: DateString }[] }[],
  pathStart?: DateString,
) {
  return bigSteps.map((bigStep, index) => ({
    startDate: index === 0 ? pathStart : bigSteps[index - 1].steps.at(-1)?.dueDate,
    endDate: bigStep.steps.at(-1)?.dueDate,
  }));
}

/** Whole calendar days from one date to another: negative when the other date is earlier. */
export function daysBetween(from: DateString, to: DateString) {
  // Date-only strings are read as UTC, so every day is exactly this long.
  return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}
