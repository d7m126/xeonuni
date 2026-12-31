import { getLocale } from "next-intl/server";
import { connection } from "next/server";
import { ViewAsMenu } from "@/components/view-as-menu";
import { getSamplePeople, getViewer } from "@/lib/viewer";

/** The "view as" menu in the header of every dashboard address, not found ones included. */
export default async function ViewAsSlot({ params }: PageProps<"/[locale]/[...rest]">) {
  const { rest } = await params;
  if (rest[0] !== "dashboard") return null;
  await connection();
  const locale = await getLocale();
  // A failed load hides the menu; the page below shows the error.
  const loaded = await getViewer()
    .then(async (viewer) => viewer && { viewer, people: await getSamplePeople(locale) })
    .catch(() => undefined);

  return loaded ? <ViewAsMenu people={loaded.people} current={loaded.viewer.id} /> : null;
}
