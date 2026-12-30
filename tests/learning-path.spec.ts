import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { getTraineeDashboard } from "../src/lib/dashboard/get-trainee-dashboard";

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

async function open(page: Page, locale: string) {
  const response = await page.goto(`/${locale}/dashboard`);
  // Clicks do nothing until the page's scripts have run.
  await page.waitForLoadState("networkidle");
  return response;
}

const stepButtons = (page: Page) => page.getByRole("main").getByRole("listitem").getByRole("button");
const panel = (page: Page) => page.getByRole("main").getByRole("region").last();

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** How the line of steps scrolls, and whether the given step is inside its visible part. */
function lineState(page: Page, index: number) {
  return stepButtons(page)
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
      await expect(main.getByText(text.dashboard.companyPath, { exact: true })).toBeVisible();
      await expect(main.getByText(t("progress", { done: "2", count: 8, number: "8" }), { exact: true })).toBeVisible();
      await expect(main.getByText(t("weeks", { count: 12, number: "12" }), { exact: true })).toBeVisible();
      if (locale === "en") await expect(main.getByText("2 of 8 steps done")).toBeVisible();

      // No untranslated key names on screen.
      expect(await page.locator("body").innerText()).not.toMatch(/\b(dashboard|learningPath|home)\.\w+/);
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

    test("shows 8 steps in order with their status, date and marks in words", async ({ page }) => {
      const { steps } = (await load()).path;
      await open(page, locale);
      const buttons = stepButtons(page);
      await expect(buttons).toHaveCount(8);

      for (const [index, step] of steps.entries()) {
        const button = buttons.nth(index);
        await expect(button).toContainText(step.title);
        await expect(button.getByText(words.status[step.status], { exact: true })).toBeVisible();
        await expect(button).toContainText(written(step.dueDate, locale));
        for (const [shown, word] of [
          [step.isCurrent, words.current],
          [step.isOverdue, words.overdue],
          [!!step.returned, words.returned],
        ] as const) {
          await expect(button.getByText(word, { exact: true })).toHaveCount(shown ? 1 : 0);
          if (shown) await expect(button.getByText(word, { exact: true })).toBeVisible();
        }
        if (step.isCurrent) await expect(button).toHaveAttribute("aria-current", "step");
        else await expect(button).not.toHaveAttribute("aria-current");
      }
      for (const status of Object.values(words.status)) {
        await expect(buttons.getByText(status, { exact: true }).first()).toBeVisible();
      }
      expect(steps.filter((step) => step.isOverdue)).toHaveLength(1);
      expect(steps.filter((step) => step.returned)).toHaveLength(1);

      // The first step is at the reading start: right in Arabic, left in English.
      const xs = await buttons.evaluateAll((all) => all.map((b) => b.getBoundingClientRect().x));
      expect(xs).toEqual([...xs].sort((a, b) => (dir === "rtl" ? b - a : a - b)));
      expect(new Set(xs).size).toBe(8);
    });

    test("current step is open first; click, Enter and Space change the details", async ({ page }) => {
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
        await expect(region.getByText(step.description, { exact: true })).toBeVisible();
        await expect(region.getByText(words.status[step.status], { exact: true })).toBeVisible();
        await expect(region.getByText(written(step.dueDate, locale), { exact: true })).toBeVisible();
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
        const pressed = await buttons.evaluateAll((all) => all.map((b) => b.getAttribute("aria-pressed")));
        expect(pressed).toEqual(steps.map((_, i) => String(i === index)));
        await expect(buttons.nth(index)).toHaveAttribute("aria-controls", (await region.getAttribute("id"))!);
        // Selecting another step does not move the "current" mark.
        await expect(buttons.nth(current)).toHaveAttribute("aria-current", "step");
      }

      await expectSelected(current);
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
      await page.keyboard.press("Space"); // pressing the selected step again keeps it open
      await expectSelected(1);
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
            await expect(buttons.nth(index)).toContainText(written(step.dueDate, locale));
            await buttons.nth(index).click();
            await expect(panel(page)).toContainText(written(step.dueDate, locale));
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
          await open(page, locale);
          await expect(stepButtons(page)).toHaveCount(8);
          for (const button of await stepButtons(page).all()) {
            const box = (await button.boundingBox())!;
            expect(box.width).toBeGreaterThanOrEqual(44);
            expect(box.height).toBeGreaterThanOrEqual(44);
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

    test("switching language keeps the dashboard and shows the current step", async ({ page }) => {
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
      await expect(stepButtons(page).nth(current)).toContainText(other.text.learningPath.current);
      // Whichever step stays selected, the line and the details must agree.
      const pressed = page.getByRole("main").locator('button[aria-pressed="true"]');
      await expect(pressed).toHaveCount(1);
      await expect(pressed).toContainText(await panel(page).getByRole("heading", { level: 3 }).innerText());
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
  });
}
