import { useTranslations } from "next-intl";
import { Section } from "@/components/dashboard/section";
import { UserText } from "@/components/user-text";
import type { Feedback, PathStep } from "@/lib/dashboard/types";

function Quote({ text, name }: { text: string; name: string }) {
  return (
    <figure className="mt-3 border-s-4 border-primary ps-4">
      <blockquote className="text-lg leading-relaxed">
        <p className="whitespace-pre-line">
          <UserText>{text}</UserText>
        </p>
      </blockquote>
      <figcaption className="mt-2 text-sm font-semibold">
        <UserText>{name}</UserText>
      </figcaption>
    </figure>
  );
}

/** The latest feedback and, below it, the hint on the current step when it has one. */
export function LatestFeedback({
  feedback,
  hint,
  stepTitle,
}: {
  feedback?: Feedback;
  hint?: PathStep["hint"];
  /** The step the hint is about: the feedback above may be about another one. */
  stepTitle?: string;
}) {
  const t = useTranslations("feedback");

  return (
    <div className="min-w-0 space-y-8">
      <Section title={t("title")}>
        {feedback ? (
          <Quote text={feedback.comment} name={feedback.mentorName} />
        ) : (
          <p className="mt-2 text-muted-foreground">{t("none")}</p>
        )}
      </Section>
      {hint && (
        <Section title={t("hintTitle")}>
          {stepTitle && (
            <p className="mt-2 font-semibold">
              <UserText>{stepTitle}</UserText>
            </p>
          )}
          <Quote text={hint.text} name={hint.authorName} />
        </Section>
      )}
    </div>
  );
}
