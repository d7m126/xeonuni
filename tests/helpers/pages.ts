import type { Page } from "@playwright/test";

/** The pages that have a line of steps: the dashboard (the company path), then each track. */
export const linePages = [
  { id: undefined, steps: 8 },
  { id: "design", steps: 4 },
  { id: "speaking", steps: 3 },
  { id: "terminal", steps: 3 },
  { id: "testing-habits", steps: 3 },
] as const;

export const trackPages = linePages.slice(1) as readonly { id: string; steps: number }[];

export const address = (locale: string, id?: string) =>
  `/${locale}/dashboard${id ? `/tracks/${id}` : ""}`;

/** Opens the dashboard, or a track's page, and waits until its scripts have run. */
export async function open(page: Page, locale: string, id?: string) {
  const response = await page.goto(address(locale, id));
  // Clicks do nothing until the page's scripts have run.
  await page.waitForLoadState("networkidle");
  return response;
}
