import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { getTraineeDashboard } from "../src/lib/dashboard/get-trainee-dashboard";
import { linePages, open, trackPages } from "./helpers/pages";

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

// On each page, a step other than the one open first, preferring a step with a link or notes.
const otherStep = { dashboard: 4, design: 2, speaking: 1, terminal: 0, "testing-habits": 2 };

async function openOtherStep(page: Page, id: keyof typeof otherStep) {
  const button = stepButtons(page).nth(otherStep[id]);
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
  await expect(page.locator('main [role="region"][id$="-panel"]')).toHaveCount(1);
}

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
      for (const { id, steps: count } of linePages) {
        if (id) await open(page, locale, id);
        expectNoSkippedLevel(await headingLevels(page));
        const steps = stepButtons(page);
        await expect(steps).toHaveCount(count);
        for (let i = 0; i < count; i++) {
          await steps.nth(i).click();
          expectNoSkippedLevel(await headingLevels(page));
        }
      }
      expect(errors).toEqual([]);
    });

    test("next step shows the current step, how late it is and the returned step", async ({ page }) => {
      const { today, path } = await load();
      const current = path.steps.find((step) => step.isCurrent)!;
      const returned = path.steps.find((step) => step.returned)!;
      expect(current.isOverdue).toBe(true);
      expect(dayNumber(today) - dayNumber(current.dueDate!)).toBe(3);
      await open(page, locale);
      const section = block(page, text.nextStep.title);
      const t = createTranslator({ locale, messages, namespace: "nextStep" });

      await expect(section.getByText(current.title, { exact: true })).toBeVisible();
      await expect(section.getByText(text.learningPath.overdue, { exact: true })).toBeVisible();
      const late = t("late", { count: 3, number: "3" });
      expect(late).toBe(locale === "en" ? "3 days late" : "متأخرة 3 أيام");
      await expect(section.getByText(late, { exact: true })).toBeVisible();
      await expect(section.getByText(t("dueDate", { date: written(current.dueDate!, locale) }), { exact: true })).toBeVisible();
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

    for (const { id, steps: count } of trackPages) {
      test(`the ${id} page shows its progress, next step, state and who can see it`, async ({ page }) => {
        const { tracks } = await load();
        const track = tracks.find((t) => t.id === id)!;
        await open(page, locale, id);
        const t = createTranslator({ locale, messages, namespace: "tracks" });
        const d = createTranslator({ locale, messages, namespace: "dashboard" });
        const card = page.getByRole("main").getByRole("article");
        await expect(card).toHaveCount(1);

        const { done, total } = track.progress;
        expect(total).toBe(count);
        const words = d("progress", { done: String(done), count: total, number: String(total) });
        await expect(card).toHaveAccessibleName(track.title);
        await expect(card.getByRole("heading", { level: 1 })).toHaveText(track.title);
        await expect(card.getByText(text.pathBlock.kind.self_learning, { exact: true })).toBeVisible();
        await expect(card.getByText(track.goal!, { exact: true })).toBeVisible();
        await expect(card.getByText(words, { exact: true })).toBeVisible();
        await expect(card.locator("ol > li")).toHaveCount(total);

        const current = track.steps.find((step) => step.isCurrent);
        const next = current ? t("next", { title: current.title }) : text.tracks.allDone;
        await expect(card.getByText(next, { exact: true })).toBeVisible();

        const shown = text.pathBlock.state[track.state];
        const who = track.state === "official" ? text.pathBlock.approvedTrack : shown.who;
        await expect(card.getByText(shown.label, { exact: true })).toBeVisible();
        await expect(card.getByText(who, { exact: true })).toBeVisible();
        for (const other of Object.values(text.pathBlock.state)) {
          if (other.label !== shown.label) await expect(card.getByText(other.label, { exact: true })).toHaveCount(0);
          if (other.who !== who) await expect(card.getByText(other.who, { exact: true })).toHaveCount(0);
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

    test("the company path counts its own steps only", async ({ page }) => {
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
        text.pathBlock.state.official.label,
        text.pathBlock.state.official.who,
        d("progress", { done: "2", count: 8, number: "8" }),
      ]) {
        await expect(company.getByText(words, { exact: true })).toBeVisible();
      }
      await expect(page.getByText(text.pathBlock.state.private.who, { exact: true })).toHaveCount(0);
      await expect(page.getByRole("progressbar")).toHaveCount(0);
    });

    test("the state and progress icons are hidden from assistive technology", async ({ page }) => {
      for (const { id } of linePages) {
        await open(page, locale, id);
        await expect(page.locator("main svg").first()).toBeAttached();
        await expect(page.locator('main svg:not([aria-hidden="true"])')).toHaveCount(0);
      }
    });

    test("Arabic pages use only the digits 0-9", async ({ page }) => {
      for (const { id, steps: count } of linePages) {
        await open(page, locale, id);
        const steps = stepButtons(page);
        await expect(steps).toHaveCount(count);
        for (let i = 0; i < count; i++) {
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
      }
    });

    test("the only controls are the skip link, header links, track links, the back link and path steps", async ({ page }) => {
      const { path, tracks } = await load();
      expect([path, ...tracks].reduce((sum, p) => sum + p.steps.length, 0)).toBe(21);
      for (const { id, steps } of linePages) {
        await open(page, locale, id);
        const controls = page.locator(
          'a, button, input, select, textarea, summary, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"]), [onclick]',
        );
        // The dashboard has one link per track; a track page has the link back.
        const links = id ? 1 : trackPages.length;
        // Skip link, home link, language switch.
        await expect(controls).toHaveCount(3 + links + steps);
        await expect(page.getByRole("banner").locator("a")).toHaveCount(2);
        await expect(page.getByRole("link", { name: text.app.skipToContent })).toHaveCount(1);
        await expect(stepButtons(page)).toHaveCount(steps);
        await expect(page.getByRole("main").locator("a")).toHaveCount(links);
        // Nothing but links and steps looks clickable.
        const pointers = await page
          .getByRole("main")
          .locator("*")
          .evaluateAll((all) =>
            all.filter((e) => getComputedStyle(e).cursor === "pointer" && !e.closest("a, button")).length,
          );
        expect(pointers).toBe(0);
      }
    });

    // The project's own size is a computer or a phone.
    for (const width of [320, undefined]) {
      for (const { id } of linePages) {
        const name = id ?? "dashboard";
        test(`${name}: no sideways scroll, accessibility violations or errors at ${width ? `${width}px` : "the project screen size"}`, async ({ page }) => {
          const errors = watchErrors(page);
          if (width) await page.setViewportSize({ width, height: 700 });
          await open(page, locale, id);
          await expect(pathBlocks(page)).toHaveCount(1);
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

          // Every panel closed.
          const openButton = page.locator('main ol button[aria-expanded="true"]');
          if (await openButton.count()) await openButton.click();
          await expect(page.locator('main [role="region"][id$="-panel"]')).toHaveCount(0);
          await page.mouse.move(0, 0);
          await page.waitForTimeout(300); // the color transition, before contrast is checked
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

          // Another step's panel open.
          await openOtherStep(page, name);
          await page.mouse.move(0, 0);
          await page.waitForTimeout(300);
          expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
          const poking = await page.locator("main *").evaluateAll((all) =>
            all
              .filter((e) => !e.closest("ol.flex:not(.flex-col), .sr-only"))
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
