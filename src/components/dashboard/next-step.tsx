import { TriangleAlert, Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { isolated } from "@/components/dashboard/isolated";
import { Section } from "@/components/dashboard/section";
import { UserText } from "@/components/user-text";
import { daysBetween, getStepToDo, isReturned } from "@/lib/dashboard/progress";
import type { DateString, PathStep } from "@/lib/dashboard/types";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What the trainee should do now. The path above has the step's full details. */
export function NextStep({
  steps,
  today,
  official,
  inBigStep,
  other,
  className,
}: {
  steps: PathStep[];
  today: DateString;
  /** An unofficial path has only a target date: nothing on it is ever late. */
  official: boolean;
  /** The steps are one big step's, not the whole path's. */
  inBigStep?: boolean;
  /** Someone else is reading about the trainee. */
  other?: boolean;
  className?: string;
}) {
  const t = useTranslations("nextStep");
  const tPath = useTranslations("learningPath");
  const locale = useLocale();
  const current = getStepToDo(steps);
  const returned = steps.filter(isReturned);
  const days = current?.dueDate ? daysBetween(today, current.dueDate) : 0;
  const count = Math.abs(days);

  return (
    <Section title={t(other ? "titleOther" : "title")} className={className}>
      {current ? (
        <>
          <p className="mt-2 text-2xl leading-snug font-bold"><UserText>{current.title}</UserText></p>
          {current.dueDate && official && (
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold">
              <span
                className={cn("inline-flex items-center gap-1", current.isOverdue && "text-destructive")}
              >
                {current.isOverdue && <TriangleAlert aria-hidden className="size-4" />}
                {days === 0
                  ? t("today")
                  : t(days < 0 ? "late" : "dueIn", { count, number: formatNumber(count, locale) })}
              </span>
              <span>{t("dueDate", { date: formatDate(current.dueDate, locale) })}</span>
            </p>
          )}
          {current.dueDate && !official && (
            <p className="mt-3 text-muted-foreground">
              {t("targetDate", { date: formatDate(current.dueDate, locale) })}
            </p>
          )}
        </>
      ) : (
        <p className="mt-2">
          {steps.length === 0
            ? tPath("empty")
            : steps.every((step) => step.status === "done")
              ? t(other ? "allDoneOther" : "allDone")
              : inBigStep
                ? t(other ? "waitingBigStepOther" : "waitingBigStep")
                : t(other ? "waitingOther" : "waiting")}
        </p>
      )}
      {returned.map((step) => (
        <p key={step.id} className="mt-3 flex gap-2">
          <Undo2 aria-hidden className="mt-1 size-4 shrink-0 rtl:-scale-x-100" />
          <span>
            {step === current
              ? t(other ? "returnedCurrentOther" : "returnedCurrent")
              : t.rich(other ? "returnedOther" : "returned", { title: isolated(step.title) })}
          </span>
        </p>
      ))}
    </Section>
  );
}
