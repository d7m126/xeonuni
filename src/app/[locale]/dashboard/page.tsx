import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { TraineeDashboardView } from "@/components/trainee-dashboard";
import { TraineeList } from "@/components/trainee-list";
import { getTraineeDashboard, getTraineeList } from "@/lib/dashboard/get-trainee-dashboard";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const t = await getTranslations("dashboard");
  // A failed load is left to the page itself.
  const viewer = await getViewer().catch(() => null);
  if (viewer === undefined) return {};
  if (!viewer || viewer.role === "trainee") return { title: t("title") };
  const tList = await getTranslations("trainees");
  return { title: tList(viewer.role === "admin" ? "all" : "mine") };
}

/** A trainee's own dashboard, or the list of trainees for a mentor or the admin. */
export default async function DashboardPage() {
  const viewer = await getViewer();
  if (!viewer) notFound();
  const locale = await getLocale();

  if (viewer.role !== "trainee") {
    const trainees = await getTraineeList(locale, viewer);
    return <TraineeList trainees={trainees} admin={viewer.role === "admin"} />;
  }
  const data = await getTraineeDashboard(locale, viewer);
  if (!data) notFound();
  return <TraineeDashboardView data={data} />;
}
