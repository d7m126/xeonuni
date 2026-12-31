import type { ReactNode } from "react";
import { LatestFeedback } from "@/components/dashboard/latest-feedback";
import { NextStep } from "@/components/dashboard/next-step";
import { SkillGaps } from "@/components/dashboard/skill-gaps";
import { getStepToDo } from "@/lib/dashboard/progress";
import type { DateString, Feedback, PathStep, SkillRating } from "@/lib/dashboard/types";

/** The sections under a line, for the whole path or for one big step. */
export function StepSections({
  steps,
  today,
  official,
  feedback,
  skillGaps,
  inBigStep,
  other,
  children,
}: {
  steps: PathStep[];
  today: DateString;
  official: boolean;
  feedback?: Feedback;
  skillGaps: SkillRating[];
  /** A big step leaves out what it has nothing for. */
  inBigStep?: boolean;
  /** A mentor or the admin is reading about the trainee, so the texts do not say "you". */
  other?: boolean;
  children?: ReactNode;
}) {
  const current = getStepToDo(steps);
  const showFeedback = !inBigStep || feedback !== undefined || current?.hint !== undefined;
  const showSkills = !inBigStep || skillGaps.length > 0;

  return (
    <div className="mt-12 grid gap-10 wrap-anywhere">
      <NextStep
        steps={steps}
        today={today}
        official={official}
        inBigStep={inBigStep}
        other={other}
        className="rounded-lg bg-secondary p-5 text-foreground"
      />
      {(showFeedback || showSkills) && (
        <div className="grid gap-10 border-t pt-8 md:grid-cols-2">
          {showFeedback && (
            <LatestFeedback feedback={feedback} hint={current?.hint} stepTitle={current?.title} />
          )}
          {showSkills && <SkillGaps skills={skillGaps} />}
        </div>
      )}
      {children}
    </div>
  );
}
