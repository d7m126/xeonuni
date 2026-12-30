import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { LatestFeedback } from "@/components/dashboard/latest-feedback";
import { NextCheckIn } from "@/components/dashboard/next-check-in";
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
  const { today, traineeName, path, skillGaps, nextCheckIn, latestFeedback, tracks } =
    await getTraineeDashboard(locale);
  return (
    <>
      <h1 className="wrap-anywhere text-3xl leading-tight font-bold sm:text-4xl sm:leading-tight">
        <bdi>{traineeName}</bdi>
      </h1>

      <div className="mt-8 wrap-anywhere">
        <PathBlock path={path} headingLevel={2} />
      </div>

      <div className="mt-12 grid gap-x-10 gap-y-10 wrap-anywhere lg:grid-cols-3">
        <NextStep
          steps={path.steps}
          today={today}
          official={path.state === "official"}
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
