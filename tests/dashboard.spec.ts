import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { getTraineeDashboard } from "../src/lib/dashboard/get-trainee-dashboard";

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

async function open(page: Page, locale: string) {
  await page.goto(`/${locale}/dashboard`);
  await page.waitForLoadState("networkidle");
}

/** The dashboard block whose level-2 heading has this name. */
const block = (page: Page, title: string) =>
  page
    .getByRole("main")
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) });

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const headingLevels = (page: Page) =>
  page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((all) => all.map((h) => Number(h.tagName[1])));

function expectNoSkippedLevel(levels: number[]) {
  expect(levels[0]).toBe(1);
  levels.forEach((level, i) => expect(level, `heading ${i + 1} of ${levels}`).toBeLessThanOrEqual((levels[i - 1] ?? 0) + 1));
}

for (const { locale, dir, text } of languages) {
  test.describe(`dashboard sections ${locale}`, () => {
    const load = () => getTraineeDashboard(locale);
    const messages = text as typeof en;

    test("sections are in order and heading levels never skip", async ({ page }) => {
      const errors = watchErrors(page);
      const { path } = await load();
      await open(page, locale);

      const titles = [
        path.title,
        text.nextStep.title,
        text.checkIn.title,
        text.feedback.title,
        text.skillGaps.title,
        text.tracks.title,
      ];
      await expect(page.getByRole("heading", { level: 2 })).toHaveText(titles);
      // On screen too: never higher than the section before it.
      const boxes = [];
      for (const heading of await page.getByRole("heading", { level: 2 }).all()) {
        boxes.push((await heading.boundingBox())!);
      }
      for (let i = 1; i < boxes.length; i++) expect(boxes[i].y).toBeGreaterThanOrEqual(boxes[i - 1].y - 25);

      expectNoSkippedLevel(await headingLevels(page));
      const steps = page.getByRole("main").getByRole("listitem").getByRole("button");
      for (let i = 0; i < path.steps.length; i++) {
        await steps.nth(i).click();
        expectNoSkippedLevel(await headingLevels(page));
      }
      expect(errors).toEqual([]);
    });

    test("next step shows the current step, how late it is and the returned step", async ({ page }) => {
      const { today, path } = await load();
      const current = path.steps.find((step) => step.isCurrent)!;
      const returned = path.steps.find((step) => step.returned)!;
      expect(current.isOverdue).toBe(true);
      expect(dayNumber(today) - dayNumber(current.dueDate)).toBe(3);
      await open(page, locale);
      const section = block(page, text.nextStep.title);
      const t = createTranslator({ locale, messages, namespace: "nextStep" });

      await expect(section.getByText(current.title, { exact: true })).toBeVisible();
      await expect(section.getByText(text.learningPath.overdue, { exact: true })).toBeVisible();
      const late = t("late", { count: 3, number: "3" });
      expect(late).toBe(locale === "en" ? "3 days late" : "متأخرة 3 أيام");
      await expect(section.getByText(late, { exact: true })).toBeVisible();
      await expect(section.getByText(t("dueDate", { date: written(current.dueDate, locale) }), { exact: true })).toBeVisible();
      await expect(section.getByText(t("returned", { title: returned.title }), { exact: true })).toBeVisible();
    });

    test("next check-in shows the relative and full date", async ({ page }) => {
      const { today, nextCheckIn } = await load();
      expect(dayNumber(nextCheckIn!) - dayNumber(today)).toBe(2);
      await open(page, locale);
      const section = block(page, text.checkIn.title);
      const t = createTranslator({ locale, messages, namespace: "checkIn" });
      const relative = t("in", { count: 2, number: "2" });
      expect(relative).toBe(locale === "en" ? "In 2 days" : "بعد يومين");
      await expect(section.getByText(relative, { exact: true })).toBeVisible();
      await expect(section.getByText(written(nextCheckIn!, locale), { exact: true })).toBeVisible();
    });

    test("latest feedback shows the comment, mentor, date and step", async ({ page }) => {
      const { latestFeedback, mentorName } = await load();
      const feedback = latestFeedback!;
      await open(page, locale);
      const section = block(page, text.feedback.title);
      const t = createTranslator({ locale, messages, namespace: "feedback" });
      for (const shown of [
        feedback.comment,
        mentorName,
        written(feedback.date, locale),
        t("onStep", { title: feedback.stepTitle! }),
      ]) {
        await expect(section.getByText(shown, { exact: true })).toBeVisible();
      }
    });

    test("skill gaps lists only the 3 gaps, largest first, with every rating in words", async ({ page }) => {
      const { skillGaps } = await load();
      await open(page, locale);
      const section = block(page, text.skillGaps.title);
      const t = createTranslator({ locale, messages, namespace: "skillGaps" });

      await expect(section.getByRole("heading", { level: 3 })).toHaveText(skillGaps.map((s) => s.name));
      expect(skillGaps.map((s) => s.id)).toEqual(["accessibility", "css", "typescript"]);
      const sizes = skillGaps.map((s) => s.requiredLevel - s.mentorRating);
      expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
      const items = section.getByRole("listitem");
      await expect(items).toHaveCount(3);
      for (const [index, skill] of skillGaps.entries()) {
        const item = items.nth(index);
        const ratings = ["requiredLevel", "mentorRating", "selfRating"] as const;
        await expect(item.locator("dt")).toHaveText(ratings.map((r) => text.skillGaps[r]));
        await expect(item.locator("dd:not([aria-hidden])")).toHaveText(
          ratings.map((r) => t("level", { value: String(skill[r]), max: "5" })),
        );
      }
      // Skills at or above the required level.
      for (const name of locale === "en" ? ["Git", "Team communication"] : ["نظام Git", "التواصل مع الفريق"]) {
        await expect(section.getByText(name, { exact: true })).toHaveCount(0);
      }
    });

    test("level bars fill the right number of blocks from the reading start", async ({ page }) => {
      const { skillGaps } = await load();
      await open(page, locale);
      const bars = block(page, text.skillGaps.title).locator("dd[aria-hidden]");
      await expect(bars).toHaveCount(9);
      const values = skillGaps.flatMap((s) => [s.requiredLevel, s.mentorRating, s.selfRating]);
      for (const [index, value] of values.entries()) {
        const blocks = await bars.nth(index).locator("span").evaluateAll((all) =>
          all.map((b) => ({
            x: b.getBoundingClientRect().x,
            filled: getComputedStyle(b).backgroundColor !== "rgba(0, 0, 0, 0)",
          })),
        );
        const fromStart = blocks.sort((a, b) => (dir === "rtl" ? b.x - a.x : a.x - b.x));
        expect(fromStart.map((b) => b.filled)).toEqual([1, 2, 3, 4, 5].map((n) => n <= value));
      }
    });

    test("3 track cards show progress, next step and who can see them", async ({ page }) => {
      const { tracks, path } = await load();
      await open(page, locale);
      const section = block(page, text.tracks.title);
      const t = createTranslator({ locale, messages, namespace: "tracks" });
      const d = createTranslator({ locale, messages, namespace: "dashboard" });

      await expect(section.getByText(text.tracks.intro, { exact: true })).toBeVisible();
      const cards = section.getByRole("listitem");
      await expect(cards).toHaveCount(3);
      expect(new Set(tracks.map((track) => track.isPublic))).toEqual(new Set([true, false]));
      expect(tracks.some((track) => !track.nextStep)).toBe(true);

      for (const [index, track] of tracks.entries()) {
        const card = cards.nth(index);
        const { done, total } = track.progress;
        const words = d("progress", { done: String(done), count: total, number: String(total) });
        await expect(card.getByRole("heading", { level: 3 })).toHaveText(track.name);
        await expect(card.getByText(track.goal, { exact: true })).toBeVisible();
        await expect(card.getByText(words, { exact: true })).toBeVisible();

        const bar = card.getByRole("progressbar");
        await expect(bar).toHaveAccessibleName(track.name);
        await expect(bar).toHaveAttribute("aria-valuemin", "0");
        await expect(bar).toHaveAttribute("aria-valuemax", String(total));
        await expect(bar).toHaveAttribute("aria-valuenow", String(done));
        await expect(bar).toHaveAttribute("aria-valuetext", words);

        const next = track.nextStep ? t("next", { title: track.nextStep.title }) : text.tracks.allDone;
        await expect(card.getByText(next, { exact: true })).toBeVisible();
        if (track.nextStep?.targetDate) {
          await expect(
            card.getByText(t("target", { date: written(track.nextStep.targetDate, locale) }), { exact: true }),
          ).toBeVisible();
        }

        const shown = text.tracks[track.isPublic ? "public" : "private"];
        const hidden = text.tracks[track.isPublic ? "private" : "public"];
        await expect(card.getByText(shown.label, { exact: true })).toBeVisible();
        await expect(card.getByText(shown.who, { exact: true })).toBeVisible();
        await expect(card.getByText(hidden.label, { exact: true })).toHaveCount(0);
        await expect(card.getByText(hidden.who, { exact: true })).toHaveCount(0);
      }

      // The company path counts its own steps only.
      const done = path.steps.filter((step) => step.status === "done").length;
      expect([done, path.steps.length]).toEqual([2, 8]);
      await expect(
        block(page, path.title).getByText(d("progress", { done: "2", count: 8, number: "8" }), { exact: true }),
      ).toBeVisible();
    });

    test("progress bars fill from the reading start, in proportion", async ({ page }) => {
      const { tracks } = await load();
      await open(page, locale);
      const bars = page.getByRole("progressbar");
      await expect(bars).toHaveCount(3);
      for (const [index, track] of tracks.entries()) {
        const gaps = await bars.nth(index).evaluate((bar) => {
          const outer = bar.getBoundingClientRect();
          const inner = bar.firstElementChild!.getBoundingClientRect();
          return {
            left: inner.left - outer.left - bar.clientLeft,
            right: outer.right - bar.clientLeft - inner.right,
            share: inner.width / bar.clientWidth,
          };
        });
        expect(Math.abs(dir === "rtl" ? gaps.right : gaps.left)).toBeLessThan(1);
        expect(gaps.share).toBeCloseTo(track.progress.done / track.progress.total, 2);
      }
    });

    test("Arabic pages use only the digits 0-9", async ({ page }) => {
      const { path } = await load();
      await open(page, locale);
      const steps = page.getByRole("main").getByRole("listitem").getByRole("button");
      for (let i = 0; i < path.steps.length; i++) {
        await steps.nth(i).click();
        // Text on screen, plus what only assistive technology reads.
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
      }
    });

    test("the only controls are the skip link, header links and path steps", async ({ page }) => {
      const { path } = await load();
      await open(page, locale);
      const controls = page.locator(
        'a, button, input, select, textarea, summary, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"]), [onclick]',
      );
      // Skip link, home link, language switch.
      await expect(controls).toHaveCount(3 + path.steps.length);
      await expect(page.getByRole("banner").locator("a")).toHaveCount(2);
      await expect(page.getByRole("link", { name: text.app.skipToContent })).toHaveCount(1);
      await expect(page.getByRole("main").getByRole("listitem").getByRole("button")).toHaveCount(path.steps.length);
      await expect(page.getByRole("main").locator("a")).toHaveCount(0);
      // Nothing outside the path looks clickable.
      const pointers = await page
        .getByRole("main")
        .locator("*")
        .evaluateAll((all) =>
          all.filter((e) => getComputedStyle(e).cursor === "pointer" && !e.closest("button")).length,
        );
      expect(pointers).toBe(0);
    });

    // The project's own size is a computer or a phone.
    for (const width of [320, undefined]) {
      test(`no sideways scroll, accessibility violations or errors at ${width ? `${width}px` : "the project screen size"}`, async ({ page }) => {
        const errors = watchErrors(page);
        if (width) await page.setViewportSize({ width, height: 700 });
        await open(page, locale);
        await expect(page.getByRole("progressbar")).toHaveCount(3);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        // Nothing in the sections pokes out of the screen, even where the page would clip it.
        const outside = await page.evaluate(() =>
          Array.from(document.querySelectorAll("main h2 ~ *, main h2")).filter((e) => {
            if (e.closest("ol")) return false;
            const box = e.getBoundingClientRect();
            return box.width > 0 && (box.left < -1 || box.right > document.documentElement.clientWidth + 1);
          }).length,
        );
        expect(outside).toBe(0);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        expect(errors).toEqual([]);
      });
    }
  });
}
