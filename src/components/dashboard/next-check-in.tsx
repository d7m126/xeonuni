import { useLocale, useTranslations } from "next-intl";
import { Section } from "@/components/dashboard/section";
import { daysBetween } from "@/lib/dashboard/progress";
import type { DateString } from "@/lib/dashboard/types";
import { formatDate, formatNumber } from "@/lib/format";

export function NextCheckIn({
  date,
  today,
  className,
}: {
  date?: DateString;
  today: DateString;
  className?: string;
}) {
  const t = useTranslations("checkIn");
  const locale = useLocale();
  const days = date ? daysBetween(today, date) : 0;
  const count = Math.abs(days);

  return (
    <Section title={t("title")} className={className}>
      {date ? (
        <>
          <p className="mt-2 text-lg font-semibold">
            {days === 0
              ? t("today")
              : t(days < 0 ? "late" : "in", { count, number: formatNumber(count, locale) })}
          </p>
          <p className="text-muted-foreground">{formatDate(date, locale)}</p>
        </>
      ) : (
        <p className="mt-2 text-muted-foreground">{t("none")}</p>
      )}
    </Section>
  );
}
