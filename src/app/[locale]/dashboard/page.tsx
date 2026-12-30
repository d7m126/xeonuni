import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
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
  const { traineeName, path } = await getTraineeDashboard(locale);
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
        {traineeName}
      </h1>

      <section aria-labelledby="path-title" className="mt-8 wrap-anywhere">
        <p className="text-sm font-semibold text-primary">{t("companyPath")}</p>
        <h2 id="path-title" className="mt-1 text-xl font-semibold">
          {path.title}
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
    </>
  );
}
