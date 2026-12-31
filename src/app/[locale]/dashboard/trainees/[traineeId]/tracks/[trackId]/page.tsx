import { trackMetadata, TrackPage } from "@/components/trainee-pages";

type Props = PageProps<"/[locale]/dashboard/trainees/[traineeId]/tracks/[trackId]">;

export async function generateMetadata({ params }: Props) {
  return trackMetadata(await params);
}

export default async function Page({ params }: Props) {
  return <TrackPage {...await params} />;
}
