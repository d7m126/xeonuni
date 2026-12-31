import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import * as sample from "../prisma/sample-data";
import { omarsDashboard } from "./helpers/people";
import { find, linePages, open, pageName, stepPages } from "./helpers/pages";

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

// The company's month 3: five steps, the current one second (overdue), then a returned one.
const main = { big: "month-3", steps: 5 };
const openMain = (page: Page, locale: string) => open(page, locale, undefined, main.big);

/** The page's one line: of big steps on a path's page, of steps on a big step's page. */
const pathBlocks = (page: Page) => page.locator("main :is(section, article)[aria-labelledby]");
const items = (page: Page) => page.locator("main ol > li > :is(a, button)");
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

for (const { locale, dir, text } of languages) {
  test.describe(`learning path ${locale}`, () => {
    const load = () => omarsDashboard(locale);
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
      await expect(main.getByText(t("progress", { done: "8", count: 26, number: "26" }), { exact: true })).toBeVisible();
      await expect(main.getByText(`${locale === "en" ? "Goal:" : "الهدف:"} ${path.goal}`, { exact: true })).toBeVisible();
      if (locale === "en") await expect(main.getByText("8 of 26 steps done")).toBeVisible();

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

    test("every big step page shows its steps: title and marks on screen, the rest for screen readers", async ({ page }) => {
      const data = await load();
      let overdue = 0;
      let returned = 0;
      for (const target of stepPages) {
        const { path, bigStep } = find(data, target);
        const response = await open(page, locale, target.id, target.big);
        expect(response?.status(), pageName(target)).toBe(200);
        const buttons = stepButtons(page);
        await expect(buttons).toHaveCount(target.steps);

        for (const [index, step] of bigStep.steps.entries()) {
          const button = buttons.nth(index);
          const status = words.status[step.status];
          const dueWord = path.state === "official" ? words.due : words.target;
          const date = step.dueDate ? [`${dueWord} ${written(step.dueDate, locale)}`] : [];
          const marks = [step.isOverdue && words.overdue, !!step.returned && words.returned].filter(Boolean) as string[];
          overdue += Number(step.isOverdue);
          returned += Number(!!step.returned);
          // Screen readers hear everything.
          for (const said of [step.title, status, ...date, ...marks]) {
            await expect(button).toHaveAccessibleName(new RegExp(said.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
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
      }
      expect([overdue, returned]).toEqual([1, 1]);

      await openMain(page, locale);
      const buttons = stepButtons(page);
      // The first step is at the reading start: right in Arabic, left in English.
      const xs = await buttons.evaluateAll((all) => all.map((b) => b.getBoundingClientRect().x));
      expect(xs).toEqual([...xs].sort((a, b) => (dir === "rtl" ? b - a : a - b)));
      expect(new Set(xs).size).toBe(main.steps);
    });

    test("no step is open first; click, Enter and Space open and change the details", async ({ page }) => {
      const errors = watchErrors(page);
      const { steps } = find(await load(), main).bigStep;
      const current = steps.findIndex((step) => step.isCurrent);
      const returned = steps.findIndex((step) => step.returned);
      await openMain(page, locale);
      const buttons = stepButtons(page);

      async function expectSelected(index: number) {
        const step = steps[index];
        const region = panel(page);
        await expect(region).toHaveAccessibleName(step.title);
        await expect(region.getByRole("heading", { level: 2 })).toHaveText(step.title);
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
          const data = await load();
          for (const target of stepPages.filter((p) => !p.id)) {
            const { steps } = find(data, target).bigStep;
            await open(page, locale, undefined, target.big);
            const buttons = stepButtons(page);
            for (const [index, step] of steps.entries()) {
              await expect(buttons.nth(index)).toContainText(written(step.dueDate!, locale));
              await buttons.nth(index).click();
              await expect(panel(page)).toContainText(written(step.dueDate!, locale));
              expect(await page.locator("body").innerText()).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
            }
          }
          expect(errors).toEqual([]);
        });
      });
    }

    for (const width of [320, undefined]) {
      test.describe(width ? `${width}px wide` : "project screen size", () => {
        test("no page scrolls sideways or down on its own, also with each step open", async ({ page }) => {
          const errors = watchErrors(page);
          if (width) await page.setViewportSize({ width, height: 700 });
          for (const target of linePages) {
            await open(page, locale, target.id, target.big);
            expect((await lineState(page, 0, items(page))).verticalOverflow).toBeLessThanOrEqual(0);
            expect(await page.evaluate(() => window.scrollY)).toBe(0);
            expect(await pageOverflow(page), pageName(target)).toBeLessThanOrEqual(0);
            for (const button of await stepButtons(page).all()) {
              await button.click();
              expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
            }
          }
          expect(errors).toEqual([]);
        });

        test("every item on every line is at least 44px in both directions", async ({ page }) => {
          if (width) await page.setViewportSize({ width, height: 700 });
          for (const target of linePages) {
            await open(page, locale, target.id, target.big);
            expect(await items(page).count()).toBeGreaterThan(0);
            for (const item of await items(page).all()) {
              const box = (await item.boundingBox())!;
              expect(box.width, pageName(target)).toBeGreaterThanOrEqual(44);
              expect(box.height, pageName(target)).toBeGreaterThanOrEqual(44);
            }
          }
        });

        test("has no accessibility violations, also with the returned step selected", async ({ page }) => {
          if (width) await page.setViewportSize({ width, height: 700 });
          const { steps } = find(await load(), main).bigStep;
          await openMain(page, locale);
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

    test("lines of big steps and lines of steps have the same structure", async ({ page }) => {
      const shapes = [];
      for (const { id, big } of linePages) {
        await open(page, locale, id, big);
        await expect(pathBlocks(page)).toHaveCount(1);
        shapes.push(
          await pathBlocks(page).evaluate((block) => {
            const list = block.querySelector("ol")!;
            const all = [...list.querySelectorAll("li > a, li > button")];
            return {
              lists: block.querySelectorAll("ol").length,
              labelled: list.getAttribute("aria-labelledby") === block.getAttribute("aria-labelledby"),
              list: list.className,
              items: [...new Set([...list.children].map((li) => `${li.tagName} ${li.className}`))],
              // Marker, title and status come first on every item.
              parts: [...new Set(all.map((item) => {
                const [marker, title, status] = [...item.children];
                return [marker.className, title.firstElementChild?.tagName, status.className].join("|");
              }))],
              // Where the marker sits inside its item.
              markers: [...new Set(all.map((item) => {
                const circle = item.firstElementChild!.getBoundingClientRect();
                return Math.round(circle.top + circle.height / 2 - item.getBoundingClientRect().top);
              }))],
            };
          }),
        );
      }
      expect(shapes).toHaveLength(19);
      expect(shapes[0]).toMatchObject({ lists: 1, labelled: true });
      for (const shape of shapes.slice(1)) expect(shape).toEqual(shapes[0]);
    });

    for (const target of stepPages) {
      test(`${pageName(target)} starts with no step open, and every step opens and closes`, async ({ page }) => {
        const errors = watchErrors(page);
        const { bigStep } = find(await load(), target);
        const { steps } = bigStep;
        await open(page, locale, target.id, target.big);
        const buttons = stepButtons(page);

        async function expectOpen(chosen: number) {
          await expect(buttons).toHaveCount(steps.length);
          await expect(panels(page)).toHaveCount(chosen < 0 ? 0 : 1);
          const panelId = chosen < 0 ? null : await panel(page).getAttribute("id");
          const got = await buttons.evaluateAll((els) =>
            els.map((b) => [b.getAttribute("aria-expanded"), b.getAttribute("aria-controls")]),
          );
          expect(got).toEqual(steps.map((_, i) => [String(i === chosen), i === chosen ? panelId : null]));
          if (chosen >= 0) await expect(panel(page)).toHaveAccessibleName(steps[chosen].title);
          expect(await idProblems(page)).toEqual({ repeated: [], missing: [] });
        }

        await expectOpen(-1);
        for (const index of steps.keys()) {
          for (const use of ["click", "Enter", "Space"]) {
            const press = () => (use === "click" ? buttons.nth(index).click() : buttons.nth(index).press(use));
            await press();
            await expectOpen(index);
            await press();
            await expectOpen(-1);
          }
        }
        expect(errors).toEqual([]);
      });
    }

    test("every step's details show its own status, date, notes and link", async ({ page }) => {
      const errors = watchErrors(page);
      const data = await load();
      let notes = 0;
      let links = 0;
      let sent = 0;
      for (const target of stepPages) {
        const { path: p, bigStep } = find(data, target);
        await open(page, locale, target.id, target.big);
        const official = p.state === "official";
        const word = official ? words.due : words.target;
        const wrong = official ? words.target : words.due;
        for (const [index, step] of bigStep.steps.entries()) {
          const button = stepButtons(page).nth(index);
          if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
          const region = panel(page);
          await expect(region).toHaveAccessibleName(step.title);
          await expect(region.getByRole("heading", { level: 2 })).toHaveText(step.title);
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
          // The step's own link, then what was sent for review, in that order.
          const hrefs = [step.link, step.submission?.link].filter(Boolean) as string[];
          const links_ = region.getByRole("link");
          await expect(links_).toHaveCount(hrefs.length);
          for (const [place, href] of hrefs.entries()) {
            const link = links_.nth(place);
            expect(href).toMatch(/^https?:\/\//);
            await expect(link).toHaveAttribute("href", href);
            await expect(link).toHaveAttribute("target", "_blank");
            await expect(link).toHaveAttribute("rel", "noopener noreferrer");
            expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          }
          if (step.submission?.link) sent++;
          if (step.link) {
            links++;
            await expect(links_.first()).toHaveAccessibleName(words.link);
          }
          if (hrefs.length > 0) {
            // The keyboard reaches them: on from the end of the line.
            await stepButtons(page).last().focus();
            for (const place of hrefs.keys()) {
              await page.keyboard.press("Tab");
              await expect(links_.nth(place)).toBeFocused();
            }
          }
        }
        expect(await idProblems(page)).toEqual({ repeated: [], missing: [] });
      }
      // Every one of Omar's links in the sample data was looked at.
      const sampleLinks = sample.paths
        .filter((path) => path.traineeId === "omar")
        .flatMap((path) => path.bigSteps.flatMap((bigStep) => bigStep.steps.filter((step) => step.link)));
      expect([notes, links]).toEqual([1, sampleLinks.length]);
      // Week 9 waits, week 11 was returned, and one step of the design track waits.
      expect(sent).toBe(3);
      expect(errors).toEqual([]);
    });

    for (const width of [320, undefined]) {
      for (const target of linePages) {
        test(`${pageName(target)}: the line works with the keyboard, at ${width ? `${width}px` : "the project screen size"}`, async ({ page }) => {
          const errors = watchErrors(page);
          if (width) await page.setViewportSize({ width, height: 700 });
          await open(page, locale, target.id, target.big);
          const count = await items(page).count();
          // Skip link, home link, language switch, "view as", then the link back, or
          // "Who can see this?" on the dashboard.
          for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
          for (let index = 0; index < count; index++) {
            await page.keyboard.press("Tab");
            await expect(items(page).nth(index)).toBeFocused();
            await expect(items(page).nth(index)).toBeInViewport();
            await expect.poll(async () => (await lineState(page, index, items(page))).inside).toBe(true);
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          }
          // Shift+Tab goes back.
          if (count > 1) {
            await page.keyboard.press("Shift+Tab");
            await expect(items(page).nth(count - 2)).toBeFocused();
            await expect.poll(async () => (await lineState(page, count - 2, items(page))).inside).toBe(true);
          }
          expect(errors).toEqual([]);
        });
      }
    }

    /** Where the start and end dates sit compared with the first and last step. */
    const dateLayout = (page: Page) =>
      pathBlocks(page).locator("ol").evaluate((list) =>
        [...list.querySelectorAll(":scope > li")].flatMap((li, index) => {
          const button = li.querySelector(":scope > :is(a, button)")!.getBoundingClientRect();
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

    test("start and end dates are centered above the first and last item of every line at 1280px", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const data = await load();
      for (const target of linePages) {
        const { id, big } = target;
        const path = id ? data.tracks.find((t) => t.id === id)! : data.path;
        const bigStep = path.bigSteps.find((b) => b.id === big);
        const count = bigStep ? bigStep.steps.length : path.bigSteps.length;
        const start = bigStep ? bigStep.startDate : path.startDate;
        const end = bigStep ? bigStep.endDate : path.bigSteps.at(-1)!.endDate;
        await open(page, locale, id, big);
        const expected = [
          ...(start ? [[0, `${words.start}|${written(start, locale)}`]] : []),
          ...(end ? [[count - 1, `${words.end}|${written(end, locale)}`]] : []),
        ];
        const found = await dateLayout(page);
        expect(found.map((d) => [d.index, d.text]), pageName(target)).toEqual(expected);
        for (const date of found) {
          // A lone item carries both dates side by side, centered as a pair.
          expect(date.offCenter, pageName(target)).toBeLessThanOrEqual(1);
          expect(date.above && date.inside && date.width > 1, pageName(target)).toBe(true);
        }
        if (found.length === 2) expect(found[0].x < found[1].x).toBe(dir === "ltr");
        // All items still start at the same height.
        const tops = await items(page).evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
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
        await items(page).nth(end).focus();
        await items(page).nth(end).evaluate((b) => b.scrollIntoView({ inline: "center", block: "nearest" }));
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
      test(`a line with one step shows both dates without overlap at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 700 });
        const data = await load();
        for (const target of [{ id: "testing-habits", big: "use" }, { id: "speaking", big: "present-talk" }]) {
          const { bigStep } = find(data, target);
          await open(page, locale, target.id, target.big);
          await expect(stepButtons(page)).toHaveCount(1);
          const dates = await dateLayout(page);
          expect(dates.map((d) => d.text)).toEqual([
            `${words.start}|${written(bigStep.startDate!, locale)}`,
            `${words.end}|${written(bigStep.endDate!, locale)}`,
          ]);
          const [start, end] = dates;
          expect(Math.abs(start.x - end.x)).toBeGreaterThanOrEqual((start.width + end.width) / 2);
          expect(start.x < end.x).toBe(dir === "ltr");
          for (const date of dates) expect(date.above && date.inside).toBe(true);
          expect(start.offCenter).toBeLessThanOrEqual(1);
          expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        }
      });
    }

    test("in forced colors the big step's marks and focus can still be seen", async ({ page }) => {
      await page.emulateMedia({ forcedColors: "active" });
      await open(page, locale);
      const link = items(page).nth(2);
      for (const word of [words.overdueStep, words.returnedStep]) {
        await expect(link.getByText(word, { exact: true })).toBeVisible();
      }
      await expect(link.locator("svg").last()).toBeVisible();
      await items(page).first().focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      await expect(link).not.toHaveCSS("outline-style", "none");
    });

    test("the open panel joins its step when the line does not scroll", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      for (const { id, big, steps } of stepPages) {
        await open(page, locale, id, big);
        for (const index of new Set([0, steps - 1])) {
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
      const { steps } = find(await load(), main).bigStep;
      const late = steps.findIndex((step) => step.isOverdue);
      await openMain(page, locale);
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
