import type { Metadata } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { brand } from "@/config/brand";
import { localeInfo, routing } from "@/i18n/routing";
import "../globals.css";

// One font family that covers both Latin and Arabic letters.
const appFont = IBM_Plex_Sans_Arabic({
  variable: "--font-app",
  subsets: ["latin", "arabic"],
  weight: ["400", "500", "600", "700"],
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return {
    title: { default: t("name"), template: `%s | ${t("name")}` },
    description: t("description"),
    icons: brand.logoSrc,
  };
}

export default async function LocaleLayout({
  children,
  params,
  viewAs,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations("app");

  return (
    <html
      lang={locale}
      dir={localeInfo[locale].dir}
      className={`${appFont.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
          >
            {t("skipToContent")}
          </a>
          <SiteHeader viewAs={viewAs} />
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 outline-none sm:px-6 sm:py-16"
          >
            {children}
          </main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
