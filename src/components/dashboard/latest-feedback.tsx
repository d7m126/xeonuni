import { useLocale, useTranslations } from "next-intl";
import { isolated } from "@/components/dashboard/isolated";
import { Section } from "@/components/dashboard/section";
import type { Feedback } from "@/lib/dashboard/types";
import { formatDate } from "@/lib/format";

export function LatestFeedback({ feedback }: { feedback?: Feedback }) {
  const t = useTranslations("feedback");
  const locale = useLocale();

  return (
    <Section title={t("title")}>
      {feedback ? (
        <figure className="mt-3 border-s-4 border-primary ps-4">
          <blockquote className="text-lg leading-relaxed">
            <p className="whitespace-pre-line">
              <bdi>{feedback.comment}</bdi>
            </p>
          </blockquote>
          <figcaption className="mt-2 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">
              <bdi>{feedback.mentorName}</bdi>
            </p>
            <p>{formatDate(feedback.date, locale)}</p>
            {feedback.stepTitle && (
              <p>{t.rich("onStep", { title: isolated(feedback.stepTitle) })}</p>
            )}
          </figcaption>
        </figure>
      ) : (
        <p className="mt-2 text-muted-foreground">{t("none")}</p>
      )}
    </Section>
  );
}
