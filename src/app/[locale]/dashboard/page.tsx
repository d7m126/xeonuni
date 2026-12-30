import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { LatestFeedback } from "@/components/dashboard/latest-feedback";
import { NextCheckIn } from "@/components/dashboard/next-check-in";
import { NextStep } from "@/components/dashboard/next-step";
import { SkillGaps } from "@/components/dashboard/skill-gaps";
import { Tracks } from "@/components/dashboard/tracks";
import { LearningPath } from "@/components/learning-path";
import { getTraineeDashboard } from "@/lib/dashboard/get-trainee-dashboard";
import { formatDate, formatNumber } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

export default async function DashboardPage() {
  // "Today" decides what is overdue, so the page is rendered for each request.
  await connection();
  const locale = await getLocale();
  const t = await getTranslations("dashboard");
  const { today, traineeName, path, skillGaps, nextCheckIn, latestFeedback, tracks } =
    await getTraineeDashboard(locale);
  const done = path.steps.filter((step) => step.status === "done").length;
  const total = path.steps.length;
  // Dates become text here, so the browser never formats them differently from the server.
  const steps = path.steps.map(({ dueDate, returned, ...step }) => ({
    ...step,
    due: formatDate(dueDate, locale),
    returned: returned && { ...returned, date: formatDate(returned.date, locale) },
  }));

  return (
    <>
      <h1 className="wrap-anywhere text-3xl leading-tight font-bold sm:text-4xl sm:leading-tight">
        <bdi>{traineeName}</bdi>
      </h1>

      <section aria-labelledby="path-title" className="mt-8 wrap-anywhere">
        <p className="text-sm font-semibold text-primary">{t("companyPath")}</p>
        <h2 id="path-title" className="mt-1 text-xl font-semibold">
          <bdi>{path.title}</bdi>
        </h2>
        <ul className="mt-1 flex flex-wrap gap-x-6 text-muted-foreground">
          <li>{t("weeks", { count: path.weeks, number: formatNumber(path.weeks, locale) })}</li>
          {total > 0 && (
            <li>
              {t("progress", {
                done: formatNumber(done, locale),
                count: total,
                number: formatNumber(total, locale),
              })}
            </li>
          )}
        </ul>
        <LearningPath steps={steps} labelledBy="path-title" />
      </section>

      <div className="mt-12 grid gap-x-10 gap-y-10 wrap-anywhere lg:grid-cols-3">
        <NextStep
          steps={path.steps}
          today={today}
          className="rounded-lg bg-secondary p-5 text-foreground lg:col-span-2"
        />
        <NextCheckIn date={nextCheckIn} today={today} className="lg:py-5" />
        <div className="grid gap-10 border-t pt-8 md:grid-cols-2 lg:col-span-3">
          <LatestFeedback feedback={latestFeedback} />
          <SkillGaps skills={skillGaps} />
        </div>
        <Tracks tracks={tracks} className="border-t pt-8 lg:col-span-3" />
      </div>
    </>
  );
}
