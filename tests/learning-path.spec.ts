import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { getTraineeDashboard } from "../src/lib/dashboard/get-trainee-dashboard";
import { linePages, open, trackPages } from "./helpers/pages";
import { oneStepLine } from "./helpers/render-line";

const languages = [
  { locale: "en", dir: "ltr", text: en, other: { locale: "ar", dir: "rtl", name: "العربية", text: ar } },
  { locale: "ar", dir: "rtl", text: ar, other: { locale: "en", dir: "ltr", name: "English", text: en } },
] as const;

const months = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  ar: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
};

/** "YYYY-MM-DD" as the page should write it: Gregorian month name and the digits 0-9. */
function written(date: string, locale: "en" | "ar") {
  const [year, month, day] = date.split("-").map(Number);
  return `${day} ${months[locale][month - 1]} ${year}`;
}

/** Page errors, console errors and warnings (hydration problems included). */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || /hydrat/i.test(message.text())) errors.push(message.text());
  });
  return errors;
}

/** The page's one path: the company's on the dashboard, a track's on its own page. */
const pathBlocks = (page: Page) => page.locator("main :is(section, article)[aria-labelledby]");
const stepButtons = (page: Page) => pathBlocks(page).locator("ol > li > button");
const panel = (page: Page) => pathBlocks(page).locator('[role="region"]');
const panels = (page: Page) => page.locator('main [role="region"][id$="-panel"]');

/** Ids are never repeated, and every reference points at something. */
const idProblems = (page: Page) =>
  page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    const repeated = ids.filter((id, i) => ids.indexOf(id) !== i);
    const missing = [...document.querySelectorAll("[aria-controls], [aria-labelledby]")]
      .flatMap((e) => `${e.getAttribute("aria-controls") ?? ""} ${e.getAttribute("aria-labelledby") ?? ""}`.split(" "))
      .filter((id) => id && !document.getElementById(id));
    return { repeated, missing };
  });

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** How the line of steps scrolls, and whether the given step is inside its visible part. */
function lineState(page: Page, index: number, buttons = stepButtons(page)) {
  return buttons
    .nth(index)
    .evaluate((button) => {
      const line = button.closest("ol")!.parentElement!;
      const outer = line.getBoundingClientRect();
      const inner = button.getBoundingClientRect();
      return {
        scrolls: line.scrollWidth > line.clientWidth,
        verticalOverflow: line.scrollHeight - line.clientHeight,
        inside: inner.left >= outer.left - 1 && inner.right <= outer.right + 1,
        scrollY: window.scrollY,
      };
    });
}

for (const { locale, dir, text, other } of languages) {
  test.describe(`learning path ${locale}`, () => {
    const load = () => getTraineeDashboard(locale);
    const words = text.learningPath;

    test("page returns 200 with translated title, name and progress, without errors", async ({ page }) => {
      const errors = watchErrors(page);
      const { traineeName, path } = await load();
      const response = await open(page, locale);
      expect(response?.status()).toBe(200);

      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect(page).toHaveTitle(`${text.dashboard.title} | ${text.app.name}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(traineeName);
      await expect(page.getByRole("heading", { level: 2, name: path.title, exact: true })).toBeVisible();

      const t = createTranslator({ locale, messages: text as typeof en, namespace: "dashboard" });
      const main = page.getByRole("main");
      await expect(main.getByText(text.pathBlock.kind.company, { exact: true })).toBeVisible();
      await expect(main.getByText(t("progress", { done: "2", count: 8, number: "8" }), { exact: true })).toBeVisible();
      await expect(main.getByText(locale === "en" ? /12 weeks/ : /12 أسبوع/)).toHaveCount(0);
      if (locale === "en") await expect(main.getByText("2 of 8 steps done")).toBeVisible();

      // No untranslated key names on screen.
      expect(await page.locator("body").innerText()).not.toMatch(/\b(dashboard|learningPath|pathBlock|tracks|nextStep|home)\.\w+/);
      expect(errors).toEqual([]);
    });

    test("home page link leads to the dashboard, by click and by keyboard", async ({ page }) => {
      const errors = watchErrors(page);
      for (const use of ["click", "keyboard"]) {
        await page.goto(`/${locale}`);
        await page.waitForLoadState("networkidle");
        const link = page.getByRole("link", { name: text.home.dashboardLink });
        const box = (await link.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        if (use === "click") await link.click();
        else await link.press("Enter");
        await expect(page).toHaveURL(`/${locale}/dashboard`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText((await load()).traineeName);
      }
      expect(errors).toEqual([]);
    });

    test("shows 8 steps in order: title and marks on screen, status, date and current step for screen readers", async ({ page }) => {
      const { steps } = (await load()).path;
      await open(page, locale);
      const buttons = stepButtons(page);
      await expect(buttons).toHaveCount(8);

      for (const [index, step] of steps.entries()) {
        const button = buttons.nth(index);
        const status = words.status[step.status];
        const date = `${words.due} ${written(step.dueDate!, locale)}`;
        const marks = [step.isOverdue && words.overdue, !!step.returned && words.returned].filter(Boolean) as string[];
        // Screen readers hear everything.
        for (const said of [step.title, status, date, ...marks]) {
          await expect(button).toHaveAccessibleName(new RegExp(said));
        }
        // On screen: what is not tucked away for screen readers only.
        const seen = await button.evaluate((element) => {
          const texts: string[] = [];
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const parent = walker.currentNode.parentElement!;
            const hidden = parent.closest(".sr-only");
            if (hidden) {
              const box = hidden.getBoundingClientRect();
              if (box.width > 1 || box.height > 1) texts.push("an sr-only element that shows");
            } else texts.push(walker.currentNode.textContent!);
          }
          return texts;
        });
        expect(seen).toEqual([step.title, ...marks]);
        await expect(button.locator("svg").first()).toBeVisible();
        if (step.isCurrent) await expect(button).toHaveAttribute("aria-current", "step");
        else await expect(button).not.toHaveAttribute("aria-current");
      }
      expect(steps.filter((step) => step.isOverdue)).toHaveLength(1);
      expect(steps.filter((step) => step.returned)).toHaveLength(1);

      // The first step is at the reading start: right in Arabic, left in English.
      const xs = await buttons.evaluateAll((all) => all.map((b) => b.getBoundingClientRect().x));
      expect(xs).toEqual([...xs].sort((a, b) => (dir === "rtl" ? b - a : a - b)));
      expect(new Set(xs).size).toBe(8);
    });

    test("no step is open first; click, Enter and Space open and change the details", async ({ page }) => {
      const errors = watchErrors(page);
      const { steps } = (await load()).path;
      const current = steps.findIndex((step) => step.isCurrent);
      const returned = steps.findIndex((step) => step.returned);
      await open(page, locale);
      const buttons = stepButtons(page);

      async function expectSelected(index: number) {
        const step = steps[index];
        const region = panel(page);
        await expect(region).toHaveAccessibleName(step.title);
        await expect(region.getByRole("heading", { level: 3 })).toHaveText(step.title);
        await expect(region.getByText(step.description!, { exact: true })).toBeVisible();
        await expect(region.getByText(words.status[step.status], { exact: true })).toBeVisible();
        await expect(region.getByText(written(step.dueDate!, locale), { exact: true })).toBeVisible();
        if (step.skill) await expect(region.getByText(step.skill, { exact: true })).toBeVisible();
        else await expect(region.getByText(words.skill, { exact: true })).toHaveCount(0);
        await expect(region.getByText(words.mentorComment, { exact: true })).toHaveCount(step.returned ? 1 : 0);
        for (const [shown, word] of [
          [step.isCurrent, words.current],
          [step.isOverdue, words.overdue],
          [!!step.returned, words.returned],
        ] as const) {
          await expect(region.getByText(word, { exact: true })).toHaveCount(shown ? 1 : 0);
        }
        if (step.returned) {
          await expect(region.getByText(step.returned.comment, { exact: true })).toBeVisible();
          await expect(region.getByText(written(step.returned.date, locale), { exact: true })).toBeVisible();
        }
        const expanded = await buttons.evaluateAll((all) => all.map((b) => b.getAttribute("aria-expanded")));
        expect(expanded).toEqual(steps.map((_, i) => String(i === index)));
        const id = (await region.getAttribute("id"))!;
        const controls = await buttons.evaluateAll((all) => all.map((b) => b.getAttribute("aria-controls")));
        expect(controls).toEqual(steps.map((_, i) => (i === index ? id : null)));
        await expect(buttons.locator("xpath=self::*[@aria-pressed]")).toHaveCount(0);
        // Selecting another step does not move the "current" mark.
        await expect(buttons.nth(current)).toHaveAttribute("aria-current", "step");
      }

      await expect(panel(page)).toHaveCount(0);
      for (const button of await buttons.all()) await expect(button).toHaveAttribute("aria-expanded", "false");
      await buttons.nth(current).click();
      await expectSelected(current);
      await expect(panel(page).locator("dt").getByText(words.due, { exact: true })).toHaveCount(1);
      await expect(panel(page).locator("dt").getByText(words.statusLabel, { exact: true })).toHaveCount(1);
      await buttons.nth(returned).click();
      await expectSelected(returned);
      await buttons.nth(0).focus();
      await page.keyboard.press("Enter");
      await expectSelected(0);
      await page.keyboard.press("Tab");
      await expect(buttons.nth(1)).toBeFocused();
      await expectSelected(0); // moving focus alone does not select
      await page.keyboard.press("Space");
      await expectSelected(1);
      async function expectClosed() {
        await expect(panel(page)).toHaveCount(0);
        for (const button of await buttons.all()) {
          await expect(button).toHaveAttribute("aria-expanded", "false");
          await expect(button).not.toHaveAttribute("aria-controls");
        }
        await expect(buttons.nth(current)).toHaveAttribute("aria-current", "step");
      }

      // Selecting the open step again closes it: Space, Enter and click.
      await page.keyboard.press("Space");
      await expectClosed();
      await expect(buttons.nth(1)).toBeFocused();
      await page.keyboard.press("Enter");
      await expectSelected(1);
      await page.keyboard.press("Enter");
      await expectClosed();
      await buttons.nth(1).click();
      await expectSelected(1);
      await buttons.nth(1).click();
      await expectClosed();
      for (let index = 0; index < steps.length; index++) {
        await buttons.nth(index).click();
        await expectSelected(index);
      }
      expect(errors).toEqual([]);
    });

    for (const timezoneId of ["America/Los_Angeles", "Pacific/Kiritimati"]) {
      test.describe(`browser in ${timezoneId}`, () => {
        test.use({ timezoneId, locale: locale === "ar" ? "ar-SA" : "en-US" });

        test("dates are Gregorian with the digits 0-9, and match the server", async ({ page }) => {
          const errors = watchErrors(page);
          const { steps } = (await load()).path;
          await open(page, locale);
          const buttons = stepButtons(page);
          for (const [index, step] of steps.entries()) {
            await expect(buttons.nth(index)).toContainText(written(step.dueDate!, locale));
            await buttons.nth(index).click();
            await expect(panel(page)).toContainText(written(step.dueDate!, locale));
            expect(await page.locator("body").innerText()).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
          }
          expect(errors).toEqual([]);
        });
      });
    }

    for (const width of [320, undefined]) {
      test.describe(width ? `${width}px wide` : "project screen size", () => {
        test("page never scrolls sideways; the line scrolls itself and shows the current step", async ({ page, isMobile }) => {
          const errors = watchErrors(page);
          if (width) await page.setViewportSize({ width, height: 700 });
          const { steps } = (await load()).path;
          const current = steps.findIndex((step) => step.isCurrent);
          await open(page, locale);

          await expect.poll(async () => (await lineState(page, current)).inside).toBe(true);
          const state = await lineState(page, current);
          if (width || isMobile) expect(state.scrolls).toBe(true);
          expect(state.verticalOverflow).toBeLessThanOrEqual(0);
          expect(state.scrollY).toBe(0);
          expect(await pageOverflow(page)).toBeLessThanOrEqual(0);

          // Every step's details fit too.
          for (let index = 0; index < steps.length; index++) {
            await stepButtons(page).nth(index).click();
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          }
          expect(errors).toEqual([]);
        });

        test("tabbing through the steps brings each one into view", async ({ page }) => {
          if (width) await page.setViewportSize({ width, height: 700 });
          await open(page, locale);
          const buttons = stepButtons(page);
          // Skip link, home link, language switch, then the steps.
          for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
          for (let index = 0; index < 8; index++) {
            await page.keyboard.press("Tab");
            await expect(buttons.nth(index)).toBeFocused();
            await expect.poll(async () => (await lineState(page, index)).inside).toBe(true);
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          }
          await expect(buttons.last()).toBeInViewport();
        });

        test("tabbing to the last step brings it into view", async ({ page }) => {
          if (width) await page.setViewportSize({ width, height: 700 });
          await open(page, locale);
          const last = stepButtons(page).last();
          // Skip link, home link, language switch, then the 8 steps.
          for (let i = 0; i < 11; i++) await page.keyboard.press("Tab");
          await expect(last).toBeFocused();
          await expect.poll(async () => (await lineState(page, 7)).inside).toBe(true);
          await expect(last).toBeInViewport();
          expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        });

        test("each step is at least 44px in both directions", async ({ page }) => {
          if (width) await page.setViewportSize({ width, height: 700 });
          for (const { id, steps } of linePages) {
            await open(page, locale, id);
            await expect(stepButtons(page)).toHaveCount(steps);
            for (const button of await stepButtons(page).all()) {
              const box = (await button.boundingBox())!;
              expect(box.width).toBeGreaterThanOrEqual(44);
              expect(box.height).toBeGreaterThanOrEqual(44);
            }
          }
        });

        test("has no accessibility violations, also with the returned step selected", async ({ page }) => {
          if (width) await page.setViewportSize({ width, height: 700 });
          const { steps } = (await load()).path;
          await open(page, locale);
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
          await stepButtons(page).nth(steps.findIndex((step) => step.returned)).click();
          await expect(panel(page).getByText(words.mentorComment, { exact: true })).toBeVisible();
          // Let the color transition finish before checking contrast.
          await page.mouse.move(0, 0);
          await page.waitForTimeout(300);
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        });
      });
    }

    test("switching language keeps the dashboard and scrolls to the current step", async ({ page }) => {
      const errors = watchErrors(page);
      const next = await getTraineeDashboard(other.locale);
      const current = next.path.steps.findIndex((step) => step.isCurrent);
      await open(page, locale);
      await stepButtons(page).last().click();
      await page.getByRole("link", { name: other.name }).click();

      await expect(page).toHaveURL(`/${other.locale}/dashboard`);
      await expect(page.locator("html")).toHaveAttribute("lang", other.locale);
      await expect(page.locator("html")).toHaveAttribute("dir", other.dir);
      await expect(page).toHaveTitle(`${other.text.dashboard.title} | ${other.text.app.name}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(next.traineeName);
      await expect(stepButtons(page).nth(current)).toHaveAttribute("aria-current", "step");
      // If a step stays open, the line and the details must agree.
      const pressed = pathBlocks(page).locator('button[aria-expanded="true"]');
      await expect(panel(page)).toHaveCount(await pressed.count());
      if (await pressed.count()) {
        await expect(pressed).toContainText(await panel(page).getByRole("heading", { level: 3 }).innerText());
      }
      await expect.poll(async () => (await lineState(page, current)).inside).toBe(true);
      expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });

    test("is rendered for each request, not at build time", async ({ request }, testInfo) => {
      test.skip(testInfo.project.name !== "computer", "does not depend on the screen size");
      const manifest = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
      // The home page proves the manifest lists built pages; the dashboard must not be one.
      expect(Object.keys(manifest.routes)).toContain(`/${locale}`);
      expect(Object.keys(manifest.routes)).not.toContain(`/${locale}/dashboard`);

      for (let i = 0; i < 2; i++) {
        const response = await request.get(`/${locale}/dashboard`);
        expect(response.status()).toBe(200);
        expect(response.headers()["cache-control"]).toContain("no-store");
        expect(response.headers()["x-nextjs-cache"]).toBeUndefined();
        expect(response.headers()["x-nextjs-prerender"]).toBeUndefined();
      }
    });

    test("all five lines have the same structure", async ({ page }) => {
      const shapes = [];
      for (const { id } of linePages) {
        await open(page, locale, id);
        await expect(pathBlocks(page)).toHaveCount(1);
        shapes.push(
          await pathBlocks(page).evaluate((block) => {
            const list = block.querySelector("ol")!;
            return {
              lists: block.querySelectorAll("ol").length,
              labelled: list.getAttribute("aria-labelledby") === block.getAttribute("aria-labelledby"),
              list: list.className,
              items: [...new Set([...list.children].map((li) => `${li.tagName} ${li.className}`))],
              // Marker, title and status come first on every step.
              steps: [...new Set([...list.querySelectorAll("button")].map((button) => {
                const [marker, title, status] = [...button.children];
                return [marker.className, title.firstElementChild?.tagName, status.className].join("|");
              }))],
              // Where the marker sits inside its step.
              markers: [...new Set([...list.querySelectorAll("button")].map((button) => {
                const circle = button.firstElementChild!.getBoundingClientRect();
                return Math.round(circle.top + circle.height / 2 - button.getBoundingClientRect().top);
              }))],
            };
          }),
        );
      }
      expect(shapes).toHaveLength(5);
      expect(shapes[0]).toMatchObject({ lists: 1, labelled: true });
      for (const shape of shapes.slice(1)) expect(shape).toEqual(shapes[0]);
    });

    for (const { id } of trackPages) {
      test(`the ${id} page starts with no step open, and steps open and close`, async ({ page }) => {
        const errors = watchErrors(page);
        const track = (await load()).tracks.find((t) => t.id === id)!;
        const current = track.steps.findIndex((s) => s.isCurrent);
        // Only the finished track has no current step.
        expect(current < 0).toBe(track.progress.done === track.progress.total);
        await open(page, locale, id);
        const buttons = stepButtons(page);

        async function expectOpen(chosen: number) {
          await expect(buttons).toHaveCount(track.steps.length);
          await expect(panels(page)).toHaveCount(chosen < 0 ? 0 : 1);
          const panelId = chosen < 0 ? null : await panel(page).getAttribute("id");
          const got = await buttons.evaluateAll((els) =>
            els.map((b) => [b.getAttribute("aria-expanded"), b.getAttribute("aria-controls")]),
          );
          expect(got).toEqual(track.steps.map((_, i) => [String(i === chosen), i === chosen ? panelId : null]));
          if (chosen >= 0) await expect(panel(page)).toHaveAccessibleName(track.steps[chosen].title);
          expect(await idProblems(page)).toEqual({ repeated: [], missing: [] });
        }

        await expectOpen(-1);
        if (current >= 0) await expect(buttons.nth(current)).toHaveAttribute("aria-current", "step");
        const other = current === 1 ? 0 : 1;
        for (const use of ["click", "Enter", "Space"]) {
          const press = () => (use === "click" ? buttons.nth(other).click() : buttons.nth(other).press(use));
          await press();
          await expectOpen(other);
          await press();
          await expectOpen(-1);
        }
        expect(errors).toEqual([]);
      });
    }

    test("every step's details show its own status, date, notes and link", async ({ page }) => {
      const errors = watchErrors(page);
      const { path, tracks } = await load();
      let notes = 0;
      let links = 0;
      for (const { id } of linePages) {
        const p = id ? tracks.find((t) => t.id === id)! : path;
        await open(page, locale, id);
        const official = p.state === "official";
        const word = official ? words.due : words.target;
        const wrong = official ? words.target : words.due;
        for (const [index, step] of p.steps.entries()) {
          const button = stepButtons(page).nth(index);
          if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
          const region = panel(page);
          await expect(region).toHaveAccessibleName(step.title);
          await expect(region.getByRole("heading", { level: id ? 2 : 3 })).toHaveText(step.title);
          await expect(region.getByText(words.status[step.status], { exact: true })).toBeVisible();
          await expect(region.getByText(wrong, { exact: true })).toHaveCount(0);
          await expect(button).not.toContainText(wrong);
          await expect(region.locator("dt").getByText(word, { exact: true })).toHaveCount(step.dueDate ? 1 : 0);
          if (step.dueDate) await expect(button).toContainText(`${word} ${written(step.dueDate, locale)}`);
          else await expect(button).not.toContainText(word);
          if (step.dueDate) await expect(region.getByText(written(step.dueDate, locale), { exact: true })).toBeVisible();
          if (!official) {
            await expect(region.getByText(words.overdue, { exact: true })).toHaveCount(0);
            await expect(button.getByText(words.overdue, { exact: true })).toHaveCount(0);
          }
          await expect(region.getByText(words.notes, { exact: true })).toHaveCount(step.notes ? 1 : 0);
          if (step.notes) {
            notes++;
            await expect(region.getByText(step.notes, { exact: true })).toBeVisible();
            await expect(region.getByText(step.notes, { exact: true })).toHaveCSS("white-space", "pre-line");
          }
          const link = region.getByRole("link");
          await expect(link).toHaveCount(step.link ? 1 : 0);
          if (step.link) {
            links++;
            expect(step.link).toMatch(/^https?:\/\//);
            await expect(link).toHaveAccessibleName(words.link);
            await expect(link).toHaveAttribute("href", step.link);
            await expect(link).toHaveAttribute("target", "_blank");
            await expect(link).toHaveAttribute("rel", "noopener noreferrer");
            expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
            // The keyboard reaches it: on from the end of the line.
            await stepButtons(page).last().focus();
            await page.keyboard.press("Tab");
            await expect(link).toBeFocused();
          }
        }
        expect(await idProblems(page)).toEqual({ repeated: [], missing: [] });
      }
      expect([notes, links]).toEqual([1, 2]);
      expect(errors).toEqual([]);
    });

    for (const width of [320, undefined]) {
      for (const { id, steps } of linePages) {
        const name = id ?? "dashboard";
        test(`${name}: the line shows its current step and works with the keyboard, at ${width ? `${width}px` : "the project screen size"}`, async ({ page }) => {
          const errors = watchErrors(page);
          if (width) await page.setViewportSize({ width, height: 700 });
          const { path, tracks } = await load();
          const p = id ? tracks.find((t) => t.id === id)! : path;
          const current = p.steps.findIndex((s) => s.isCurrent);
          await open(page, locale, id);
          await expect(stepButtons(page)).toHaveCount(steps);
          await expect
            .poll(async () => (await lineState(page, current < 0 ? steps - 1 : current)).inside)
            .toBe(true);
          expect((await lineState(page, 0)).scrollY).toBe(0);
          expect((await lineState(page, 0)).verticalOverflow).toBeLessThanOrEqual(0);
          // Skip link, home link, language switch and, on a track page, the link back.
          for (let i = 0; i < (id ? 4 : 3); i++) await page.keyboard.press("Tab");
          for (let index = 0; index < steps; index++) {
            await page.keyboard.press("Tab");
            await expect(stepButtons(page).nth(index)).toBeFocused();
            await expect(stepButtons(page).nth(index)).toBeInViewport();
            await expect.poll(async () => (await lineState(page, index)).inside).toBe(true);
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          }
          // Shift+Tab goes back, and a step can be opened and closed where focus is.
          await page.keyboard.press("Shift+Tab");
          const button = stepButtons(page).nth(steps - 2);
          await expect(button).toBeFocused();
          const wasOpen = (await button.getAttribute("aria-expanded")) === "true";
          await page.keyboard.press("Enter");
          await expect(button).toHaveAttribute("aria-expanded", String(!wasOpen));
          expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          await page.keyboard.press("Space");
          await expect(button).toHaveAttribute("aria-expanded", String(wasOpen));
          await expect(button).toBeFocused();
          expect(errors).toEqual([]);
        });
      }
    }

    /** Where the start and end dates sit compared with the first and last step. */
    const dateLayout = (page: Page) =>
      pathBlocks(page).locator("ol").evaluate((list) =>
        [...list.querySelectorAll(":scope > li")].flatMap((li, index) => {
          const button = li.querySelector("button")!.getBoundingClientRect();
          return [...li.querySelectorAll(":scope > p > span")].map((item) => {
            const box = item.getBoundingClientRect();
            const group = item.parentElement!;
            const all = [...group.children].map((c) => c.getBoundingClientRect());
            const left = Math.min(...all.map((b) => b.left));
            const right = Math.max(...all.map((b) => b.right));
            return {
              index,
              text: (item as HTMLElement).innerText.split("\n").map((t) => t.trim()).join("|"),
              offCenter: Math.abs((left + right) / 2 - (button.left + button.right) / 2),
              above: box.bottom <= button.top + 0.5,
              inside: box.left >= button.left - 0.5 && box.right <= button.right + 0.5,
              x: box.left + box.width / 2,
              width: box.width,
            };
          });
        }),
      );

    test("start and end dates are centered above the first and last step at 1280px", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const { path, tracks } = await load();
      for (const { id, steps } of linePages) {
        const p = id ? tracks.find((t) => t.id === id)! : path;
        await open(page, locale, id);
        const last = p.steps.at(-1)!.dueDate;
        const expected = [
          ...(p.startDate ? [[0, `${words.start}|${written(p.startDate, locale)}`]] : []),
          ...(last ? [[steps - 1, `${words.end}|${written(last, locale)}`]] : []),
        ];
        const found = await dateLayout(page);
        expect(found.map((d) => [d.index, d.text]), p.title).toEqual(expected);
        for (const date of found) {
          expect(date.offCenter, p.title).toBeLessThanOrEqual(1);
          expect(date.above && date.inside && date.width > 1, p.title).toBe(true);
        }
        if (found.length === 2) expect(found[0].x < found[1].x).toBe(dir === "ltr");
        // All steps still start at the same height.
        const tops = await stepButtons(page).evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
        expect(new Set(tops).size).toBe(1);
      }
    });

    test("on a 375px phone the dates scroll with their steps", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 700 });
      await open(page, locale);
      const scroller = pathBlocks(page).locator("ol").locator("..");
      const at = async () => ({
        dates: await dateLayout(page),
        scroll: await scroller.evaluate((e) => e.scrollLeft),
      });
      const before = await at();
      expect(before.dates).toHaveLength(2);
      for (const end of [0, -1]) {
        await stepButtons(page).nth(end).focus();
        await stepButtons(page).nth(end).evaluate((b) => b.scrollIntoView({ inline: "center", block: "nearest" }));
        const after = await at();
        for (const date of after.dates) {
          expect(date.offCenter).toBeLessThanOrEqual(1);
          expect(date.above && date.inside).toBe(true);
        }
        await expect(pathBlocks(page).locator("ol > li > p").nth(end)).toBeInViewport();
      }
      expect((await at()).scroll).not.toBe(before.scroll);
      expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });

    for (const width of [1280, 375, 320]) {
      test(`a path with one step shows both dates without overlap at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 700 });
        await open(page, locale, "speaking");
        // The sample data has no such path, so the server's markup for one takes the line's place.
        // It uses the page's own styles, since it is the same component.
        const markup = oneStepLine(locale, written("2027-01-18", locale), written("2027-03-30", locale));
        await pathBlocks(page).locator("ol").evaluate((list, html) => {
          // The new list is named by the page's own title.
          const title = list.getAttribute("aria-labelledby")!;
          list.closest("div.mt-6")!.outerHTML = html.replace('aria-labelledby="invented"', `aria-labelledby="${title}"`);
        }, markup);
        const dates = await dateLayout(page);
        expect(dates.map((d) => d.text)).toEqual([
          `${words.start}|${written("2027-01-18", locale)}`,
          `${words.end}|${written("2027-03-30", locale)}`,
        ]);
        const [start, end] = dates;
        expect(Math.abs(start.x - end.x)).toBeGreaterThanOrEqual((start.width + end.width) / 2);
        expect(start.x < end.x).toBe(dir === "ltr");
        for (const date of dates) expect(date.above && date.inside).toBe(true);
        expect(start.offCenter).toBeLessThanOrEqual(1);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });
    }

    test("the open panel joins its step when the line does not scroll", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const { id, steps } of linePages) {
        await open(page, locale, id);
        for (const index of [0, steps - 1]) {
          await stepButtons(page).nth(index).click();
          expect((await lineState(page, index)).scrolls).toBe(false);
          await expect
            .poll(async () => {
              const button = (await stepButtons(page).nth(index).boundingBox())!;
              const region = (await panel(page).boundingBox())!;
              return Math.abs(button.y + button.height - 2 - region.y);
            })
            .toBeLessThanOrEqual(1);
        }
      }
    });

    test("in forced colors the open step, the panel and the overdue mark can still be seen", async ({ page }) => {
      await page.emulateMedia({ forcedColors: "active" });
      const { steps } = (await load()).path;
      const late = steps.findIndex((step) => step.isOverdue);
      await open(page, locale);
      const borders = () =>
        stepButtons(page).evaluateAll((all) => all.map((b) => getComputedStyle(b).borderTopColor));
      const closed = await borders();
      expect(new Set(closed).size).toBe(1);
      await stepButtons(page).nth(late).click();
      await expect
        .poll(async () => (await borders()).filter((color) => color !== closed[0]).length)
        .toBe(1);
      expect((await borders())[late]).not.toBe(closed[0]);
      await expect(panel(page)).toHaveCSS("border-top-style", "solid");
      await expect(panel(page)).toHaveCSS("border-top-width", "2px");
      await expect(stepButtons(page).nth(late).getByText(words.overdue, { exact: true })).toBeVisible();
      await expect(stepButtons(page).nth(late).locator("svg").last()).toBeVisible();
      // Keyboard focus is outlined.
      await stepButtons(page).nth(late).focus();
      await page.keyboard.press("Tab");
      await expect(stepButtons(page).nth(late + 1)).toBeFocused();
      await expect(stepButtons(page).nth(late + 1)).not.toHaveCSS("outline-style", "none");
    });
  });
}
