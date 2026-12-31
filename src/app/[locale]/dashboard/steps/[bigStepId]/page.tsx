import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BigStepPage } from "@/components/big-step-page";
import { getBigStep } from "@/lib/dashboard/get-trainee-dashboard";

type Props = PageProps<"/[locale]/dashboard/steps/[bigStepId]">;

async function load({ params }: Props) {
  const { bigStepId } = await params;
  return getBigStep(await getLocale(), bigStepId);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const data = await load(props).catch(() => undefined);
  // A failed load is left to the page itself; the tab then keeps the app's name.
  // An explicit "title: undefined" would leave the not-found page without a title.
  return data ? { title: data.bigStep.title } : {};
}

export default async function MainBigStepPage(props: Props) {
  // "Today" decides what is overdue, so the page is rendered for each request.
  await connection();
  const data = await load(props);
  if (!data) notFound();

  return <BigStepPage {...data} />;
}
