import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { LatestFeedback } from "@/components/dashboard/latest-feedback";
import { NextStep } from "@/components/dashboard/next-step";
import { SkillGaps } from "@/components/dashboard/skill-gaps";
import { Tracks } from "@/components/dashboard/tracks";
import { PathBlock } from "@/components/path-block";
import { getTraineeDashboard } from "@/lib/dashboard/get-trainee-dashboard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

export default async function DashboardPage() {
  // "Today" decides what is overdue, so the page is rendered for each request.
  await connection();
  const locale = await getLocale();
  const { today, traineeName, path, skillGaps, latestFeedback, tracks } =
    await getTraineeDashboard(locale);
  return (
    <>
      <h1 className="wrap-anywhere text-3xl leading-tight font-bold sm:text-4xl sm:leading-tight">
        <bdi>{traineeName}</bdi>
      </h1>

      <div className="mt-8 wrap-anywhere">
        <PathBlock path={path} headingLevel={2} />
      </div>

      <div className="mt-12 grid gap-10 wrap-anywhere">
        <NextStep
          steps={path.steps}
          today={today}
          official={path.state === "official"}
          className="rounded-lg bg-secondary p-5 text-foreground"
        />
        <div className="grid gap-10 border-t pt-8 md:grid-cols-2">
          <LatestFeedback
            feedback={latestFeedback}
            hint={path.steps.find((step) => step.isCurrent)?.hint}
          />
          <SkillGaps skills={skillGaps} />
        </div>
        <Tracks tracks={tracks} className="border-t pt-8" />
      </div>
    </>
  );
}
