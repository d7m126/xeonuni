// The pages about one trainee. Their own addresses pass no `traineeId`; a mentor or the admin
// reads the same pages under /dashboard/trainees/[traineeId].
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BackLink } from "@/components/back-link";
import { BigStepPage } from "@/components/big-step-page";
import { isolated } from "@/components/dashboard/isolated";
import { PathBlock } from "@/components/path-block";
import { getBigStep, getTraineeName, getTrack } from "@/lib/dashboard/get-trainee-dashboard";
import { getViewerFor } from "@/lib/viewer";

type TrackParams = { traineeId?: string; trackId: string };
type BigStepParams = { traineeId?: string; trackId?: string; bigStepId: string };

async function loadTrack({ traineeId, trackId }: TrackParams) {
  const viewer = await getViewerFor(traineeId);
  return viewer && getTrack(await getLocale(), viewer, trackId, traineeId);
}

async function loadBigStep({ traineeId, trackId, bigStepId }: BigStepParams) {
  const viewer = await getViewerFor(traineeId);
  return viewer && getBigStep(await getLocale(), viewer, bigStepId, trackId, traineeId);
}

/** A failed load is left to the page itself; the tab then keeps the app's name. */
async function titleOf(load: () => Promise<string | undefined>): Promise<Metadata> {
  // Outside the catch, which would swallow Next's signal that this is rendered per request.
  await connection();
  const title = await load().catch(() => undefined);
  // An explicit "title: undefined" would leave the not-found page without a title.
  return title ? { title } : {};
}

export const trackMetadata = (params: TrackParams) =>
  titleOf(async () => (await loadTrack(params))?.title);

export const bigStepMetadata = (params: BigStepParams) =>
  titleOf(async () => (await loadBigStep(params))?.bigStep.title);

/** The way up from a track: to the reader's own dashboard, or to the named trainee's. */
async function TrackBackLink({ traineeId }: { traineeId?: string }) {
  const viewer = traineeId === undefined ? undefined : await getViewerFor(traineeId);
  const name = viewer && (await getTraineeName(await getLocale(), viewer, traineeId!));
  if (!name) {
    const t = await getTranslations("tracks");
    return <BackLink href="/dashboard">{t("back")}</BackLink>;
  }
  const t = await getTranslations("pathBlock");
  return (
    <BackLink href={`/dashboard/trainees/${traineeId}`}>
      {t.rich("backTo", { title: isolated(name) })}
    </BackLink>
  );
}

export async function TrackPage(params: TrackParams) {
  const track = await loadTrack(params);
  if (!track) notFound();

  return (
    <div className="wrap-anywhere">
      <TrackBackLink traineeId={params.traineeId} />
      <PathBlock path={track} headingLevel={1} traineeId={params.traineeId} />
    </div>
  );
}

export async function TraineeBigStepPage(params: BigStepParams) {
  const data = await loadBigStep(params);
  if (!data) notFound();

  return <BigStepPage {...data} traineeId={params.traineeId} />;
}
