// A path's page links its big steps; each big step has its own page.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { omarsDashboard } from "./helpers/people";
import { address, find, open, pageName, pathPages, stepPages } from "./helpers/pages";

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

const links = (page: Page) => page.locator("main ol > li > a");
const items = (page: Page) => page.locator("main ol > li > :is(a, button)");
const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** A block of the page, by its level-2 heading, as visible lines of text. */
const section = (page: Page, title: string) =>
  page.locator("main section").filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) }).last();
const lines = async (page: Page, title: string) =>
  (await section(page, title).innerText()).split("\n").map((line) => line.trim()).filter(Boolean);

/** What is cut by an edge of the line, and dates that stick out of their item. */
const cuts = (page: Page) =>
  page.locator("main ol").evaluate((list) => {
    const view = list.parentElement!.getBoundingClientRect();
    let whole = 0;
    const cut: string[] = [];
    for (const li of list.children) {
      const box = li.getBoundingClientRect();
      const inside = box.left >= view.left - 1 && box.right <= view.right + 1;
      const outside = box.right <= view.left + 1 || box.left >= view.right - 1;
      if (inside) whole++;
      else if (!outside) cut.push(li.textContent!);
      for (const date of li.querySelectorAll(":scope > p span")) {
        const d = date.getBoundingClientRect();
        if (d.left < box.left - 1 || d.right > box.right + 1) cut.push(date.textContent!);
      }
    }
    return { whole, cut };
  });

/** How far the item's start edge is from the line's, in the reading direction. */
const fromStartEdge = (page: Page, index: number) =>
  page.locator("main ol").evaluate((list, i) => {
    const view = list.parentElement!.getBoundingClientRect();
    const box = list.children[i].getBoundingClientRect();
    return getComputedStyle(list).direction === "rtl" ? view.right - box.right : box.left - view.left;
  }, index);

for (const { locale, dir, text, other } of languages) {
  const load = () => omarsDashboard(locale);
  const messages = text as typeof en;
  const goal = locale === "en" ? "Goal:" : "الهدف:";
  const words = text.learningPath;

  test.describe(`big steps on a path's page ${locale}`, () => {
    for (const { id, items: count } of pathPages) {
      test(`${id ?? "dashboard"}: goal, links with progress and marks, no step or panel`, async ({ page }) => {
        const errors = watchErrors(page);
        const data = await load();
        const path = id ? data.tracks.find((t) => t.id === id)! : data.path;
        await open(page, locale, id);
        await expect(page.getByText(`${goal} ${path.goal}`, { exact: true })).toBeVisible();
        await expect(links(page)).toHaveCount(count);
        await expect(page.locator('main ol button, main [role="region"], main [aria-expanded]')).toHaveCount(0);
        const t = createTranslator({ locale, messages, namespace: "learningPath" });
        for (const [index, bigStep] of path.bigSteps.entries()) {
          const link = links(page).nth(index);
          await expect(link).toHaveAttribute("href", address(locale, id, bigStep.id));
          const marks = [
            bigStep.steps.some((s) => s.isOverdue) && words.overdueStep,
            bigStep.steps.some((s) => s.returned) && words.returnedStep,
          ].filter(Boolean) as string[];
          const progress = t("doneOf", { done: String(bigStep.progress.done), total: String(bigStep.progress.total) });
          for (const word of [bigStep.title, words.status[bigStep.status], progress, ...marks]) {
            await expect(link).toHaveAccessibleName(new RegExp(word));
          }
          await expect(link.getByText(progress, { exact: true })).toBeVisible();
          for (const word of [words.overdueStep, words.returnedStep]) {
            await expect(link.getByText(word, { exact: true })).toHaveCount(marks.includes(word) ? 1 : 0);
          }
          if (bigStep.isCurrent) await expect(link).toHaveAttribute("aria-current", "step");
          else await expect(link).not.toHaveAttribute("aria-current");
        }
        if (!id) {
          expect(await links(page).nth(1).innerText()).toContain(locale === "en" ? "0 of 3 done" : "أُنجز 0 من 3");
        }
        expect(errors).toEqual([]);
      });
    }

    for (const width of [320, undefined]) {
      for (const use of ["a click near the bottom corner", "the keyboard"]) {
        test(`every big step opens by ${use} on the whole item, at ${width ? `${width}px` : "the project screen size"}`, async ({ page }) => {
          const errors = watchErrors(page);
          if (width) await page.setViewportSize({ width, height: 700 });
          const data = await load();
          for (const target of stepPages) {
            const { path, bigStep } = find(data, target);
            const index = path.bigSteps.indexOf(bigStep);
            await open(page, locale, target.id);
            const link = links(page).nth(index);
            if (use === "the keyboard") {
              // Skip link, home link, language switch, "view as", then the link back on a track page
              // or "Who can see this?" on the dashboard.
              for (let i = 0; i < 5 + index + 1; i++) await page.keyboard.press("Tab");
              await expect(link).toBeFocused();
              await expect(link).toBeInViewport();
              await page.keyboard.press("Enter");
            } else {
              await link.scrollIntoViewIfNeeded();
              const box = (await link.boundingBox())!;
              expect(box.width).toBeGreaterThanOrEqual(44);
              expect(box.height).toBeGreaterThanOrEqual(44);
              await link.click({ position: { x: dir === "rtl" ? 10 : box.width - 10, y: box.height - 6 } });
            }
            await expect(page).toHaveURL(address(locale, target.id, target.big));
            await expect(page.getByRole("heading", { level: 1 })).toHaveText(bigStep.title);
          }
          expect(errors).toEqual([]);
        });
      }
    }
  });

  test.describe(`big step pages ${locale}`, () => {
    for (const target of stepPages) {
      test(`${pageName(target)}: title, kind, progress, way back and only its own sections`, async ({ page }) => {
        const errors = watchErrors(page);
        const data = await load();
        const { path, bigStep } = find(data, target);
        const response = await open(page, locale, target.id, target.big);
        expect(response?.status()).toBe(200);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("html")).toHaveAttribute("dir", dir);
        await expect(page).toHaveTitle(`${bigStep.title} | ${text.app.name}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(bigStep.title);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        const main = page.getByRole("main");
        await expect(main.getByText(text.pathBlock.bigStep, { exact: true })).toBeVisible();
        const d = createTranslator({ locale, messages, namespace: "dashboard" });
        const { done, total } = bigStep.progress;
        await expect(main.getByText(d("progress", { done: String(done), count: total, number: String(total) }), { exact: true })).toBeVisible();

        const back = main.getByRole("link");
        await expect(back).toHaveCount(1);
        const p = createTranslator({ locale, messages, namespace: "pathBlock" });
        await expect(back).toHaveAccessibleName(p("backTo", { title: path.title }));
        await expect(back).toHaveAttribute("href", address(locale, target.id));
        expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        const flip = await back.locator("svg").evaluate((e) => getComputedStyle(e).scale);
        expect(flip.startsWith("-1")).toBe(dir === "rtl");

        // What to do now: this big step's current step, or that there is none here.
        const current = bigStep.steps.find((s) => s.isCurrent);
        const now = await lines(page, text.nextStep.title);
        if (current) expect(now).toContain(current.title);
        else {
          const none = bigStep.status === "done" ? text.nextStep.allDone : text.nextStep.waitingBigStep;
          expect(now.slice(0, 2)).toEqual([text.nextStep.title, none]);
        }
        // Nothing about another big step's steps.
        const seen = await main.innerText();
        for (const step of path.steps.filter((s) => !bigStep.steps.includes(s))) {
          expect(seen).not.toContain(step.title);
          if (step.returned) expect(seen).not.toContain(step.returned.comment);
          if (step.hint) expect(seen).not.toContain(step.hint.text);
        }

        // Feedback, hint and skills, as this big step has them.
        const has = {
          "get-ready": { feedback: true, skills: [] },
          "web-pages": { feedback: true, skills: ["accessibility", "css", "typescript"] },
          "data-tests": { feedback: false, skills: ["typescript"] },
          basics: { feedback: false, skills: ["accessibility"] },
          use: { feedback: false, skills: ["accessibility"] },
        }[target.big] ?? { feedback: false, skills: [] };
        await expect(page.getByRole("heading", { name: text.feedback.title })).toHaveCount(has.feedback ? 1 : 0);
        if (has.feedback) {
          const quote = target.big === "web-pages"
            ? path.steps.find((s) => s.returned)!.returned!.comment
            : "رسائل الحفظ التي كتبتها واضحة ويسهل تتبّعها."; // typed in Arabic, shown as typed
          const mentor = locale === "en" ? "Khalid Nasser" : "خالد ناصر";
          expect(await lines(page, text.feedback.title)).toEqual([text.feedback.title, quote, mentor]);
        }
        const hinted = current?.hint;
        await expect(page.getByRole("heading", { name: text.feedback.hintTitle })).toHaveCount(hinted ? 1 : 0);
        if (hinted) {
          expect(await lines(page, text.feedback.hintTitle)).toEqual([text.feedback.hintTitle, current!.title, hinted.text, hinted.authorName]);
        }
        await expect(page.getByRole("heading", { name: text.skillGaps.title })).toHaveCount(has.skills.length ? 1 : 0);
        if (has.skills.length) {
          await expect(section(page, text.skillGaps.title).getByRole("heading", { level: 3 })).toHaveText(
            has.skills.map((skill) => data.skillGaps.find((g) => g.id === skill)!.name),
          );
        }
        await expect(page.getByRole("heading", { name: text.tracks.title })).toHaveCount(0);

        // Only an official path is ever late.
        if (path.state !== "official") {
          expect(seen).not.toContain(words.overdue);
          expect(seen).not.toContain(words.due);
          if (current?.dueDate) expect(now.join("\n")).toContain(text.nextStep.targetDate.split("{")[0]);
        }
        expect(await page.locator("body").innerText()).not.toMatch(/\b(learningPath|pathBlock|nextStep|feedback|skillGaps)\.\w+/);
        expect(errors).toEqual([]);
      });

      test(`${pageName(target)}: the way back and the language switch`, async ({ page }) => {
        const errors = watchErrors(page);
        const { path } = find(await load(), target);
        const next = find(await omarsDashboard(other.locale), target).bigStep;
        await open(page, locale, target.id, target.big);
        await page.getByRole("link", { name: other.name }).click();
        await expect(page).toHaveURL(address(other.locale, target.id, target.big));
        await expect(page.locator("html")).toHaveAttribute("dir", other.dir);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(next.title);
        await expect(page).toHaveTitle(`${next.title} | ${other.text.app.name}`);

        for (const use of ["click", "keyboard"]) {
          await open(page, locale, target.id, target.big);
          const back = page.getByRole("main").getByRole("link");
          if (use === "click") await back.click();
          else {
            for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
            await expect(back).toBeFocused();
            await page.keyboard.press("Enter");
          }
          await expect(page).toHaveURL(address(locale, target.id));
          await expect(page.getByRole("heading", { name: path.title, exact: true })).toBeVisible();
        }
        expect(errors).toEqual([]);
      });
    }

    for (const id of [undefined, "speaking"]) {
      test(`the language switch keeps ${id ?? "the dashboard"}`, async ({ page }) => {
        await open(page, locale, id);
        await page.getByRole("link", { name: other.name }).click();
        await expect(page).toHaveURL(address(other.locale, id));
        await expect(page.locator("html")).toHaveAttribute("dir", other.dir);
      });
    }

    test("big step pages are rendered for each request, not at build time", async ({ request }, testInfo) => {
      test.skip(testInfo.project.name !== "computer", "does not depend on the screen size");
      const manifest = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
      expect(Object.keys(manifest.routes)).toContain(`/${locale}`);
      for (const { id, big } of stepPages) {
        expect(Object.keys(manifest.routes)).not.toContain(address(locale, id, big));
        const response = await request.get(address(locale, id, big));
        expect(response.status()).toBe(200);
        expect(response.headers()["cache-control"]).toContain("no-store");
        expect(response.headers()["x-nextjs-prerender"]).toBeUndefined();
      }
    });

    for (const [name, path] of [
      ["an unknown big step", "steps/nope"],
      ["a step's id", "steps/form"],
      ["__proto__", "steps/__proto__"],
      ["a track's big step on the main path", "steps/basics"],
      ["no big step", "steps"],
      ["an unknown big step of a track", "tracks/design/nope"],
      ["another track's big step", "tracks/design/prepare"],
      ["the main path's big step on a track", "tracks/design/get-ready"],
      ["an unknown track", "tracks/nope/basics"],
      ["the company path as a track", "tracks/company/get-ready"],
      ["one level too many", "tracks/design/basics/color"],
    ]) {
      test(`${name} gives the translated not-found page`, async ({ page }) => {
        const errors = watchErrors(page);
        const response = await page.goto(`/${locale}/dashboard/${path}`);
        await page.waitForLoadState("networkidle");
        expect(response?.status()).toBe(404);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("html")).toHaveAttribute("dir", dir);
        await expect(page).toHaveTitle(text.app.name);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.notFound.title);
        await expect(page.getByText(text.notFound.description, { exact: true })).toBeVisible();
        await expect(page.locator("main ol, main section, main article")).toHaveCount(0);
        // The browser itself reports the 404; nothing else may be logged.
        expect(errors.filter((error) => !/status of 404/.test(error))).toEqual([]);
        await page.getByRole("link", { name: other.name }).click();
        await expect(page).toHaveURL(`/${other.locale}/dashboard/${path}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(other.text.notFound.title);
      });
    }

    test("the not-found page of a big step fits and is accessible at 320px", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto(`/${locale}/dashboard/tracks/design/nope`);
      expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });

  test.describe(`lines on a phone ${locale}`, () => {
    for (const width of [375, 360]) {
      test(`three items fit at ${width}px, and no item or date is cut`, async ({ page }) => {
        await page.setViewportSize({ width, height: 700 });
        for (const target of [...pathPages.map((p) => ({ id: p.id, big: undefined })), ...stepPages]) {
          await open(page, locale, target.id, target.big);
          const count = await items(page).count();
          const state = await cuts(page);
          expect(state, pageName(target)).toEqual({ whole: Math.min(count, 3), cut: [] });
          expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          // Scrolled to the far end, the start edge still cuts nothing.
          await items(page).last().focus();
          await page.keyboard.press("Shift+Tab");
          await page.keyboard.press("Tab");
          await expect.poll(async () => await cuts(page), pageName(target)).toEqual({ whole: Math.min(count, 3), cut: [] });
        }
      });

      test(`the line starts at the item before the current one at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 700 });
        const errors = watchErrors(page);
        // In the sample data every current item is first or second, so the start is the first item.
        for (const target of [{ big: undefined }, { big: "web-pages" }]) {
          await open(page, locale, undefined, target.big);
          await expect(page.locator("main li[data-anchor]")).toHaveCount(1);
          await expect(page.locator("main li").first()).toHaveAttribute("data-anchor", "true");
          await expect.poll(async () => Math.abs(await fromStartEdge(page, 0))).toBeLessThanOrEqual(1);
        }
        // To see the line scroll, the mark is moved to the second of four items before the
        // page's scripts run, as if the third were current.
        await page.addInitScript(() => {
          new MutationObserver((_, observer) => {
            const list = document.querySelector("main ol");
            // The whole list is there once something follows it.
            if (!list || list.children.length < 4) return;
            list.querySelector("[data-anchor]")?.removeAttribute("data-anchor");
            list.children[1].setAttribute("data-anchor", "true");
            observer.disconnect();
          }).observe(document, { childList: true, subtree: true });
        });
        await open(page, locale);
        await expect.poll(async () => Math.abs(await fromStartEdge(page, 1))).toBeLessThanOrEqual(1);
        // Snapping does not move it afterwards.
        await page.waitForTimeout(500);
        expect(Math.abs(await fromStartEdge(page, 1))).toBeLessThanOrEqual(1);
        expect(await cuts(page)).toEqual({ whole: 3, cut: [] });
        // Right to left in Arabic: the next item is on the reading side.
        const [first, second] = await links(page).evaluateAll((all) => all.map((a) => a.getBoundingClientRect().x));
        expect(second < first).toBe(dir === "rtl");
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
        expect(errors).toEqual([]);
      });
    }

    test("a partial swipe settles on an item's edge, and Tab still shows the whole item, at 375px", async ({ page }) => {
      const errors = watchErrors(page);
      await page.setViewportSize({ width: 375, height: 700 });
      // The company's line of four big steps is the sample line that scrolls.
      await open(page, locale);
      const scroller = page.locator("main ol").locator("..");
      const item = (await items(page).first().locator("..").boundingBox())!.width;
      const position = () => scroller.evaluate((e) => Math.abs(e.scrollLeft));
      // A swipe that lets go this far from the reading start. An absolute position has no
      // direction of its own, so the browser picks the nearest edge, as after a slow drag.
      const release = (at: number) =>
        scroller.evaluate(
          (e, x) => e.scrollTo({ left: x, behavior: "instant" }),
          dir === "rtl" ? -at : at,
        );
      // The opening position holds.
      await page.waitForTimeout(500);
      expect(await position()).toBeLessThanOrEqual(1);
      for (const [to, rests] of [
        [0.3, 0],
        [0.7, 1],
        [0.8, 1],
        [0.2, 0],
      ]) {
        await release(item * to);
        await expect
          .poll(async () => Math.abs((await position()) - item * rests), `released at ${to} of an item`)
          .toBeLessThanOrEqual(1);
        expect(await cuts(page)).toEqual({ whole: 3, cut: [] });
      }
      // Skip link, home link, language switch, "view as", "Who can see this?", then the big steps.
      for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
      for (const [key, index] of [["Tab", 0], ["Tab", 1], ["Tab", 2], ["Tab", 3], ["Shift+Tab", 2], ["Shift+Tab", 1], ["Shift+Tab", 0]] as const) {
        await page.keyboard.press(key);
        await expect(items(page).nth(index)).toBeFocused();
        await expect.poll(async () => (await cuts(page)).cut).toEqual([]);
        const inside = await items(page).nth(index).evaluate((a) => {
          const view = a.closest("ol")!.parentElement!.getBoundingClientRect();
          const box = a.getBoundingClientRect();
          return box.left >= view.left - 1 && box.right <= view.right + 1;
        });
        expect(inside, `${key} to item ${index + 1}`).toBe(true);
      }
      expect(errors).toEqual([]);
    });

    test("no line's page scrolls sideways at 320px, and items are whole", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      for (const target of [...pathPages.map((p) => ({ id: p.id, big: undefined })), ...stepPages]) {
        await open(page, locale, target.id, target.big);
        expect(await pageOverflow(page), pageName(target)).toBeLessThanOrEqual(0);
        expect((await cuts(page)).cut, pageName(target)).toEqual([]);
      }
    });
  });
}
