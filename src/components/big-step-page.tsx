import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BackLink } from "@/components/back-link";
import { isolated } from "@/components/dashboard/isolated";
import { StepSections } from "@/components/dashboard/step-sections";
import { LearningPath } from "@/components/learning-path";
import { UserText } from "@/components/user-text";
import { useProgressText } from "@/components/path-block";
import type { getBigStep } from "@/lib/dashboard/get-trainee-dashboard";
import { formatDate } from "@/lib/format";

type Data = NonNullable<Awaited<ReturnType<typeof getBigStep>>>;
type Props = Omit<Data, "actor" | "traineeName"> & {
  actor?: Data["actor"];
  traineeName?: string;
  /** Given when a mentor or the admin is reading: links stay under the trainee's address. */
  traineeId?: string;
};

/** One big step's own page: its line of steps and the sections that belong to it. */
export function BigStepPage(props: Props) {
  const { today, path, bigStep, latestFeedback, skillGaps, traineeId, actor, traineeName } = props;
  const other = traineeId !== undefined;
  const root = other ? `/dashboard/trainees/${traineeId}` : "/dashboard";
  const t = useTranslations("pathBlock");
  const progressText = useProgressText();
  const locale = useLocale();
  const titleId = useId();
  const official = path.state === "official";
  // Dates become text here, so the browser never formats them differently from the server.
  const dated = <T extends { date: string }>(value?: T) =>
    value && { ...value, date: formatDate(value.date, locale) };
  const steps = bigStep.steps.map(
    ({ dueDate, returned, submission, approval, completed, ...step }) => ({
      ...step,
      due: dueDate && formatDate(dueDate, locale),
      returned: dated(returned),
      submission: dated(submission),
      approval: dated(approval),
      completed: completed && formatDate(completed, locale),
    }),
  );

  return (
    <div className="wrap-anywhere">
      <BackLink href={path.kind === "self_learning" ? `${root}/tracks/${path.id}` : root}>
        {t.rich("backTo", { title: isolated(path.title) })}
      </BackLink>
      <section aria-labelledby={titleId}>
        <p className="text-sm font-semibold text-primary">{t("bigStep")}</p>
        <h1
          id={titleId}
          className="mt-1 text-3xl leading-tight font-bold sm:text-4xl sm:leading-tight"
        >
          <UserText>{bigStep.title}</UserText>
        </h1>
        <p className="mt-2 text-muted-foreground">{progressText(bigStep.progress)}</p>
        <LearningPath
          steps={steps}
          labelledBy={titleId}
          official={official}
          other={other}
          actor={actor}
          traineeName={traineeName}
          start={bigStep.startDate && formatDate(bigStep.startDate, locale)}
        />
      </section>
      <StepSections
        steps={bigStep.steps}
        today={today}
        official={official}
        feedback={latestFeedback}
        skillGaps={skillGaps}
        inBigStep
        other={other}
      />
    </div>
  );
}
