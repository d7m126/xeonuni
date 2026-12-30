import { ClipboardCheck, Route, Settings2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

const roles = [
  { key: "trainee", Icon: Route },
  { key: "mentor", Icon: ClipboardCheck },
  { key: "admin", Icon: Settings2 },
] as const;

export default function HomePage() {
  const t = useTranslations("home");

  return (
    <>
      <h1 className="max-w-2xl text-3xl leading-tight font-bold text-balance sm:text-4xl sm:leading-tight">
        {t("title")}
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
        {t("intro")}
      </p>
      <Button asChild className="mt-6">
        <Link href="/dashboard">{t("dashboardLink")}</Link>
      </Button>

      <h2 className="mt-12 text-xl font-semibold">{t("rolesTitle")}</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-3">
        {roles.map(({ key, Icon }) => (
          <li key={key} className="rounded-lg border bg-card p-5 text-card-foreground">
            <span className="flex size-10 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
              <Icon aria-hidden className="size-5" />
            </span>
            <h3 className="mt-4 font-semibold">{t(`roles.${key}.name`)}</h3>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              {t(`roles.${key}.description`)}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
