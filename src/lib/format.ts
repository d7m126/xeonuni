import type { Locale } from "@/i18n/routing";

// The Gregorian calendar and the digits 1, 2, 3 in every language, Arabic included.
const formatLocales: Record<Locale, string> = {
  en: "en-GB",
  ar: "ar-u-ca-gregory-nu-latn",
};

/** A "YYYY-MM-DD" calendar date as text. UTC on both sides keeps the day from shifting. */
export function formatDate(date: string, locale: Locale) {
  return new Intl.DateTimeFormat(formatLocales[locale], {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function formatNumber(value: number, locale: Locale) {
  return new Intl.NumberFormat(formatLocales[locale]).format(value);
}
