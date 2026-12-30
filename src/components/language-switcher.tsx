"use client";

import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link, usePathname } from "@/i18n/navigation";
import { localeInfo, routing } from "@/i18n/routing";

export function LanguageSwitcher() {
  const t = useTranslations("language");
  const current = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={t("label")} className="flex gap-2">
      {routing.locales
        .filter((locale) => locale !== current)
        .map((locale) => (
          <Button key={locale} asChild variant="outline">
            <Link
              href={pathname}
              locale={locale}
              lang={locale}
              hrefLang={locale}
              dir={localeInfo[locale].dir}
            >
              <Languages aria-hidden />
              {localeInfo[locale].name}
            </Link>
          </Button>
        ))}
    </nav>
  );
}
