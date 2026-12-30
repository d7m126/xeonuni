import { TriangleAlert, Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { isolated } from "@/components/dashboard/isolated";
import { Section } from "@/components/dashboard/section";
import { daysBetween, isReturned } from "@/lib/dashboard/progress";
import type { DateString, PathStep } from "@/lib/dashboard/types";
import { formatDate, formatNumber } from "@/lib/format";

/** What the trainee should do now. The path above has the step's full details. */
export function NextStep({
  steps,
  today,
  official,
  className,
}: {
  steps: PathStep[];
  today: DateString;
  /** An unofficial path has only a target date: nothing on it is ever late. */
  official: boolean;
  className?: string;
}) {
  const t = useTranslations("nextStep");
  const tPath = useTranslations("learningPath");
  const locale = useLocale();
  const current = steps.find((step) => step.isCurrent);
  const returned = steps.filter(isReturned);
  const days = current?.dueDate ? daysBetween(today, current.dueDate) : 0;
  const count = Math.abs(days);

  return (
    <Section title={t("title")} className={className}>
      {current ? (
        <>
          <p className="mt-2 text-2xl leading-snug font-bold"><bdi>{current.title}</bdi></p>
          {current.dueDate && official && (
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              {current.isOverdue && (
                <span className="inline-flex items-center gap-1 font-semibold text-destructive">
                  <TriangleAlert aria-hidden className="size-4" />
                  {tPath("overdue")}
                </span>
              )}
              <span className="font-semibold">
                {days === 0
                  ? t("today")
                  : t(days < 0 ? "late" : "dueIn", { count, number: formatNumber(count, locale) })}
              </span>
              <span className="text-muted-foreground">
                {t("dueDate", { date: formatDate(current.dueDate, locale) })}
              </span>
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
              ? t("allDone")
              : t("waiting")}
        </p>
      )}
      {returned.map((step) => (
        <p key={step.id} className="mt-3 flex gap-2">
          <Undo2 aria-hidden className="mt-1 size-4 shrink-0 rtl:-scale-x-100" />
          <span>
            {step.isCurrent
              ? t("returnedCurrent")
              : t.rich("returned", { title: isolated(step.title) })}
          </span>
        </p>
      ))}
    </Section>
  );
}
