import type { Page } from "@playwright/test";
import type { TraineeDashboard } from "../../src/lib/dashboard/types";

/** The pages with a line of big steps: the dashboard (the company path), then each track. */
export const pathPages = [
  { id: undefined, items: 6 },
  { id: "design", items: 2 },
  { id: "speaking", items: 2 },
  { id: "terminal", items: 2 },
  { id: "testing-habits", items: 2 },
] as const;

export const trackPages = pathPages.slice(1) as readonly { id: string; items: number }[];

/** Every big step's own page, with its line of steps. `id` is the track's; none for the company path. */
export const stepPages: readonly { id?: string; big: string; steps: number }[] = [
  { big: "month-1", steps: 4 },
  { big: "month-2", steps: 4 },
  { big: "month-3", steps: 5 },
  { big: "month-4", steps: 4 },
  { big: "month-5", steps: 4 },
  { big: "month-6", steps: 5 },
  { id: "design", big: "basics", steps: 2 },
  { id: "design", big: "practice-design", steps: 2 },
  { id: "speaking", big: "prepare", steps: 2 },
  { id: "speaking", big: "present-talk", steps: 1 },
  { id: "terminal", big: "files-search", steps: 2 },
  { id: "terminal", big: "project-scripts", steps: 1 },
  { id: "testing-habits", big: "plan", steps: 2 },
  { id: "testing-habits", big: "use", steps: 1 },
];

/** Every page with a line, of either kind. */
export const linePages: readonly { id?: string; big?: string }[] = [...pathPages, ...stepPages];

export const pageName = ({ id, big }: { id?: string; big?: string }) =>
  [id ?? "dashboard", big].filter(Boolean).join("/");

export const address = (locale: string, id?: string, big?: string) =>
  `/${locale}/dashboard${id ? `/tracks/${id}` : big ? "/steps" : ""}${big ? `/${big}` : ""}`;

/** The path and big step that a step page shows. */
export function find(data: TraineeDashboard, { id, big }: { id?: string; big: string }) {
  const path = id ? data.tracks.find((track) => track.id === id)! : data.path!;
  return { path, bigStep: path.bigSteps.find((bigStep) => bigStep.id === big)! };
}

/** Opens a page and waits until its scripts have run. */
export async function open(page: Page, locale: string, id?: string, big?: string) {
  const response = await page.goto(address(locale, id, big));
  // Clicks do nothing until the page's scripts have run.
  await page.waitForLoadState("networkidle");
  return response;
}
