import { bigStepMetadata, TraineeBigStepPage } from "@/components/trainee-pages";

type Props = PageProps<"/[locale]/dashboard/trainees/[traineeId]/tracks/[trackId]/[bigStepId]">;

export async function generateMetadata({ params }: Props) {
  return bigStepMetadata(await params);
}

export default async function Page({ params }: Props) {
  return <TraineeBigStepPage {...await params} />;
}
