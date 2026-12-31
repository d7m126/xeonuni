import { useTranslations } from "next-intl";
import { StepFlags } from "@/components/learning-path";
import { useProgressText } from "@/components/path-block";
import { UserText } from "@/components/user-text";
import { Link } from "@/i18n/navigation";
import type { TraineeSummary } from "@/lib/dashboard/types";

/** The trainees a mentor or the admin may read. */
export function TraineeList({ trainees, admin }: { trainees: TraineeSummary[]; admin: boolean }) {
  const t = useTranslations("trainees");
  const progressText = useProgressText();

  return (
    <div className="wrap-anywhere">
      <h1 className="text-3xl leading-tight font-bold sm:text-4xl sm:leading-tight">
        {t(admin ? "all" : "mine")}
      </h1>
      {trainees.length === 0 ? (
        <p className="mt-6">{t(admin ? "noneAll" : "noneMine")}</p>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-4">
          {trainees.map(({ id, name, path, waiting }) => (
            <li
              key={id}
              className="relative flex min-w-0 flex-col items-start gap-1.5 rounded-lg border bg-card p-4 text-card-foreground hover:bg-muted"
            >
              <h2 className="text-lg font-semibold">
                {/* The link's ::after covers the card, so the whole card opens the trainee. */}
                <Link
                  href={`/dashboard/trainees/${id}`}
                  className="text-primary underline underline-offset-4 after:absolute after:inset-0 after:rounded-lg focus-visible:outline-hidden focus-visible:after:ring-[3px] focus-visible:after:ring-ring focus-visible:after:ring-inset"
                >
                  <UserText>{name}</UserText>
                </Link>
              </h2>
              {path ? (
                <>
                  <p>
                    <UserText>{path.title}</UserText>
                  </p>
                  <p className="text-muted-foreground">{progressText(path.progress)}</p>
                </>
              ) : (
                <p className="text-muted-foreground">{t("noPath")}</p>
              )}
              <StepFlags overdue={false} returned={false} waiting={waiting} className="text-sm empty:hidden" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
