"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  const t = useTranslations("error");

  return (
    <div role="alert">
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <p className="mt-4 text-lg text-muted-foreground">{t("description")}</p>
      {/* `retry` fetches the page again; `reset` would only redraw the same failed result. */}
      <Button onClick={() => retry()} className="mt-8">
        {t("retry")}
      </Button>
    </div>
  );
}
