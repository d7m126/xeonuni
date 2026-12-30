import { Eye, Lock } from "lucide-react";
import { useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { isolated } from "@/components/dashboard/isolated";
import { Section } from "@/components/dashboard/section";
import type { Track } from "@/lib/dashboard/types";
import { formatDate, formatNumber } from "@/lib/format";

function TrackCard({ track }: { track: Track }) {
  const t = useTranslations("tracks");
  const tDashboard = useTranslations("dashboard");
  const tPath = useTranslations("learningPath");
  const locale = useLocale();
  const nameId = useId();
  const { done, total } = track.progress;
  const progress = tDashboard("progress", {
    done: formatNumber(done, locale),
    count: total,
    number: formatNumber(total, locale),
  });
  const Icon = track.isPublic ? Eye : Lock;
  const visibility = track.isPublic ? "public" : "private";

  return (
    <li className="flex min-w-0 flex-col rounded-lg border bg-card p-5 text-card-foreground">
      <h3 id={nameId} className="text-lg font-semibold">
        <bdi>{track.name}</bdi>
      </h3>
      <p className="mt-1 leading-relaxed text-muted-foreground">
        <bdi>{track.goal}</bdi>
      </p>

      {total > 0 ? (
        <>
          <p className="mt-4 text-sm font-medium">{progress}</p>
          <div
            role="progressbar"
            aria-labelledby={nameId}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            aria-valuetext={progress}
            className="mt-1 h-2.5 overflow-hidden rounded-full border border-input bg-muted"
          >
            <div
              className="h-full bg-primary forced-colors:bg-[CanvasText]"
              style={{ width: `${(done / total) * 100}%` }}
            />
          </div>
          <p className="mt-3">
            {track.nextStep ? t.rich("next", { title: isolated(track.nextStep.title) }) : t("allDone")}
          </p>
          {track.nextStep?.targetDate && (
            <p className="text-sm text-muted-foreground">
              {t("target", { date: formatDate(track.nextStep.targetDate, locale) })}
            </p>
          )}
        </>
      ) : (
        <p className="mt-4">{tPath("empty")}</p>
      )}

      <div className="mt-auto pt-4">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-0.5 text-sm font-semibold text-secondary-foreground">
          <Icon aria-hidden className="size-4" />
          {t(`${visibility}.label`)}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{t(`${visibility}.who`)}</p>
      </div>
    </li>
  );
}

/** The trainee's own tracks, kept apart from the company path. */
export function Tracks({ tracks, className }: { tracks: Track[]; className?: string }) {
  const t = useTranslations("tracks");

  return (
    <Section title={t("title")} className={className}>
      <p className="mt-1 text-muted-foreground">{t("intro")}</p>
      {tracks.length === 0 ? (
        <p className="mt-4">{t("none")}</p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tracks.map((track) => (
            <TrackCard key={track.id} track={track} />
          ))}
        </ul>
      )}
    </Section>
  );
}
