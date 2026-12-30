// The dashboard's compact list of tracks, and each track's own page.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { getTraineeDashboard } from "../src/lib/dashboard/get-trainee-dashboard";
import { address, open, trackPages } from "./helpers/pages";

const languages = [
  { locale: "en", dir: "ltr", text: en, other: { locale: "ar", dir: "rtl", name: "العربية", text: ar } },
  { locale: "ar", dir: "rtl", text: ar, other: { locale: "en", dir: "ltr", name: "English", text: en } },
] as const;

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || /hydrat/i.test(message.text())) errors.push(message.text());
  });
  return errors;
}

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const headingLevels = (page: Page) =>
  page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((all) => all.map((h) => Number(h.tagName[1])));

/** No raw message keys on screen. */
async function expectTranslated(page: Page) {
  expect(await page.locator("body").innerText()).not.toMatch(
    /\b(app|dashboard|learningPath|pathBlock|tracks|nextStep|notFound|language)\.\w+/,
  );
}

for (const { locale, dir, text, other } of languages) {
  const load = () => getTraineeDashboard(locale);
  const messages = text as typeof en;
  const list = (page: Page) =>
    page.locator("main section").filter({ has: page.getByRole("heading", { level: 2, name: text.tracks.title, exact: true }) });

  test.describe(`track list ${locale}`, () => {
    test("four tracks, each with its name, state, progress, next step and one link", async ({ page }) => {
      const errors = watchErrors(page);
      const { tracks } = await load();
      await open(page, locale);
      const section = list(page);
      await expect(section.getByText(text.tracks.intro, { exact: true })).toBeVisible();
      const rows = section.getByRole("listitem");
      await expect(rows).toHaveCount(4);
      await expect(section.getByRole("link")).toHaveCount(4);
      // No line of steps, or anything else to operate, in the list.
      await expect(section.locator("ol, button, [role='region'], [role='progressbar'], article")).toHaveCount(0);

      const t = createTranslator({ locale, messages, namespace: "tracks" });
      const d = createTranslator({ locale, messages, namespace: "dashboard" });
      let allDone = 0;
      for (const [index, track] of tracks.entries()) {
        const row = rows.nth(index);
        const { done, total } = track.progress;
        const current = track.steps.find((step) => step.isCurrent);
        if (!current) allDone++;
        // Exactly these lines, so nothing else (goal, who can see it, steps) is on the card.
        expect((await row.innerText()).split("\n").map((line) => line.trim()).filter(Boolean)).toEqual([
          track.title,
          text.pathBlock.state[track.state].label,
          d("progress", { done: String(done), count: total, number: String(total) }),
          current ? t("next", { title: current.title }) : text.tracks.allDone,
        ]);
        const link = row.getByRole("link");
        await expect(link).toHaveCount(1);
        await expect(link).toHaveAccessibleName(track.title);
        await expect(link).toHaveAttribute("href", address(locale, track.id));
        await expect(row.getByRole("heading", { level: 3 })).toHaveText(track.title);
      }
      expect(allDone).toBe(1);
      await expectTranslated(page);
      expect(errors).toEqual([]);
    });

    for (const width of [320, undefined]) {
      test(`the whole card is at least 44px high and opens the track, at ${width ? `${width}px` : "the project screen size"}`, async ({ page }) => {
        const errors = watchErrors(page);
        if (width) await page.setViewportSize({ width, height: 700 });
        const { tracks } = await load();
        for (const [index, track] of tracks.entries()) {
          // Both corners that are far from the link's own words.
          for (const corner of ["end of the first line", "end of the last line"]) {
            await open(page, locale);
            const row = list(page).getByRole("listitem").nth(index);
            const box = (await row.boundingBox())!;
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(box.width).toBeGreaterThanOrEqual(44);
            await row.click({
              position: {
                x: dir === "rtl" ? 6 : box.width - 6,
                y: corner === "end of the first line" ? 6 : box.height - 6,
              },
            });
            await expect(page, `${track.id}, ${corner}`).toHaveURL(address(locale, track.id));
            await expect(page.getByRole("heading", { level: 1 })).toHaveText(track.title);
          }
        }
        expect(errors).toEqual([]);
      });

      test(`the keyboard reaches and opens every track, at ${width ? `${width}px` : "the project screen size"}`, async ({ page }) => {
        const errors = watchErrors(page);
        if (width) await page.setViewportSize({ width, height: 700 });
        const { tracks } = await load();
        for (const [index, track] of tracks.entries()) {
          await open(page, locale);
          const links = list(page).getByRole("link");
          // Skip link, home link, language switch, the 8 company steps, then the tracks.
          for (let i = 0; i < 11 + index + 1; i++) await page.keyboard.press("Tab");
          const link = links.nth(index);
          await expect(link).toBeFocused();
          await expect(link).toBeInViewport();
          // The focus ring goes round the whole card.
          expect(await link.evaluate((a) => getComputedStyle(a, "::after").boxShadow)).not.toBe("none");
          await page.keyboard.press("Enter");
          await expect(page).toHaveURL(address(locale, track.id));
          await expect(page.getByRole("heading", { level: 1 })).toHaveText(track.title);
        }
        expect(errors).toEqual([]);
      });
    }
  });

  test.describe(`track cards ${locale}`, () => {
    const cards = (page: Page) => list(page).getByRole("listitem");

    for (const [width, perRow] of [[1280, 4], [768, 2], [375, 1]]) {
      test(`${perRow} per row at ${width}px, from the reading start, equal in height`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await open(page, locale);
        await expect(cards(page)).toHaveCount(4);
        const boxes = await cards(page).evaluateAll((all) =>
          all.map((card) => {
            const { x, y, width, height } = card.getBoundingClientRect();
            return { x, y, width, height };
          }),
        );
        const rows = new Map<number, typeof boxes>();
        for (const box of boxes) rows.set(Math.round(box.y), [...(rows.get(Math.round(box.y)) ?? []), box]);
        expect([...rows.values()].map((row) => row.length)).toEqual(Array(4 / perRow).fill(perRow));
        for (const row of rows.values()) {
          for (const box of row) expect(Math.abs(box.height - row[0].height)).toBeLessThanOrEqual(1);
          // Cards follow each other in the reading direction.
          const xs = row.map((box) => box.x);
          expect(xs).toEqual([...xs].sort((a, b) => (dir === "rtl" ? b - a : a - b)));
        }
        const around = (await list(page).getByRole("list").boundingBox())!;
        const first = boxes[0];
        const fromStart =
          dir === "rtl" ? around.x + around.width - (first.x + first.width) : first.x - around.x;
        expect(Math.abs(fromStart)).toBeLessThanOrEqual(1);
      });
    }

    /** What sticks out of the page or of its card. */
    const overflows = async (page: Page) => ({
      page: Math.max(0, await pageOverflow(page)),
      cards: await cards(page).evaluateAll((all) =>
        all.flatMap((card) => {
          const outer = card.getBoundingClientRect();
          return [...card.querySelectorAll("*")]
            .filter((e) => {
              const box = e.getBoundingClientRect();
              return box.width > 0 && (box.left < outer.left - 1 || box.right > outer.right + 1);
            })
            .map((e) => e.outerHTML.slice(0, 120));
        }),
      ),
    });

    for (const width of [320, 1280]) {
      test(`nothing overflows at ${width}px, also with a very long unbroken title`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await open(page, locale);
        await expect(cards(page)).toHaveCount(4);
        expect(await overflows(page)).toEqual({ page: 0, cards: [] });
        const long = (locale === "ar" ? "مسار" : "Track").repeat(40);
        await cards(page).first().getByRole("link").locator("bdi").evaluate((e, text) => {
          e.textContent = text;
        }, long);
        await expect(cards(page).first().getByRole("link")).toHaveText(long);
        expect(await overflows(page)).toEqual({ page: 0, cards: [] });
      });
    }
  });

  for (const { id } of trackPages) {
    test.describe(`track page ${id} ${locale}`, () => {
      const find = async () => (await load()).tracks.find((track) => track.id === id)!;

      test("returns 200 with its title, one h1, ordered headings and its state", async ({ page }) => {
        const errors = watchErrors(page);
        const track = await find();
        const response = await open(page, locale, id);
        expect(response?.status()).toBe(200);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("html")).toHaveAttribute("dir", dir);
        await expect(page).toHaveTitle(`${track.title} | ${text.app.name}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(track.title);

        const current = track.steps.find((step) => step.isCurrent);
        const panel = page.locator('main [role="region"]');
        await expect(panel).toHaveCount(current ? 1 : 0);
        if (current) await expect(panel).toHaveAccessibleName(current.title);
        const levels = await headingLevels(page);
        expect(levels).toEqual(current ? [1, 2] : [1]);

        const state = text.pathBlock.state[track.state];
        const who = track.state === "official" ? text.pathBlock.approvedTrack : state.who;
        await expect(page.getByText(state.label, { exact: true })).toBeVisible();
        await expect(page.getByText(who, { exact: true })).toBeVisible();
        await expectTranslated(page);
        expect(errors).toEqual([]);
      });

      test("the link back leads to the dashboard in the same language, by click and keyboard", async ({ page }) => {
        const errors = watchErrors(page);
        const { traineeName } = await load();
        for (const use of ["click", "keyboard"]) {
          await open(page, locale, id);
          const back = page.getByRole("main").getByRole("link", { name: text.tracks.back, exact: true });
          await expect(back).toHaveAttribute("href", address(locale));
          const box = (await back.boundingBox())!;
          expect(box.height).toBeGreaterThanOrEqual(44);
          // At the start of the reading direction, with the arrow pointing that way.
          const main = (await page.getByRole("main").boundingBox())!;
          const fromStart = dir === "rtl" ? main.x + main.width - (box.x + box.width) : box.x - main.x;
          expect(fromStart).toBeLessThan(main.width / 4);
          const flip = await back.locator("svg").evaluate((e) => getComputedStyle(e).scale);
          expect(flip.startsWith("-1")).toBe(dir === "rtl");
          if (use === "click") await back.click();
          else {
            for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
            await expect(back).toBeFocused();
            await page.keyboard.press("Enter");
          }
          await expect(page).toHaveURL(address(locale));
          await expect(page.getByRole("heading", { level: 1 })).toHaveText(traineeName);
        }
        expect(errors).toEqual([]);
      });

      test("switching language keeps the track", async ({ page }) => {
        const errors = watchErrors(page);
        const next = (await getTraineeDashboard(other.locale)).tracks.find((track) => track.id === id)!;
        await open(page, locale, id);
        await page.getByRole("link", { name: other.name }).click();
        await expect(page).toHaveURL(address(other.locale, id));
        await expect(page.locator("html")).toHaveAttribute("dir", other.dir);
        await expect(page.locator("html")).toHaveAttribute("lang", other.locale);
        await expect(page).toHaveTitle(`${next.title} | ${other.text.app.name}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(next.title);
        await expect(page.getByRole("link", { name: other.text.tracks.back })).toBeVisible();
        expect(errors).toEqual([]);
      });

      test("is rendered for each request, not at build time", async ({ request }, testInfo) => {
        test.skip(testInfo.project.name !== "computer", "does not depend on the screen size");
        const manifest = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
        expect(Object.keys(manifest.routes)).toContain(`/${locale}`);
        expect(Object.keys(manifest.routes)).not.toContain(address(locale, id));
        for (let i = 0; i < 2; i++) {
          const response = await request.get(address(locale, id));
          expect(response.status()).toBe(200);
          expect(response.headers()["cache-control"]).toContain("no-store");
          expect(response.headers()["x-nextjs-cache"]).toBeUndefined();
          expect(response.headers()["x-nextjs-prerender"]).toBeUndefined();
        }
      });
    });
  }

  test.describe(`unknown track ${locale}`, () => {
    // "company" is the company path's id: it is not a track.
    for (const id of ["nope", "company", "__proto__", "constructor", "Design"]) {
      test(`${id} shows the translated not-found page with status 404`, async ({ page }) => {
        const errors = watchErrors(page);
        const response = await open(page, locale, id);
        expect(response?.status()).toBe(404);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("html")).toHaveAttribute("dir", dir);
        await expect(page).toHaveTitle(text.app.name);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.notFound.title);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page.getByText(text.notFound.description, { exact: true })).toBeVisible();
        // Nothing of any path leaks onto it.
        await expect(page.locator("main ol, main article")).toHaveCount(0);
        await expectTranslated(page);
        // The browser itself reports the 404; nothing else may be logged.
        expect(errors.filter((error) => !/status of 404/.test(error))).toEqual([]);
      });
    }

    for (const width of [320, undefined]) {
      test(`the not-found page fits, is accessible and keeps the address in the other language, at ${width ? `${width}px` : "the project screen size"}`, async ({ page }) => {
        if (width) await page.setViewportSize({ width, height: 700 });
        await open(page, locale, "nope");
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
        await expect(page.getByRole("link", { name: other.name })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(address(other.locale, "nope"));
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(other.text.notFound.title);
        await page.keyboard.press("Tab");
        const home = page.getByRole("link", { name: other.text.notFound.home });
        await home.focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(`/${other.locale}`);
      });
    }
  });
}
