// What the pages show from the database. Tests that change data use their own database and app.
import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";
import { Client } from "pg";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import * as data from "../prisma/sample-data";
import { startApp, startRelay } from "./helpers/app";
import { createDatabase, createSampleDatabase, insert, prisma, seedDatabase } from "./helpers/database";
import { linePages, open, pageName } from "./helpers/pages";
import { withoutMenu } from "./helpers/people";

const languages = [
  { locale: "en", dir: "ltr", text: en },
  { locale: "ar", dir: "rtl", text: ar },
] as const;

type Sample = { db: Client; url: string; seed: () => Promise<void> };

/** `sample`: a database of this test's own, holding the sample data. */
const test = base.extend<{ sample: Sample }>({
  sample: async ({}, provide) => {
    const database = await createSampleDatabase();
    const db = new Client({ connectionString: database.url });
    try {
      await db.connect();
      await provide({ db, url: database.url, seed: database.seed });
    } finally {
      await db.end();
      await database.drop();
    }
  },
});

/** Runs the body against an app of its own, which reads that database. */
async function withApp(
  databaseUrl: string,
  body: (app: Awaited<ReturnType<typeof startApp>>) => Promise<void>,
  env?: Record<string, string>,
) {
  const app = await startApp(databaseUrl, env);
  try {
    await body(app);
  } finally {
    await app.stop();
  }
}

async function visit(page: Page, path: string, base = "") {
  const response = await page.goto(base + path);
  await page.waitForLoadState("networkidle");
  return response;
}

const block = (page: Page, title: string) =>
  page.locator("main section").filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) }).last();
const lines = async (page: Page, title: string) =>
  (await block(page, title).innerText()).split("\n").map((line) => line.trim()).filter(Boolean);
const bigTitles = (page: Page) => page.locator("main ol > li > a bdi");
const stepTitles = (page: Page) => page.locator("main ol > li > button bdi");

// Every text of Lina's that Omar does not have too.
const texts = (value: unknown): string[] =>
  typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(texts) : [];
const traineeTexts = (trainee: string) =>
  [
    ...data.paths.filter((p) => p.traineeId === trainee).flatMap((p) => [
      p.title,
      p.goal,
      ...p.bigSteps.flatMap((b) => [b.title, ...b.steps.flatMap((s) => [s.title, s.description, s.notes, s.hint?.text, s.returned?.comment])]),
    ]),
    ...data.feedback.filter((f) => f.traineeId === trainee).map((f) => f.comment),
    ...data.people.filter((p) => p.id === trainee).map((p) => p.name),
  ].flatMap(texts);
const omars = new Set(traineeTexts("omar"));
const linas = traineeTexts("lina").filter((text) => !omars.has(text));

for (const { locale, dir, text } of languages) {
  test.describe(`trainee isolation ${locale}`, () => {
    test("none of Lina's work, comments or name is on any of Omar's pages", async ({ page }) => {
      expect(linas.length).toBeGreaterThan(8);
      for (const target of linePages) {
        const response = await open(page, locale, target.id, target.big);
        // The whole response, so data sent to the browser but not drawn counts too.
        const sent = withoutMenu((await response!.text()) + (await page.content()));
        for (const word of linas) expect(sent, `${pageName(target)}: ${word}`).not.toContain(word);
      }
    });

    for (const path of [
      "tracks/lina-photography",
      "tracks/lina-photography/lina-light",
      "tracks/lina-company",
      "tracks/lina-company/lina-welcome",
      "tracks/design/lina-light",
      "tracks/design/lina-welcome",
      "steps/lina-welcome",
      "steps/lina-light",
      "steps/lina-meet",
    ]) {
      test(`${path} is not found, like an unknown id`, async ({ page }) => {
        const response = await visit(page, `/${locale}/dashboard/${path}`);
        expect(response?.status()).toBe(404);
        await expect(page).toHaveTitle(text.app.name);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.notFound.title);
        await expect(page.locator("main ol, main section, main article")).toHaveCount(0);
        const sent = withoutMenu((await response!.text()) + (await page.content()));
        for (const word of linas) expect(sent, word).not.toContain(word);
      });
    }
  });

  test.describe(`language of people's words ${locale}`, () => {
    const otherLanguage = locale === "en" ? "ar" : "en";
    /** The text is marked with its language only when that is not the page's, and runs its way. */
    async function expectWords(page: Page, words: string, language: "en" | "ar") {
      const exactly = new RegExp(`^${words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
      const element = page.locator("main bdi").filter({ hasText: exactly }).first();
      await expect(element).toHaveText(words);
      if (language === locale) await expect(element).not.toHaveAttribute("lang");
      else await expect(element).toHaveAttribute("lang", language);
      await expect(element).toHaveCSS("direction", language === "ar" ? "rtl" : "ltr");
    }

    test("on the dashboard", async ({ page }) => {
      await open(page, locale);
      await expectWords(page, locale === "en" ? "Omar Salem" : "عمر سالم", locale);
      await expectWords(page, "Start with the required fields, then show each mistake next to its field.", "en");
      await expectWords(page, "Good start. The menu still cannot be opened with the keyboard. Please fix it and send it again.", "en");
      await expectWords(page, "التحدث بثقة", "ar");
      await expectWords(page, "Interface design basics", "en");
    });

    test("on big step pages and their step details", async ({ page }) => {
      await open(page, locale, "speaking", "prepare");
      await expectWords(page, "التحضير", "ar");
      await page.locator("main ol > li > button").first().click();
      await expectWords(page, "كتابة مخطط لحديث قصير", "ar");

      await open(page, locale, "design", "practice-design");
      await expectWords(page, "Try it out", "en");
      await page.locator("main ol > li > button").first().click();
      await expectWords(page, "Start with the phone size.", "en");

      await open(page, locale, undefined, "get-ready");
      await expectWords(page, "رسائل الحفظ التي كتبتها واضحة ويسهل تتبّعها.", "ar");

      await open(page, locale, undefined, "web-pages");
      await page.locator("main ol > li > button").nth(2).click();
      await expectWords(page, "Good start. The menu still cannot be opened with the keyboard. Please fix it and send it again.", "en");
    });

    test("mixed texts run their own way, also when they begin with an English word", async ({ page, sample }) => {
      await withApp(sample.url, async (app) => {
        for (const [words, language] of [
          ["HTML هو أساس هذه الخطوة.", "ar"],
          ["راجع https://example.com/layout من فضلك", "ar"],
          ["إعداد Node.js", "ar"],
          ["استخدم React Native", "ar"],
          ["لغة TypeScript", "ar"],
          ["Git و HTML مهمان", "ar"],
          ["The greeting مرحبا opens the page.", "en"],
        ] as const) {
          await sample.db.query(`UPDATE "Step" SET "hint" = $1 WHERE "id" = 'form'`, [words]);
          for (const path of ["dashboard", "dashboard/steps/web-pages"]) {
            await visit(page, `/${locale}/${path}`, app.url);
            await expectWords(page, words, language);
          }
        }
      });
    });

    test(`a missing ${locale} text shows the ${otherLanguage} one, marked as such`, async ({ page, sample }) => {
      const column = locale === "en" ? "En" : "Ar";
      for (const [table, names, where] of [
        ["Person", ["name"], `"id" IN ('omar', 'khalid')`],
        ["Skill", ["name"], `"id" = 'accessibility'`],
        ["LearningPath", ["title", "goal"], `"id" = 'company'`],
        ["BigStep", ["title"], `"id" = 'web-pages'`],
        ["Step", ["title", "description"], `"id" = 'accessibility'`],
      ] as const) {
        await sample.db.query(`UPDATE "${table}" SET ${names.map((n) => `"${n}${column}" = NULL`).join(", ")} WHERE ${where}`);
      }
      const other = otherLanguage;
      const company = data.paths.find((p) => p.id === "company")!;
      const bigStep = company.bigSteps.find((b) => b.id === "web-pages")!;
      const step = bigStep.steps.find((s) => s.id === "accessibility")!;
      await withApp(sample.url, async (app) => {
        await visit(page, `/${locale}/dashboard`, app.url);
        for (const words of [
          data.people[0].name[other]!,
          data.people[2].name[other]!,
          company.title[other]!,
          company.goal![other]!,
          bigStep.title[other]!,
          data.skills.find((s) => s.id === "accessibility")!.name[other]!,
        ]) {
          await expectWords(page, words, other);
        }
        await visit(page, `/${locale}/dashboard/steps/web-pages`, app.url);
        await expect(page).toHaveTitle(`${bigStep.title[other]} | ${text.app.name}`);
        await expectWords(page, bigStep.title[other]!, other);
        await page.locator("main ol > li > button").nth(2).click();
        await expectWords(page, step.title[other]!, other);
        await expectWords(page, step.description![other]!, other);
      });
    });
  });

  test.describe(`what counts in the database ${locale}`, () => {
    const level = (have: number, need: number) =>
      locale === "en" ? `Level ${have}, needs ${need}` : `المستوى ${have}، والمطلوب ${need}`;
    const skill = (id: string) => data.skills.find((s) => s.id === id)!.name[locale]!;

    test("the newest mentor rating counts, and a skill no mentor rated is left out", async ({ page, sample }) => {
      const rate = (skillId: string, raterId: string, value: number, at: string) =>
        insert(sample.db, "SkillRating", { traineeId: "omar", skillId, raterId, level: value, createdAt: at });
      // The second mentor's newer rating closes the TypeScript gap; an older one written later does not count.
      await rate("typescript", "sara", 2, new Date().toISOString());
      await rate("typescript", "khalid", 1, "2000-01-01T00:00:00Z");
      await rate("css", "sara", 3, "2000-01-01T00:00:00Z");
      // A newer self-rating is never compared.
      await rate("git", "omar", 1, new Date().toISOString());
      await sample.db.query(`DELETE FROM "SkillRating" WHERE "skillId" = 'accessibility' AND "raterId" <> "traineeId"`);
      await sample.db.query(`DELETE FROM "SkillRating" WHERE "skillId" = 'css' AND "raterId" = 'omar'`);
      await withApp(sample.url, async (app) => {
        await visit(page, `/${locale}/dashboard`, app.url);
        expect(await lines(page, text.skillGaps.title)).toEqual([text.skillGaps.title, skill("css"), level(2, 3)]);
        await visit(page, `/${locale}/dashboard/tracks/design/basics`, app.url);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.getByRole("heading", { name: text.skillGaps.title })).toHaveCount(0);
        // With no rating at all, the pages still work.
        await sample.db.query(`DELETE FROM "SkillRating"`);
        await visit(page, `/${locale}/dashboard`, app.url);
        expect(await lines(page, text.skillGaps.title)).toEqual([text.skillGaps.title, text.skillGaps.none]);
      });
    });

    test("only the newest review of a step in progress makes it returned", async ({ page, sample }) => {
      const review = (stepId: string, decision: string, comment: string | null, at: string) =>
        insert(sample.db, "StepReview", { stepId, reviewerId: "sara", decision, comment, createdAt: at });
      const now = Date.now();
      const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
      const old = data.paths[0].bigSteps[1].steps[2].returned!.comment;
      const newer = "A newer invented comment.";
      await review("accessibility", "returned", newer, at(-1));
      await review("accessibility", "returned", "An older invented comment.", "2000-01-01T00:00:00Z");
      await withApp(sample.url, async (app) => {
        await visit(page, `/${locale}/dashboard`, app.url);
        expect((await lines(page, text.feedback.title))[1]).toBe(newer);
        await expect(page.locator("main")).not.toContainText(old);

        // A newer comment on a finished step is still the latest feedback, but returns nothing.
        const finished = "A comment on a finished step.";
        await review("git", "returned", finished, at(0));
        await visit(page, `/${locale}/dashboard`, app.url);
        expect((await lines(page, text.feedback.title))[1]).toBe(finished);
        await visit(page, `/${locale}/dashboard/steps/get-ready`, app.url);
        await expect(page.locator("main ol > li > button").nth(1)).not.toContainText(text.learningPath.returned);

        // An approval without a comment ends "returned" and leaves the last comment in place.
        await review("accessibility", "approved", null, at(1));
        await visit(page, `/${locale}/dashboard/steps/web-pages`, app.url);
        await expect(page.locator("main ol > li > button").nth(2)).not.toContainText(text.learningPath.returned);
        expect((await lines(page, text.feedback.title))[1]).toBe(newer);
      });
    });

    test("a mentor's comment stays the latest feedback after the step moves on; an approval's counts", async ({ page, sample }) => {
      const comment = data.paths[0].bigSteps[1].steps[2].returned!.comment;
      const pages = ["dashboard", "dashboard/steps/web-pages"];
      const expectLatest = async (app: { url: string }, words: string) => {
        for (const path of pages) {
          await visit(page, `/${locale}/${path}`, app.url);
          expect((await lines(page, text.feedback.title))[1], path).toBe(words);
        }
      };
      await withApp(sample.url, async (app) => {
        for (const status of ["waiting_review", "done"]) {
          await sample.db.query(`UPDATE "Step" SET "status" = $1 WHERE "id" = 'accessibility'`, [status]);
          await expectLatest(app, comment);
          await page.locator("main ol > li > button").nth(2).click();
          await expect(page.locator("main ol > li > button").nth(2)).not.toContainText(text.learningPath.returned);
          await expect(page.locator('main [role="region"]')).not.toContainText(comment);
        }
        const approval = "Invented approval comment.";
        const approve = (words: string) =>
          insert(sample.db, "StepReview", { stepId: "accessibility", reviewerId: "sara", decision: "approved", comment: words });
        await approve(approval);
        await expectLatest(app, approval);
        expect((await lines(page, text.feedback.title))[2]).toBe(data.people[3].name[locale]);
        // A blank comment is no feedback.
        await approve("   ");
        await expectLatest(app, approval);
      });
    });

    test("comments from an unofficial path or another trainee are never the latest feedback", async ({ page, sample }) => {
      const hidden = "Invented comment that must not show.";
      const at = new Date().toISOString();
      for (const stepId of ["outline", "files", "read", "lina-meet"]) {
        for (const decision of ["approved", "returned"]) {
          await insert(sample.db, "StepReview", { stepId, reviewerId: "sara", decision, comment: hidden, createdAt: at });
        }
      }
      await withApp(sample.url, async (app) => {
        for (const path of ["dashboard", "dashboard/steps/web-pages", "dashboard/tracks/speaking/prepare", "dashboard/tracks/terminal/files-search", "dashboard/tracks/testing-habits/plan"]) {
          await visit(page, `/${locale}/${path}`, app.url);
          await expect(page.locator("main h1")).toBeVisible();
          const feedback = page.getByRole("heading", { level: 2, name: text.feedback.title });
          if ((await feedback.count()) > 0) expect((await lines(page, text.feedback.title)).join(" "), path).not.toContain(hidden);
        }
        await visit(page, `/${locale}/dashboard`, app.url);
        expect((await lines(page, text.feedback.title))[1]).toBe(data.paths[0].bigSteps[1].steps[2].returned!.comment);
      });
    });

    test("a blank second language falls back to the other one", async ({ page, sample }) => {
      const [column, other] = locale === "en" ? (["En", "ar"] as const) : (["Ar", "en"] as const);
      await sample.db.query(`UPDATE "LearningPath" SET "goal${column}" = '' WHERE "id" = 'company'`);
      await sample.db.query(`UPDATE "Step" SET "description${column}" = E' \\t\\n ' WHERE "id" = 'accessibility'`);
      const company = data.paths[0];
      await withApp(sample.url, async (app) => {
        await visit(page, `/${locale}/dashboard`, app.url);
        await expect(page.locator("main")).toContainText(company.goal![other]!);
        await visit(page, `/${locale}/dashboard/steps/web-pages`, app.url);
        await page.locator("main ol > li > button").nth(2).click();
        await expect(page.locator('main [role="region"]')).toContainText(company.bigSteps[1].steps[2].description![other]!);
      });
    });

    test("feedback of another trainee on the same step is not shown", async ({ page, sample }) => {
      const comment = "Invented words meant for Lina only.";
      await insert(sample.db, "Feedback", { traineeId: "lina", authorId: "sara", stepId: "git", comment });
      await withApp(sample.url, async (app) => {
        for (const path of ["dashboard", "dashboard/steps/get-ready"]) {
          await visit(page, `/${locale}/${path}`, app.url);
          await expect(page.getByRole("heading", { level: 2, name: text.feedback.title })).toBeVisible();
          expect(await page.content()).not.toContain(comment);
        }
      });
    });

    test("big steps and steps follow their position, not their ids or the order they were made", async ({ page, sample }) => {
      await sample.db.query(`UPDATE "BigStep" SET "position" = 10 - "position" WHERE "pathId" = 'company'`);
      await sample.db.query(`UPDATE "Step" SET "position" = 10 - "position" WHERE "bigStepId" = 'web-pages'`);
      const company = data.paths[0];
      await withApp(sample.url, async (app) => {
        await visit(page, `/${locale}/dashboard`, app.url);
        await expect(bigTitles(page)).toHaveText(company.bigSteps.map((b) => b.title[locale]!).reverse());
        await visit(page, `/${locale}/dashboard/steps/web-pages`, app.url);
        await expect(stepTitles(page)).toHaveText(company.bigSteps[1].steps.map((s) => s.title[locale]!).reverse());
      });
    });

    for (const [where, zone] of [
      ["server", "America/Los_Angeles"],
      ["server", "Pacific/Kiritimati"],
      // PostgreSQL takes its time zone from the computer it is installed on.
      ["database", "America/Los_Angeles"],
      ["database", "Asia/Riyadh"],
      // A time zone asked for in the address must not undo UTC.
      ["address", "Asia/Riyadh"],
    ] as const) {
      test(`dates stay the same with the ${where} in ${zone}`, async ({ page, sample }) => {
        await sample.db.query(`UPDATE "LearningPath" SET "startDate" = '2031-01-01' WHERE "id" = 'company'`);
        await sample.db.query(`UPDATE "Step" SET "dueDate" = '2031-03-01' WHERE "bigStepId" = 'get-ready'`);
        // 22:30 UTC is already the next day for the company.
        await sample.db.query(`UPDATE "StepReview" SET "createdAt" = '2031-05-10T22:30:00Z' WHERE "stepId" = 'accessibility'`);
        // 20:00 UTC is 23:00 the same day for the company, so a shift forwards shows too.
        await insert(sample.db, "StepReview", { stepId: "form", reviewerId: "khalid", decision: "returned", comment: "Invented.", createdAt: "2031-06-10T20:00:00Z" });
        if (where === "database") {
          const name = new URL(sample.url).pathname.slice(1);
          await sample.db.query(`ALTER DATABASE ${name} SET timezone = '${zone}'`);
        }
        const url = new URL(sample.url);
        if (where === "address") url.searchParams.set("options", `-c TimeZone=${zone}`);
        const june = locale === "en" ? "10 June 2031" : "10 يونيو 2031";
        const january = locale === "en" ? "1 January 2031" : "1 يناير 2031";
        const march = locale === "en" ? "1 March 2031" : "1 مارس 2031";
        const may = locale === "en" ? "11 May 2031" : "11 مايو 2031";
        await withApp(
          url.toString(),
          async (app) => {
            await visit(page, `/${locale}/dashboard/steps/get-ready`, app.url);
            await expect(page.locator("main ol > li > p").first()).toContainText(january);
            await expect(page.locator("main ol > li > p").last()).toContainText(march);
            await page.locator("main ol > li > button").first().click();
            await expect(page.locator('main [role="region"]').getByText(march, { exact: true })).toBeVisible();
            await visit(page, `/${locale}/dashboard/steps/web-pages`, app.url);
            await page.locator("main ol > li > button").nth(2).click();
            await expect(page.locator('main [role="region"]').getByText(may, { exact: true })).toBeVisible();
            await page.locator("main ol > li > button").nth(1).click();
            await expect(page.locator('main [role="region"]').getByText(june, { exact: true })).toBeVisible();
          },
          where === "server" ? { TZ: zone } : undefined,
        );
      });
    }
  });

  test.describe(`database trouble ${locale}`, () => {
    const home = (page: Page) => page.getByRole("banner").getByRole("link", { name: text.app.name });
    const retry = (page: Page) => page.getByRole("button", { name: text.error.retry });
    const menu = (page: Page) => page.getByRole("banner").getByRole("button", { name: text.viewAs.label });

    /** The translated message inside the app's frame, and nothing about the cause. */
    async function expectMessage(page: Page) {
      await expect(page.getByRole("main").getByRole("alert").getByRole("heading", { level: 1 })).toHaveText(text.error.title);
      await expect(page.getByText(text.error.description, { exact: true })).toBeVisible();
      await expect(retry(page)).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect(page.getByRole("banner")).toBeVisible();
      // Nobody can be chosen while the people cannot be read.
      await expect(menu(page)).toHaveCount(0);
      await expect(home(page)).toBeVisible();
      await expect(page.getByRole("link", { name: text.app.skipToContent })).toHaveCount(1);
      expect(await page.content()).not.toMatch(/prisma|postgres|ECONN|DATABASE_URL|db:seed|No person\b|at async|127\.0\.0\.1:\d+\/journey/i);
      expect(await page.locator("body").innerText()).not.toMatch(/digest|Application error|Internal Server Error|No trainee|\berror\.\w+/i);
    }

    async function expectAccessible(page: Page) {
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      const size = page.viewportSize()!;
      for (const width of [320, size.width]) {
        await page.setViewportSize({ width, height: size.height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      }
      expect((await retry(page).boundingBox())!.height).toBeGreaterThanOrEqual(24);
    }

    /** Skip link, home link, language switch, then the button. */
    async function pressRetry(page: Page) {
      // Start from the first stop, wherever the last press left the focus.
      await page.getByRole("link", { name: text.app.skipToContent }).focus();
      for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
      await expect(retry(page)).toBeFocused();
      await page.keyboard.press("Enter");
    }

    test("an unreachable database: message on every page, home works, Try again recovers", async ({ page, sample }) => {
      const relay = await startRelay(sample.url);
      try {
        relay.set("down");
        await withApp(relay.url, async (app) => {
          for (const path of ["dashboard/tracks/design", "dashboard/steps/web-pages", "dashboard/tracks/design/basics", "dashboard"]) {
            await visit(page, `/${locale}/${path}`, app.url);
            await expectMessage(page);
          }
          await expectAccessible(page);
          expect(app.log()).toMatch(/error/i);

          // Still down: the message stays.
          const again = page.waitForResponse((r) => r.url().includes("/dashboard"));
          await pressRetry(page);
          await again;
          await page.waitForLoadState("networkidle");
          await expectMessage(page);

          relay.set("up");
          await pressRetry(page);
          await expect(page.getByRole("heading", { level: 1 })).toHaveText(data.people[0].name[locale]!);
          await expect(menu(page)).toBeVisible();
          await expect(page.getByRole("alert").filter({ hasText: text.error.title })).toHaveCount(0);

          relay.set("down");
          await home(page).click();
          await expect(page).toHaveURL(`${app.url}/${locale}`);
          await expect(page.getByRole("link", { name: text.home.dashboardLink })).toBeVisible();
          // Going to a page from inside the app fails the same way.
          await page.getByRole("link", { name: text.home.dashboardLink }).click();
          await expectMessage(page);
          relay.set("up");
          await retry(page).click();
          await expect(page.getByRole("heading", { level: 1 })).toHaveText(data.people[0].name[locale]!);
        });
      } finally {
        await relay.stop();
      }
    });

    test("a database that never answers ends in the message too", async ({ page, sample }) => {
      const relay = await startRelay(sample.url);
      try {
        relay.set("silent");
        await withApp(relay.url, async (app) => {
          await page.goto(`${app.url}/${locale}/dashboard`);
          await expect(retry(page)).toBeVisible({ timeout: 20_000 });
          await expectMessage(page);
        });
      } finally {
        await relay.stop();
      }
    });

    test("an empty database shows the same message, and Try again works once it is filled", async ({ page }) => {
        const database = await createDatabase();
        const db = new Client({ connectionString: database.url });
        try {
          expect((await prisma(["migrate", "deploy"], database.url)).code).toBe(0);
          await withApp(database.url, async (app) => {
            for (const path of ["dashboard/tracks/design", "dashboard/steps/web-pages", "dashboard"]) {
              await visit(page, `/${locale}/${path}`, app.url);
              await expectMessage(page);
            }
            await expectAccessible(page);
            expect(app.log()).toContain("db:seed");
            await seedDatabase(database.url);
            await pressRetry(page);
            await expect(page.getByRole("heading", { level: 1 })).toHaveText(data.people[0].name[locale]!);
            await expect(menu(page)).toBeVisible();
          });
        } finally {
          await db.end();
          await database.drop();
        }
      });

    test("a trainee without a path sees that there is none yet", async ({ page }) => {
      const database = await createDatabase();
      const db = new Client({ connectionString: database.url });
      try {
        expect((await prisma(["migrate", "deploy"], database.url)).code).toBe(0);
        await db.connect();
        await db.query(`INSERT INTO "Person" ("id", "nameEn", "role") VALUES ('omar', 'Invented', 'trainee')`);
        await withApp(database.url, async (app) => {
          expect((await visit(page, `/${locale}/dashboard`, app.url))?.status()).toBe(200);
          await expect(page.getByRole("heading", { level: 1 })).toHaveText("Invented");
          await expect(page.getByText(text.dashboard.noPath, { exact: true })).toBeVisible();
          await expect(page.getByText(text.tracks.none, { exact: true })).toBeVisible();
          await expect(menu(page)).toBeVisible();
          await expect(page.locator("main ol")).toHaveCount(0);
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
          // With no path, a track's address is just an unknown one.
          expect((await visit(page, `/${locale}/dashboard/tracks/design`, app.url))?.status()).toBe(404);
        });
      } finally {
        await db.end();
        await database.drop();
      }
    });
  });
}
