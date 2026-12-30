import { useLocale } from "next-intl";
import { localeInfo } from "@/i18n/routing";

/**
 * A person's own words, kept in their own direction. When they are not in the page's language they
 * are marked with theirs, so screen readers pronounce them properly.
 */
export function UserText({ children }: { children: string }) {
  const locale = useLocale();
  // Words are split at spaces, so that a link or a name like Node.js counts once.
  const words = children.split(/\s+/);
  const arabic = words.filter((word) => /(?=\p{L})\p{Script=Arabic}/u.test(word)).length;
  const latin = words.filter(
    (word) => /\p{Script=Latin}/u.test(word) && !/(?=\p{L})\p{Script=Arabic}/u.test(word),
  ).length;
  const startsInArabic = /^\P{L}*\p{Script=Arabic}/u.test(children);
  // shortcut: a text that starts in Arabic, or has no fewer Arabic than Latin words, is Arabic (which
  // often names English tools); store the language with the text if a third one is added.
  const language = startsInArabic || (arabic && arabic >= latin) ? "ar" : latin ? "en" : undefined;

  return (
    <bdi
      lang={language === locale ? undefined : language}
      // <bdi> takes its direction from the first letter, which misleads here.
      dir={language === "ar" && !startsInArabic ? localeInfo.ar.dir : undefined}
    >
      {children}
    </bdi>
  );
}
