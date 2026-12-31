import { BadgeCheck, Eye, Hourglass, Lock } from "lucide-react";
import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { isolated } from "@/components/dashboard/isolated";
import { BigStepLine } from "@/components/learning-path";
import { UserText } from "@/components/user-text";
import { countWaiting, isReturned } from "@/lib/dashboard/progress";
import type { PathState, PathView } from "@/lib/dashboard/types";
import { formatDate, formatNumber } from "@/lib/format";

const stateIcons: Record<PathState, typeof Lock> = {
  private: Lock,
  shared: Eye,
  waiting_approval: Hourglass,
  official: BadgeCheck,
};

// Separate texts, because Arabic words agree with the feminine "shared plan".
function stateKey(path: PathView) {
  return path.kind === "shared_plan"
    ? (`sharedPlanState.${path.state}` as const)
    : (`state.${path.state}` as const);
}

/** A path's state, as an icon and a word. */
export function StateBadge({ path }: { path: PathView }) {
  const t = useTranslations("pathBlock");
  const Icon = stateIcons[path.state];

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-0.5 text-sm font-semibold text-secondary-foreground">
      <Icon aria-hidden className="size-4" />
      {t(`${stateKey(path)}.label`)}
    </span>
  );
}

export function useProgressText() {
  const t = useTranslations("dashboard");
  const locale = useLocale();

  return ({ done, total }: PathView["progress"]) =>
    t("progress", {
      done: formatNumber(done, locale),
      count: total,
      number: formatNumber(total, locale),
    });
}

/** What to do next on a track, in one line. */
export function NextLine({ path, other }: { path: PathView; other?: boolean }) {
  const t = useTranslations("tracks");
  const tNext = useTranslations("nextStep");
  const nextStep = path.steps.find((step) => step.isCurrent);

  return (
    <p className="font-medium">
      {nextStep
        ? t.rich("next", { title: isolated(nextStep.title) })
        : path.progress.done === path.progress.total
          ? t("allDone")
          : tNext(other ? "waitingOther" : "waiting")}
    </p>
  );
}

/** One learning path: what it is, its goal and progress, and its line of big steps. */
export function PathBlock({
  path,
  headingLevel,
  traineeId,
}: {
  path: PathView;
  headingLevel: 1 | 2;
  /** Given when a mentor or the admin is reading: links stay under the trainee's address. */
  traineeId?: string;
}) {
  const t = useTranslations("pathBlock");
  const tLine = useTranslations("learningPath");
  const progressText = useProgressText();
  const locale = useLocale();
  const titleId = useId();
  const { total } = path.progress;
  // A company path and a shared plan are both a trainee's main path; only a self-learning one is a track.
  const isTrack = path.kind === "self_learning";
  const Wrapper = isTrack ? "article" : "section";
  const Heading = `h${headingLevel}` as const;
  const other = traineeId !== undefined;
  const root = other ? `/dashboard/trainees/${traineeId}` : "/dashboard";
  const base = isTrack ? `${root}/tracks/${path.id}` : `${root}/steps`;
  const end = path.bigSteps.at(-1)?.endDate;
  const bigSteps = path.bigSteps.map(({ id, title, status, isCurrent, progress, steps }) => ({
    id,
    title,
    status,
    isCurrent,
    href: `${base}/${id}`,
    progress: tLine("doneOf", {
      done: formatNumber(progress.done, locale),
      total: formatNumber(progress.total, locale),
    }),
    overdue: steps.some((step) => step.isOverdue),
    returned: steps.some(isReturned),
    waiting: other ? countWaiting(steps) : 0,
  }));

  return (
    <Wrapper aria-labelledby={titleId}>
      <p className="text-sm font-semibold text-primary">{t(`kind.${path.kind}`)}</p>
      <Heading
        id={titleId}
        className={
          headingLevel === 1
            ? "mt-1 text-3xl leading-tight font-bold sm:text-4xl sm:leading-tight"
            : "mt-1 text-xl font-semibold"
        }
      >
        <UserText>{path.title}</UserText>
      </Heading>
      {path.goal && (
        <p className="mt-2 max-w-2xl leading-relaxed">
          {t.rich("goal", {
            label: (chunks) => <span className="font-semibold">{chunks}</span>,
            goal: isolated(path.goal),
          })}
        </p>
      )}
      {/* A company path is always official, so it needs no state or audience. */}
      {path.kind !== "company" && (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <StateBadge path={path} />
          <span className="text-sm text-muted-foreground">
            {other
              ? // Nobody else is ever given a private track.
                path.state !== "private" &&
                t(path.kind === "shared_plan" ? `other.sharedPlan.${path.state}` : `other.track.${path.state}`)
              : path.kind === "shared_plan"
                ? t(`sharedPlanState.${path.state}.who`)
                : path.state === "official"
                  ? t("approvedTrack")
                  : t(`state.${path.state}.who`)}
          </span>
        </p>
      )}
      {total > 0 && (
        <p className="mt-2 text-muted-foreground">{progressText(path.progress)}</p>
      )}
      {/* The main path's next step has its own block on the dashboard. */}
      {isTrack && total > 0 && (
        <div className="mt-2">
          <NextLine path={path} other={other} />
        </div>
      )}
      <BigStepLine
        bigSteps={bigSteps}
        labelledBy={titleId}
        other={other}
        start={path.startDate && formatDate(path.startDate, locale)}
        end={end && formatDate(end, locale)}
      />
    </Wrapper>
  );
}
