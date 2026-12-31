import { useTranslations } from "next-intl";
import { StepSections } from "@/components/dashboard/step-sections";
import { Tracks } from "@/components/dashboard/tracks";
import { WhoCanSee } from "@/components/dashboard/who-can-see";
import { PathBlock } from "@/components/path-block";
import { UserText } from "@/components/user-text";
import type { TraineeDashboard } from "@/lib/dashboard/types";

/** A trainee's dashboard. `traineeId` is given when a mentor or the admin is reading it. */
export function TraineeDashboardView({
  data: { today, traineeName, path, skillGaps, latestFeedback, tracks, viewers },
  traineeId,
}: {
  data: TraineeDashboard;
  traineeId?: string;
}) {
  const t = useTranslations("dashboard");

  return (
    <>
      <h1 className="wrap-anywhere text-3xl leading-tight font-bold sm:text-4xl sm:leading-tight">
        <UserText>{traineeName}</UserText>
      </h1>
      {viewers && <WhoCanSee {...viewers} />}

      <div className="mt-8 wrap-anywhere">
        {path ? (
          <PathBlock path={path} headingLevel={2} traineeId={traineeId} />
        ) : (
          <p>{t("noPath")}</p>
        )}
      </div>

      <StepSections
        steps={path?.steps ?? []}
        today={today}
        official={path?.state === "official"}
        feedback={latestFeedback}
        skillGaps={skillGaps}
        other={traineeId !== undefined}
      >
        <Tracks tracks={tracks} traineeId={traineeId} className="border-t pt-8" />
      </StepSections>
    </>
  );
}
