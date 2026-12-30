import { useLocale, useTranslations } from "next-intl";
import { Section } from "@/components/dashboard/section";
import type { SkillRating } from "@/lib/dashboard/types";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const levels = [1, 2, 3, 4, 5];
const ratings = ["requiredLevel", "mentorRating", "selfRating"] as const;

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
            <li key={skill.id} className="py-3 first:pt-0">
              <h3 className="font-semibold">
                <bdi>{skill.name}</bdi>
              </h3>
              <dl className="mt-1 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 text-sm">
                {ratings.map((rating) => (
                  <div key={rating} className="col-span-3 grid grid-cols-subgrid items-center">
                    <dt className="text-muted-foreground">{t(rating)}</dt>
                    <dd aria-hidden className="flex gap-1">
                      {levels.map((level) => (
                        <span
                          key={level}
                          className={cn(
                            "h-2 w-4 rounded-sm border",
                            level <= skill[rating]
                              ? "border-primary bg-primary forced-colors:bg-[CanvasText]"
                              : "border-input",
                          )}
                        />
                      ))}
                    </dd>
                    <dd className="font-medium">
                      {t("level", {
                        value: formatNumber(skill[rating], locale),
                        max: formatNumber(levels.length, locale),
                      })}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
