import { Fragment } from "react";
import { useLocale, useTranslations } from "next-intl";
import { UserText } from "@/components/user-text";
import type { Viewers } from "@/lib/dashboard/types";

/** Tells the trainee who can read their dashboard. Closed until they ask. */
export function WhoCanSee({ mentors, admins }: Viewers) {
  const t = useTranslations("whoCanSee");
  const locale = useLocale();
  const list = (names: string[]) =>
    new Intl.ListFormat(locale).formatToParts(names).map((part, index) => (
      <Fragment key={index}>
        {part.type === "element" ? <UserText>{part.value}</UserText> : part.value}
      </Fragment>
    ));

  return (
    <details className="group mt-1 wrap-anywhere">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-sm font-medium text-primary focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden [&::-webkit-details-marker]:hidden">
        <span className="underline underline-offset-4">{t("title")}</span>
        <span aria-hidden className="text-xs group-open:rotate-180">
          ▼
        </span>
      </summary>
      <div className="max-w-md rounded-lg border bg-card px-4 py-3.5 leading-7 text-card-foreground">
        {mentors.length > 0 ? (
          <p>
            <span className="font-semibold">{t("mentors", { count: mentors.length })}</span>{" "}
            {list(mentors)}
          </p>
        ) : (
          <p>{t("noMentor")}</p>
        )}
        {admins.length > 0 && (
          <p>
            <span className="font-semibold">{t("admins", { count: admins.length })}</span>{" "}
            {list(admins)}
          </p>
        )}
        <p className="text-muted-foreground">{t("private")}</p>
      </div>
    </details>
  );
}
