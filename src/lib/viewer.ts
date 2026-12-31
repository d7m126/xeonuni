// Who is looking. Until login is built this is the "view as" choice, and login replaces only this.
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import type { Locale } from "@/i18n/routing";
import type { Viewer } from "@/lib/access";
import { pick } from "@/lib/dashboard/get-trainee-dashboard";
import { getDb } from "@/lib/db";
import { localDatabaseUrl, localHosts } from "@/lib/local-database";

export const viewAsCookie = "view-as";
const defaultViewerId = "omar";

/**
 * "View as" lets anyone read as anyone, so it needs a switch, a database on this computer and a
 * request addressed to this computer, or to the one test site named in VIEW_AS_HOST (invented data
 * only). A proxy's X-Forwarded-Host must pass too, so one that rewrites Host does not open this to
 * other public names. A guard against mistakes, not a login: a client can send any header.
 */
export async function viewAsEnabled() {
  if (process.env.VIEW_AS !== "on" || localDatabaseUrl(process.env.DATABASE_URL) === undefined) {
    return false;
  }
  const testSite = process.env.VIEW_AS_HOST?.trim().toLowerCase();
  const allowed = (value: string) => {
    const host = value.trim().replace(/:\d+$/, "").toLowerCase();
    return localHosts.includes(host) || (Boolean(testSite) && host === testSite);
  };
  const sent = await headers();
  const forwarded = sent.get("x-forwarded-host");
  return allowed(sent.get("host") ?? "") && (forwarded === null || forwarded.split(",").every(allowed));
}

/** The person with this id, if the text can be one. */
export const findPerson = async (id: string) =>
  /^[\w-]+$/.test(id)
    ? getDb().person.findUnique({ where: { id }, select: { id: true, role: true } })
    : null;

/** Undefined when "view as" is off: then nobody is looking, and nothing may be read. */
export const getViewer = cache(async (): Promise<Viewer | undefined> => {
  await connection();
  if (!(await viewAsEnabled())) return undefined;
  const chosen = (await cookies()).get(viewAsCookie)?.value;
  const person = (chosen && (await findPerson(chosen))) || (await findPerson(defaultViewerId));
  // Shown as the error page: an empty database is a setup mistake, not a missing page.
  if (!person) throw new Error(`No person "${defaultViewerId}" in the database. Run npm run db:seed.`);
  return person;
});

/**
 * The viewer, if the address is for them: trainees have their own pages (no `traineeId`), mentors
 * and the admin read a trainee's under /dashboard/trainees.
 */
export async function getViewerFor(traineeId: string | undefined) {
  const viewer = await getViewer();
  return viewer && (viewer.role === "trainee") === (traineeId === undefined) ? viewer : undefined;
}

/** Everyone in the "view as" menu. */
export async function getSamplePeople(locale: Locale) {
  const people = await getDb().person.findMany({
    orderBy: [{ nameAr: "asc" }, { nameEn: "asc" }, { id: "asc" }],
    select: { id: true, role: true, nameEn: true, nameAr: true },
  });
  return people.map(({ id, role, nameEn, nameAr }) => ({ id, role, name: pick(locale, nameEn, nameAr) }));
}
