import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BackLink } from "@/components/back-link";
import { TraineeDashboardView } from "@/components/trainee-dashboard";
import { getTraineeDashboard } from "@/lib/dashboard/get-trainee-dashboard";
import { getViewerFor } from "@/lib/viewer";

type Props = PageProps<"/[locale]/dashboard/trainees/[traineeId]">;

async function load({ params }: Props) {
  const { traineeId } = await params;
  const viewer = await getViewerFor(traineeId);
  const data = viewer && (await getTraineeDashboard(await getLocale(), viewer, traineeId));
  return data && { data, traineeId, admin: viewer.role === "admin" };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  await connection();
  // A failed load is left to the page itself.
  const loaded = await load(props).catch(() => undefined);
  return loaded ? { title: loaded.data.traineeName } : {};
}

export default async function TraineePage(props: Props) {
  const loaded = await load(props);
  if (!loaded) notFound();
  const t = await getTranslations("trainees");

  return (
    <>
      <BackLink href="/dashboard">{t(loaded.admin ? "backAll" : "backMine")}</BackLink>
      <TraineeDashboardView data={loaded.data} traineeId={loaded.traineeId} />
    </>
  );
}
