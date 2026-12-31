import { useLocale, useTranslations } from "next-intl";
import { Section } from "@/components/dashboard/section";
import { UserText } from "@/components/user-text";
import type { SkillRating } from "@/lib/dashboard/types";
import { formatNumber } from "@/lib/format";

export function SkillGaps({ skills }: { skills: SkillRating[] }) {
  const t = useTranslations("skillGaps");
  const locale = useLocale();

  return (
    <Section title={t("title")}>
      {skills.length === 0 ? (
        <p className="mt-2 text-muted-foreground">{t("none")}</p>
      ) : (
        <ul className="mt-3 divide-y">
          {skills.map((skill) => (
            <li
              key={skill.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 py-3 first:pt-0"
            >
              <h3 className="font-semibold">
                <UserText>{skill.name}</UserText>
              </h3>
              <p className="text-muted-foreground">
                {t("level", {
                  level: formatNumber(skill.mentorRating, locale),
                  required: formatNumber(skill.requiredLevel, locale),
                })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
