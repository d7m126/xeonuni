import { useTranslations } from "next-intl";
import { Section } from "@/components/dashboard/section";
import { StepFlags } from "@/components/learning-path";
import { NextLine, StateBadge, useProgressText } from "@/components/path-block";
import { Link } from "@/i18n/navigation";
import { isReturned } from "@/lib/dashboard/progress";
import type { PathView } from "@/lib/dashboard/types";

function TrackRow({ track }: { track: PathView }) {
  const tPath = useTranslations("learningPath");
  const progressText = useProgressText();

  return (
    <li className="relative flex min-h-11 min-w-0 flex-col items-start gap-1.5 rounded-lg border bg-card p-4 text-card-foreground hover:bg-muted">
      <h3 className="text-lg font-semibold">
        {/* The link's ::after covers the row, so the whole row opens the track. */}
        <Link
          href={`/dashboard/tracks/${track.id}`}
          className="text-primary underline underline-offset-4 after:absolute after:inset-0 focus-visible:outline-hidden after:rounded-lg focus-visible:after:ring-[3px] focus-visible:after:ring-ring focus-visible:after:ring-inset"
        >
          <bdi>{track.title}</bdi>
        </Link>
      </h3>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <StateBadge path={track} />
        <StepFlags
          wholeTrack
          overdue={track.steps.some((step) => step.isOverdue)}
          returned={track.steps.some(isReturned)}
          className="gap-3 empty:hidden"
        />
      </div>
      {track.progress.total > 0 ? (
        <>
          <p className="text-muted-foreground">{progressText(track.progress)}</p>
          <NextLine path={track} />
        </>
      ) : (
        <p>{tPath("empty")}</p>
      )}
    </li>
  );
}

/** The trainee's own tracks, kept apart from the company path. Each one has its own page. */
export function Tracks({ tracks, className }: { tracks: PathView[]; className?: string }) {
  const t = useTranslations("tracks");

  return (
    <Section title={t("title")} className={className}>
      <p className="mt-1 text-muted-foreground">{t("intro")}</p>
      {tracks.length === 0 ? (
        <p className="mt-4">{t("none")}</p>
      ) : (
        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,14.375rem),1fr))] gap-4">
          {tracks.map((track) => (
            <TrackRow key={track.id} track={track} />
          ))}
        </ul>
      )}
    </Section>
  );
}
