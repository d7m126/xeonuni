import Image from "next/image";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/components/language-switcher";
import { brand } from "@/config/brand";
import { Link } from "@/i18n/navigation";

/** `viewAs` is the "view as" menu, on the pages that have one. */
export function SiteHeader({ viewAs }: { viewAs?: React.ReactNode }) {
  const t = useTranslations("app");

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="me-auto flex min-h-11 items-center gap-3 rounded-md text-lg font-semibold focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          <Image src={brand.logoSrc} alt="" width={40} height={40} unoptimized />
          {t("name")}
        </Link>
        <LanguageSwitcher />
        {viewAs}
      </div>
    </header>
  );
}
