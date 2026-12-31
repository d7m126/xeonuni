// The sample people, and reading the data as one of them.
import type { BrowserContext } from "@playwright/test";
import { getTraineeDashboard } from "../../src/lib/dashboard/get-trainee-dashboard";

export const omar = { id: "omar", role: "trainee" } as const;
export const lina = { id: "lina", role: "trainee" } as const;
export const khalid = { id: "khalid", role: "mentor" } as const;
export const sara = { id: "sara", role: "mentor" } as const;
export const noura = { id: "noura", role: "admin" } as const;
export const everyone = [omar, lina, khalid, sara, noura] as const;

/** Omar's own dashboard, as his page loads it. */
export async function omarsDashboard(locale: "en" | "ar") {
  const data = (await getTraineeDashboard(locale, omar))!;
  return { ...data, path: data.path! };
}

/** Chooses who is looking, as the "view as" menu does. */
export const viewAs = (context: BrowserContext, id: string, url = "http://127.0.0.1:3100") =>
  context.addCookies([{ name: "view-as", value: id, url }]);

/**
 * What a page sent, without the list of names for the "view as" menu: the only thing about other
 * people that a trainee is meant to receive.
 */
export const withoutMenu = (sent: string) => sent.replace(/\\?"people\\?":\[[^\]]*\]/g, "");
