import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PathBlock } from "@/components/path-block";
import { Link } from "@/i18n/navigation";
import { getTrack } from "@/lib/dashboard/get-trainee-dashboard";

type Props = PageProps<"/[locale]/dashboard/tracks/[trackId]">;

async function loadTrack({ params }: Props) {
  const { trackId } = await params;
  return getTrack(await getLocale(), trackId);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const track = await loadTrack(props);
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
      <Link
        href="/dashboard"
        className="mb-6 inline-flex min-h-11 items-center gap-1.5 rounded-sm font-semibold text-primary underline underline-offset-4 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden"
      >
        <ArrowLeft aria-hidden className="size-4 shrink-0 rtl:-scale-x-100" />
        {t("back")}
      </Link>
      <PathBlock path={track} headingLevel={1} />
    </div>
  );
}
