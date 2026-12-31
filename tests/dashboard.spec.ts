import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { omarsDashboard } from "./helpers/people";
import { find, linePages, open, pageName, pathPages, stepPages, trackPages } from "./helpers/pages";

const languages = [
  { locale: "en", dir: "ltr", text: en },
  { locale: "ar", dir: "rtl", text: ar },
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

const dayNumber = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
};

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || /hydrat/i.test(message.text())) errors.push(message.text());
  });
  return errors;
}

/** The dashboard block whose level-2 heading has this name. */
const block = (page: Page, title: string) =>
  page
    .getByRole("main")
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) });

const pathBlocks = (page: Page) => page.locator("main :is(section, article)[aria-labelledby]");
const stepButtons = (page: Page) => page.locator("main ol > li > button");
const bigLinks = (page: Page) => page.locator("main ol > li > a");

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const headingLevels = (page: Page) =>
  page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((all) => all.map((h) => Number(h.tagName[1])));

function expectNoSkippedLevel(levels: number[]) {
  expect(levels[0]).toBe(1);
  levels.forEach((level, i) => expect(level, `heading ${i + 1} of ${levels}`).toBeLessThanOrEqual((levels[i - 1] ?? 0) + 1));
}

for (const { locale, text } of languages) {
  test.describe(`dashboard sections ${locale}`, () => {
    const load = () => omarsDashboard(locale);
    const messages = text as typeof en;

    test("sections are in order and heading levels never skip", async ({ page }) => {
      const errors = watchErrors(page);
      const { path } = await load();
      await open(page, locale);

      const titles = [
        path.title,
        text.nextStep.title,
        text.feedback.title,
        text.feedback.hintTitle,
        text.skillGaps.title,
        text.tracks.title,
      ];
      await expect(page.getByRole("heading", { level: 2 })).toHaveText(titles);
      // On screen too: one below the other, except the skills, which sit beside the feedback when wide.
      const [first, now, feedback, hint, skills, tracks] = await Promise.all(
        (await page.getByRole("heading", { level: 2 }).all()).map(async (h) => (await h.boundingBox())!),
      );
      const wide = page.viewportSize()!.width >= 768;
      expect(now.y).toBeGreaterThan(first.y);
      expect(feedback.y).toBeGreaterThan(now.y);
      expect(hint.y).toBeGreaterThan(feedback.y);
      if (wide) expect(Math.abs(skills.y - feedback.y)).toBeLessThanOrEqual(1);
      else expect(skills.y).toBeGreaterThan(hint.y);
      expect(tracks.y).toBeGreaterThan(Math.max(skills.y, hint.y));

      expectNoSkippedLevel(await headingLevels(page));
      for (const { id, big } of linePages) {
        await open(page, locale, id, big);
        expectNoSkippedLevel(await headingLevels(page));
        for (const step of await stepButtons(page).all()) {
          await step.click();
          expectNoSkippedLevel(await headingLevels(page));
        }
      }
      expect(errors).toEqual([]);
    });

    test("what to do now says how late once, the deadline and the returned step", async ({ page }) => {
      const { today, path } = await load();
      const current = path.steps.find((step) => step.isCurrent)!;
      const returned = path.steps.find((step) => step.returned)!;
      expect(current.isOverdue).toBe(true);
      expect(dayNumber(today) - dayNumber(current.dueDate!)).toBe(3);
      await open(page, locale);
      const section = block(page, text.nextStep.title);
      const t = createTranslator({ locale, messages, namespace: "nextStep" });

      expect(text.nextStep.title).toBe(locale === "en" ? "What to do now" : "المطلوب الآن");
      await expect(section.getByText(current.title, { exact: true })).toBeVisible();
      const late = t("late", { count: 3, number: "3" });
      expect(late).toBe(locale === "en" ? "3 days late" : "متأخرة 3 أيام");
      await expect(section.getByText(late, { exact: true })).toBeVisible();
      await expect(section.getByText(late, { exact: true }).locator("svg[aria-hidden]")).toHaveCount(1);
      await expect(section.getByText(text.learningPath.overdue, { exact: true })).toHaveCount(0);
      expect((await section.innerText()).split(late)).toHaveLength(2);
      await expect(section.getByText(t("dueDate", { date: written(current.dueDate!, locale) }), { exact: true })).toBeVisible();
      await expect(section.getByText(t("returned", { title: returned.title }), { exact: true })).toBeVisible();
    });

    test("no page mentions a check-in", async ({ page }) => {
      for (const { id, big } of linePages) {
        await open(page, locale, id, big);
        await expect(page.locator("body")).not.toContainText(locale === "en" ? /check-?in/i : /المتابعة الأسبوعية/);
      }
    });

    /** A block's visible text, one line per element. */
    const blockLines = async (page: Page, title: string) =>
      (await block(page, title).innerText()).split("\n").map((line) => line.trim()).filter(Boolean);

    test("latest feedback shows the comment and the mentor's name only", async ({ page }) => {
      await open(page, locale);
      // The returned step's comment, typed in English, is the newest.
      expect(await blockLines(page, text.feedback.title)).toEqual([
        text.feedback.title,
        "Good start. The menu still cannot be opened with the keyboard. Please fix it and send it again.",
        locale === "en" ? "Khalid Nasser" : "خالد ناصر",
      ]);
    });

    test("the hint names the current step and shows its text and author", async ({ page }) => {
      const { path } = await load();
      const { hint, title } = path.steps.find((step) => step.isCurrent)!;
      await open(page, locale);
      expect(await blockLines(page, text.feedback.hintTitle)).toEqual([text.feedback.hintTitle, title, hint!.text, hint!.authorName]);
      await expect(page.getByRole("heading", { name: text.feedback.hintTitle })).toHaveCount(1);
    });

    test("skills to improve: 3 lines with the level and the required one, largest gap first", async ({ page }) => {
      const { skillGaps } = await load();
      await open(page, locale);
      const section = block(page, text.skillGaps.title);

      expect(skillGaps.map((s) => s.id)).toEqual(["accessibility", "css", "typescript"]);
      const line = (have: number, need: number) =>
        locale === "en" ? `Level ${have}, needs ${need}` : `المستوى ${have}، والمطلوب ${need}`;
      const levels = [line(1, 3), line(2, 3), line(1, 2)];
      expect(await blockLines(page, text.skillGaps.title)).toEqual([
        text.skillGaps.title,
        ...skillGaps.flatMap((skill, i) => [skill.name, levels[i]]),
      ]);
      await expect(section.getByRole("heading", { level: 3 })).toHaveText(skillGaps.map((s) => s.name));
      await expect(section.getByRole("listitem")).toHaveCount(3);
      // No bars, ratings table or self-rating.
      await expect(section.locator("dl, dt, dd, svg")).toHaveCount(0);
    });

    for (const { id, items: count } of trackPages) {
      test(`the ${id} page shows its progress, next step, state and who can see it`, async ({ page }) => {
        const { tracks } = await load();
        const track = tracks.find((t) => t.id === id)!;
        await open(page, locale, id);
        const t = createTranslator({ locale, messages, namespace: "tracks" });
        const d = createTranslator({ locale, messages, namespace: "dashboard" });
        const card = page.getByRole("main").getByRole("article");
        await expect(card).toHaveCount(1);

        const { done, total } = track.progress;
        const words = d("progress", { done: String(done), count: total, number: String(total) });
        await expect(card).toHaveAccessibleName(track.title);
        await expect(card.getByRole("heading", { level: 1 })).toHaveText(track.title);
        await expect(card.getByText(text.pathBlock.kind.self_learning, { exact: true })).toBeVisible();
        await expect(card.getByText(`${locale === "en" ? "Goal:" : "الهدف:"} ${track.goal}`, { exact: true })).toBeVisible();
        await expect(card.getByText(words, { exact: true })).toBeVisible();
        await expect(card.locator("ol > li > a")).toHaveCount(count);

        const current = track.steps.find((step) => step.isCurrent);
        const next = current ? t("next", { title: current.title }) : text.tracks.allDone;
        await expect(card.getByText(next, { exact: true })).toBeVisible();

        const shown = text.pathBlock.state[track.state];
        const who = "who" in shown ? shown.who : text.pathBlock.approvedTrack;
        await expect(card.getByText(shown.label, { exact: true })).toBeVisible();
        await expect(card.getByText(who, { exact: true })).toBeVisible();
        for (const other of Object.values(text.pathBlock.state)) {
          if (other.label !== shown.label) await expect(card.getByText(other.label, { exact: true })).toHaveCount(0);
          if ("who" in other && other.who !== who) await expect(card.getByText(other.who, { exact: true })).toHaveCount(0);
        }
        if (track.state !== "official") {
          await expect(card.getByText(text.pathBlock.approvedTrack, { exact: true })).toHaveCount(0);
        }
        // Only the private path says that nobody else sees it.
        await expect(page.getByText(text.pathBlock.state.private.who, { exact: true })).toHaveCount(
          track.state === "private" ? 1 : 0,
        );
        await expect(page.getByRole("progressbar")).toHaveCount(0);
      });
    }

    test("the company path counts its own steps only, with no badge or audience text", async ({ page }) => {
      const { tracks, path } = await load();
      expect(tracks.map((track) => track.state).sort()).toEqual(["official", "private", "shared", "waiting_approval"]);
      expect(tracks.some((track) => track.progress.done === track.progress.total)).toBe(true);
      await open(page, locale);
      const d = createTranslator({ locale, messages, namespace: "dashboard" });
      const done = path.steps.filter((step) => step.status === "done").length;
      expect([done, path.steps.length]).toEqual([2, 8]);
      const company = block(page, path.title);
      for (const words of [
        text.pathBlock.kind.company,
        d("progress", { done: "2", count: 8, number: "8" }),
      ]) {
        await expect(company.getByText(words, { exact: true })).toBeVisible();
      }
      await expect(company.getByText(text.pathBlock.state.official.label, { exact: true })).toHaveCount(0);
      await expect(company.getByText(text.pathBlock.approvedTrack, { exact: true })).toHaveCount(0);
      const audience = locale === "en" ? /mentor and the admin|Only you/ : /يمكن لمرشدك|لا يراه/;
      await expect(company.getByText(audience)).toHaveCount(0);
      await expect(page.getByText(text.pathBlock.state.private.who, { exact: true })).toHaveCount(0);
      await expect(page.getByRole("progressbar")).toHaveCount(0);
    });

    test("the state and progress icons are hidden from assistive technology", async ({ page }) => {
      for (const { id, big } of linePages) {
        await open(page, locale, id, big);
        await expect(page.locator("main svg").first()).toBeAttached();
        await expect(page.locator('main svg:not([aria-hidden="true"])')).toHaveCount(0);
      }
    });

    test("Arabic pages use only the digits 0-9", async ({ page }) => {
      // Text on screen, plus what only assistive technology reads.
      const expectWestern = async () => {
        const all = await page.evaluate(() =>
          [
            document.title,
            document.body.innerText,
            ...Array.from(document.querySelectorAll("[aria-valuetext], [aria-label]"), (e) =>
              `${e.getAttribute("aria-valuetext")} ${e.getAttribute("aria-label")}`,
            ),
          ].join("\n"),
        );
        expect(all).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
      };
      for (const { id, big } of linePages) {
        await open(page, locale, id, big);
        await expectWestern();
        for (const step of await stepButtons(page).all()) {
          await step.click();
          await expectWestern();
        }
      }
    });

    test("the only controls are the skip link, header links, track links, back links, big steps and steps", async ({ page }) => {
      const { path, tracks } = await load();
      expect([path, ...tracks].reduce((sum, p) => sum + p.steps.length, 0)).toBe(21);
      const controls = page.locator(
        'a, button, input, select, textarea, summary, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"]), [onclick]',
      );
      const expectOnly = async (links: number, buttons: number, summaries = 0) => {
        // Skip link, home link, language switch and "view as"; "Who can see this?" on the dashboard.
        await expect(controls).toHaveCount(4 + summaries + links + buttons);
        await expect(page.getByRole("banner").locator("button")).toHaveCount(1);
        await expect(page.getByRole("main").locator("summary")).toHaveCount(summaries);
        await expect(page.getByRole("banner").locator("a")).toHaveCount(2);
        await expect(page.getByRole("link", { name: text.app.skipToContent })).toHaveCount(1);
        await expect(stepButtons(page)).toHaveCount(buttons);
        await expect(page.getByRole("main").locator("a")).toHaveCount(links);
        // Nothing but links and steps looks clickable.
        const pointers = await page
          .getByRole("main")
          .locator("*")
          .evaluateAll((all) =>
            all.filter((e) => getComputedStyle(e).cursor === "pointer" && !e.closest("a, button, summary")).length,
          );
        expect(pointers).toBe(0);
      };
      // A path's page links its big steps, plus the tracks (dashboard) or the way back (a track).
      for (const { id, items } of pathPages) {
        await open(page, locale, id);
        await expect(bigLinks(page)).toHaveCount(items);
        await expectOnly(items + (id ? 1 : trackPages.length), 0, id ? 0 : 1);
      }
      for (const { id, big, steps } of stepPages) {
        await open(page, locale, id, big);
        await expect(bigLinks(page)).toHaveCount(0);
        await expectOnly(1, steps);
      }
    });

    // The project's own size is a computer or a phone.
    for (const width of [320, undefined]) {
      for (const target of linePages) {
        test(`${pageName(target)}: no sideways scroll, accessibility violations or errors at ${width ? `${width}px` : "the project screen size"}`, async ({ page }) => {
          const errors = watchErrors(page);
          if (width) await page.setViewportSize({ width, height: 700 });
          await open(page, locale, target.id, target.big);
          await expect(pathBlocks(page)).toHaveCount(1);
          await expect(page.locator('main [role="region"][id$="-panel"]')).toHaveCount(0);
          expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          // Nothing in the sections pokes out of the screen, even where the page would clip it.
          const outside = await page.evaluate(() =>
            Array.from(document.querySelectorAll("main h1, main h2 ~ *, main h2")).filter((e) => {
              if (e.closest("ol")) return false;
              const box = e.getBoundingClientRect();
              return box.width > 0 && (box.left < -1 || box.right > document.documentElement.clientWidth + 1);
            }).length,
          );
          expect(outside).toBe(0);
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

          // A step's panel open, on a big step's page: its current step, or its last one.
          if (target.big) {
            const data = await load();
            const { steps } = find(data, { id: target.id, big: target.big }).bigStep;
            const current = steps.findIndex((step) => step.isCurrent);
            await stepButtons(page).nth(current < 0 ? steps.length - 1 : current).click();
            await expect(page.locator('main [role="region"][id$="-panel"]')).toHaveCount(1);
          }
          await page.mouse.move(0, 0);
          await page.waitForTimeout(300);
          expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          const poking = await page.locator("main *").evaluateAll((all) =>
            all
              .filter((e) => !e.closest("ol.grid, .sr-only"))
              .filter((e) => {
                const box = e.getBoundingClientRect();
                return box.width > 0 && (box.left < -1 || box.right > document.documentElement.clientWidth + 1);
              })
              .map((e) => e.outerHTML.slice(0, 120)),
          );
          expect(poking).toEqual([]);
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
          expect(errors).toEqual([]);
        });
      }
    }
  });
}
