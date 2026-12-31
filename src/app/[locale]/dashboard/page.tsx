import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { StepSections } from "@/components/dashboard/step-sections";
import { Tracks } from "@/components/dashboard/tracks";
import { PathBlock } from "@/components/path-block";
import { UserText } from "@/components/user-text";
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
        <UserText>{traineeName}</UserText>
      </h1>

      <div className="mt-8 wrap-anywhere">
        <PathBlock path={path} headingLevel={2} />
      </div>

      <StepSections
        steps={path.steps}
        today={today}
        official={path.state === "official"}
        feedback={latestFeedback}
        skillGaps={skillGaps}
      >
        <Tracks tracks={tracks} className="border-t pt-8" />
      </StepSections>
    </>
  );
}
