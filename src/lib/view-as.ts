"use server";

import { hasLocale } from "next-intl";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { findPerson, viewAsCookie, viewAsEnabled } from "@/lib/viewer";

/** Switches who is looking, then opens their dashboard. Anyone can call it, so it trusts nothing. */
export async function viewAs(id: string, locale: string) {
  if (!(await viewAsEnabled())) notFound();
  // With the database down, the dashboard below shows the error page.
  const person = await findPerson(String(id)).catch((error) => void console.error(error));
  if (person) {
    (await cookies()).set(viewAsCookie, person.id, { httpOnly: true, sameSite: "strict" });
  }
  redirect({ href: "/dashboard", locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale });
}
