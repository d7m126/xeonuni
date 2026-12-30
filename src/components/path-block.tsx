import { BadgeCheck, Eye, Hourglass, Lock } from "lucide-react";
import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { isolated } from "@/components/dashboard/isolated";
import { LearningPath } from "@/components/learning-path";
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
export function NextLine({ path }: { path: PathView }) {
  const t = useTranslations("tracks");
  const tNext = useTranslations("nextStep");
  const nextStep = path.steps.find((step) => step.isCurrent);

  return (
    <p className="font-medium">
      {nextStep
        ? t.rich("next", { title: isolated(nextStep.title) })
        : path.progress.done === path.progress.total
          ? t("allDone")
          : tNext("waiting")}
    </p>
  );
}

/** One learning path: what it is, its state, who can see it and its line of steps. */
export function PathBlock({ path, headingLevel }: { path: PathView; headingLevel: 1 | 2 }) {
  const t = useTranslations("pathBlock");
  const tDashboard = useTranslations("dashboard");
  const progressText = useProgressText();
  const locale = useLocale();
  const titleId = useId();
  const { total } = path.progress;
  // A company path and a shared plan are both a trainee's main path; only a self-learning one is a track.
  const isTrack = path.kind === "self_learning";
  const Wrapper = isTrack ? "article" : "section";
  const Heading = `h${headingLevel}` as const;
  // Dates become text here, so the browser never formats them differently from the server.
  const steps = path.steps.map(({ dueDate, returned, ...step }) => ({
    ...step,
    due: dueDate && formatDate(dueDate, locale),
    returned: returned && { ...returned, date: formatDate(returned.date, locale) },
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
        <bdi>{path.title}</bdi>
      </Heading>
      {path.goal && (
        <p className="mt-1 max-w-2xl leading-relaxed text-muted-foreground">
          <bdi>{path.goal}</bdi>
        </p>
      )}
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <StateBadge path={path} />
        <span className="text-sm text-muted-foreground">
          {isTrack && path.state === "official"
            ? t("approvedTrack")
            : t(`${stateKey(path)}.who`)}
        </span>
      </p>
      {(path.weeks !== undefined || total > 0) && (
        <ul className="mt-2 flex flex-wrap gap-x-6 text-muted-foreground">
          {path.weeks !== undefined && (
            <li>
              {tDashboard("weeks", { count: path.weeks, number: formatNumber(path.weeks, locale) })}
            </li>
          )}
          {total > 0 && <li>{progressText(path.progress)}</li>}
        </ul>
      )}
      {/* The main path's next step has its own block on the dashboard. */}
      {isTrack && total > 0 && (
        <div className="mt-2">
          <NextLine path={path} />
        </div>
      )}
      <LearningPath
        steps={steps}
        labelledBy={titleId}
        official={path.state === "official"}
        openFallback={!isTrack}
        headingLevel={headingLevel === 1 ? 2 : 3}
      />
    </Wrapper>
  );
}
