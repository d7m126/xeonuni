import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BackLink } from "@/components/back-link";
import { PathBlock } from "@/components/path-block";
import { getTrack } from "@/lib/dashboard/get-trainee-dashboard";

type Props = PageProps<"/[locale]/dashboard/tracks/[trackId]">;

async function loadTrack({ params }: Props) {
  const { trackId } = await params;
  return getTrack(await getLocale(), trackId);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const track = await loadTrack(props).catch(() => undefined);
  // A failed load is left to the page itself; the tab then keeps the app's name.
  // An explicit "title: undefined" would leave the not-found page without a title.
  return track ? { title: track.title } : {};
}

export default async function TrackPage(props: Props) {
  // "Today" decides what is overdue, so the page is rendered for each request.
  await connection();
  const track = await loadTrack(props);
  if (!track) notFound();
  const t = await getTranslations("tracks");

  return (
    <div className="wrap-anywhere">
      <BackLink href="/dashboard">{t("back")}</BackLink>
      <PathBlock path={track} headingLevel={1} />
    </div>
  );
}
