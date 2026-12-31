// Starting, sending, finishing, approving and returning a step, in the browser.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import { createTranslator } from "next-intl";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { paths, people } from "../prisma/sample-data";
import { formatNumber } from "../src/lib/format";
import { viewAs } from "./helpers/people";
import { stepState, test, type Site } from "./helpers/site";

const locales = ["en", "ar"] as const;
type Locale = (typeof locales)[number];
const messages = { en, ar };

/** Month 3 of Omar's company path: weeks 9 to 13. */
const places = { "week-9": 0, "week-10": 1, "week-11": 2, "week-12": 3, "week-13": 4 };
type Week = keyof typeof places;
const weekOf = (id: Week) =>
  paths.find((p) => p.id === "company")!.bigSteps.flatMap((b) => b.steps).find((s) => s.id === id)!;

const stepButtons = (page: Page) => page.locator("main ol > li > button");
const panel = (page: Page) => page.locator('main [role="region"][id$="-panel"]');
const announced = (page: Page) => panel(page).getByRole("status");
const nameOf = (id: string, locale: Locale) => people.find((p) => p.id === id)!.name[locale]!;

async function visit(page: Page, site: Site, viewer: string, address: string) {
  await viewAs(page.context(), viewer, site.url);
  await page.goto(site.url + address);
  await page.waitForLoadState("networkidle");
}

/** A step's panel on the month-3 page: Omar's own, or as someone reading about him. */
async function openStep(page: Page, site: Site, locale: Locale, viewer: string, week: Week) {
  const root = viewer === "omar" ? "" : "/trainees/omar";
  await visit(page, site, viewer, `/${locale}/dashboard${root}/steps/month-3`);
  await stepButtons(page).nth(places[week]).click();
  await expect(panel(page)).toHaveAccessibleName(weekOf(week).title[locale]!);
}

async function expectSound(page: Page) {
  // Colours fade in after a hover or focus.
  await page.waitForTimeout(250);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

const tall = async (target: Locator) => expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);

/** Set on the window; a reload would lose it. */
const mark = (page: Page) => page.evaluate(() => void ((window as { kept?: boolean }).kept = true));
const marked = (page: Page) => page.evaluate(() => (window as { kept?: boolean }).kept === true);

for (const locale of locales) {
  const text = messages[locale].stepReview;
  const words = messages[locale].learningPath;
  const say = createTranslator({ locale, messages: messages[locale], namespace: "stepReview" });
  const tooLong = (max: number) => say("errors.tooLong", { max: formatNumber(max, locale) });
  const waitingCount = (n: number) => words.waitingCount.replace("{number}", formatNumber(n, locale));
  const button = (page: Page, name: string) => panel(page).getByRole("button", { name, exact: true });
  const note = (page: Page) => panel(page).getByRole("textbox", { name: text.note, exact: true });
  const link = (page: Page) => panel(page).getByRole("textbox", { name: text.linkLabel, exact: true });
  const comment = (page: Page) => panel(page).getByRole("textbox", { name: text.comment, exact: true });
  const noControls = async (page: Page) =>
    expect(panel(page).locator("button, input, textarea, form")).toHaveCount(0);

  /** The new state is shown where the reader is: no reload, panel open, announced and focused. */
  async function expectChanged(page: Page, week: Week, message: string, state: keyof typeof words.status) {
    await expect(announced(page)).toHaveText(message);
    await expect(announced(page)).toBeFocused();
    await expect(panel(page)).toHaveAccessibleName(weekOf(week).title[locale]!);
    await expect(stepButtons(page).nth(places[week])).toHaveAttribute("aria-expanded", "true");
    await expect(panel(page).getByText(words.status[state], { exact: true })).toBeVisible();
    await expect(stepButtons(page).nth(places[week])).toContainText(words.status[state]);
    expect(await marked(page)).toBe(true);
  }

  test.describe(`a trainee's step ${locale}`, () => {
    test("is started with the keyboard", async ({ page, site }) => {
      await openStep(page, site, locale, "omar", "week-13");
      await expect(panel(page)).toContainText(text.needed);
      const start = button(page, text.start);
      await tall(start);
      await mark(page);
      await start.focus();
      await page.keyboard.press("Enter");
      await expectChanged(page, "week-13", text.started, "in_progress");
      await expect(start).toHaveCount(0);
      await expect(button(page, text.send)).toBeVisible();
      // On from the announcement to the form.
      await page.keyboard.press("Tab");
      await expect(note(page)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(link(page)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(button(page, text.send)).toBeFocused();
    });

    test("keeps what was typed and says what is wrong", async ({ page, site }) => {
      await openStep(page, site, locale, "omar", "week-10");
      const before = await stepState(site.db);
      const send = button(page, text.send);
      await tall(send);
      await tall(note(page));
      await tall(link(page));
      await expect(link(page)).toHaveAttribute("dir", "ltr");
      await expect(link(page)).toHaveAccessibleDescription(text.sendHint);
      await expectSound(page);

      await send.click();
      for (const field of [note(page), link(page)]) {
        await expect(field).toHaveAttribute("aria-invalid", "true");
        await expect(field).toHaveAccessibleDescription(new RegExp(text.errors.empty.replace(".", "\\.")));
      }
      await expect(note(page)).toBeFocused();
      await expect(announced(page)).toHaveText("");
      await expectSound(page);

      await note(page).fill("   ");
      await link(page).fill("  ");
      await send.click();
      await expect(panel(page).getByText(text.errors.empty, { exact: true })).toBeVisible();
      await expect(note(page)).toHaveValue("   ");

      const typed = locale === "ar" ? "عملي المخترع" : "My invented work";
      await note(page).fill(typed);
      await link(page).fill("javascript:alert(1)");
      await link(page).press("Enter");
      await expect(link(page)).toHaveAccessibleDescription(`${text.sendHint} ${text.errors.badLink}`);
      await expect(link(page)).toHaveAttribute("aria-invalid", "true");
      await expect(link(page)).toBeFocused();
      await expect(note(page)).not.toHaveAttribute("aria-invalid", "true");
      await expect(panel(page).getByText(text.errors.empty, { exact: true })).toHaveCount(0);
      await expect(note(page)).toHaveValue(typed);
      await expect(link(page)).toHaveValue("javascript:alert(1)");

      await note(page).fill("n".repeat(2001));
      await link(page).fill(`https://example.com/${"a".repeat(500)}`);
      await send.click();
      await expect(note(page)).toHaveAccessibleDescription(tooLong(2000));
      await expect(link(page)).toHaveAccessibleDescription(`${text.sendHint} ${tooLong(500)}`);
      await expect(note(page)).toBeFocused();
      await expect(note(page)).toHaveValue("n".repeat(2001));
      await expectSound(page);
      expect(await stepState(site.db)).toEqual(before);
    });

    for (const [what, typedNote, typedLink] of [
      ["a note", "Line one\nLine two", ""],
      ["a link", "", "https://example.com/my-work"],
      ["a note and a long link", "تم العمل — done", `https://example.com/${"long-path/".repeat(30)}`],
    ] as const) {
      test(`is sent for review with ${what}`, async ({ page, site }) => {
        await openStep(page, site, locale, "omar", "week-10");
        await note(page).fill(typedNote);
        await link(page).fill(typedLink);
        await mark(page);
        await button(page, text.send).focus();
        await page.keyboard.press("Enter");
        await expectChanged(page, "week-10", text.sent, "waiting_review");
        await noControls(page);
        await expect(panel(page)).toContainText(say("sentOn", { date: "\u0000" }).split("\u0000")[0]);
        await expect(panel(page).getByRole("heading", { name: text.yourNote })).toHaveCount(typedNote ? 1 : 0);
        for (const line of typedNote.split("\n")) await expect(panel(page)).toContainText(line);
        const sent = panel(page).locator(`a[href="${typedLink}"]`).filter({ hasText: typedLink.slice(8, 30) });
        if (typedLink) {
          await expect(sent.last()).toHaveAttribute("target", "_blank");
          await expect(sent.last()).toHaveAccessibleName(`${typedLink.slice(8)} ${text.newTab}`);
          await tall(sent.last());
        }
        await expectSound(page);
        // Still so after loading the page again.
        await openStep(page, site, locale, "omar", "week-10");
        await noControls(page);
        await expect(panel(page).getByText(words.status.waiting_review, { exact: true })).toBeVisible();
      });
    }

    test("that needs no approval is marked as done", async ({ page, site }) => {
      await openStep(page, site, locale, "omar", "week-12");
      await expect(panel(page)).toContainText(text.notNeeded);
      await mark(page);
      await button(page, text.start).press("Enter");
      await expectChanged(page, "week-12", text.started, "in_progress");
      await expect(panel(page).locator("form, textarea, input")).toHaveCount(0);
      await expect(button(page, text.send)).toHaveCount(0);
      await page.keyboard.press("Tab");
      const done = button(page, text.markDone);
      await expect(done).toBeFocused();
      await tall(done);
      await page.keyboard.press("Space");
      await expectChanged(page, "week-12", text.done, "done");
      await noControls(page);
      await expect(panel(page)).toContainText(say("completedOn", { date: "\u0000" }).split("\u0000")[0]);
      await expectSound(page);
    });

    test("is sent once when the button is pressed twice", async ({ page, site }) => {
      await openStep(page, site, locale, "omar", "week-10");
      await note(page).fill("Once");
      await button(page, text.send).dblclick();
      await expect(announced(page)).toHaveText(text.sent);
      await page.waitForLoadState("networkidle");
      const { rows } = await site.db.query(`SELECT * FROM "StepSubmission" WHERE "stepId" = 'week-10'`);
      expect(rows).toHaveLength(1);
    });

    test("that changed meanwhile says so and shows how it is now", async ({ page, site }) => {
      await openStep(page, site, locale, "omar", "week-10");
      await note(page).fill("Too late");
      await site.db.query(`UPDATE "Step" SET "status" = 'done' WHERE "id" = 'week-10'`);
      await button(page, text.send).click();
      await expect(announced(page)).toHaveText(text.refused);
      await expect(announced(page)).toBeFocused();
      await expect(panel(page).getByText(words.status.done, { exact: true })).toBeVisible();
      await noControls(page);
    });

    test("keeps the text when the request does not get through", async ({ page, site }) => {
      await openStep(page, site, locale, "omar", "week-10");
      await note(page).fill("Kept");
      await page.route("**/*", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
      await button(page, text.send).click();
      await expect(announced(page)).toHaveText(text.failed);
      await expect(note(page)).toHaveValue("Kept");
      await expectSound(page);
      await page.unroute("**/*");
      await button(page, text.send).click();
      await expect(announced(page)).toHaveText(text.sent);
    });

    test("messages and typed text stay with their own step", async ({ page, site }) => {
      await openStep(page, site, locale, "omar", "week-10");
      await note(page).fill("For week ten");
      await button(page, text.send).click();
      await expect(announced(page)).toHaveText(text.sent);
      await stepButtons(page).nth(places["week-11"]).click();
      await expect(announced(page)).toHaveText("");
      await expect(note(page)).toHaveValue("");
    });

    test("keeps a typed note and link with its own step, until they are sent", async ({ page, site }) => {
      await openStep(page, site, locale, "omar", "week-10");
      const open = (week: Week) => stepButtons(page).nth(places[week]).click();
      const typed = locale === "ar" ? "لم أرسلها بعد" : "Not sent yet";
      await note(page).fill(typed);
      await link(page).fill("https://example.com/draft");
      const kept = async () => {
        await expect(note(page)).toHaveValue(typed);
        await expect(link(page)).toHaveValue("https://example.com/draft");
      };
      // Closed and opened again.
      await open("week-10");
      await expect(panel(page)).toHaveCount(0);
      await open("week-10");
      await kept();
      // Another step has its own, empty form.
      await open("week-11");
      await expect(note(page)).toHaveValue("");
      await expect(link(page)).toHaveValue("");
      await note(page).fill("For week eleven");
      await open("week-10");
      await kept();

      await button(page, text.send).click();
      await expect(announced(page)).toHaveText(text.sent);
      await open("week-11");
      await expect(note(page)).toHaveValue("For week eleven");
      // Week 10 comes back; starting another step loads it without a reload.
      await mark(page);
      await site.db.query(`UPDATE "Step" SET "status" = 'in_progress' WHERE "id" = 'week-10'`);
      await open("week-13");
      await button(page, text.start).click();
      await expect(announced(page)).toHaveText(text.started);
      await open("week-10");
      await expect(note(page)).toHaveValue("");
      await expect(link(page)).toHaveValue("");
      expect(await marked(page)).toBe(true);
    });

    test("on a path that is not official has nothing to do and says nothing about approval", async ({ page, site }) => {
      for (const address of ["speaking/prepare", "testing-habits/plan", "terminal/files-search"]) {
        await visit(page, site, "omar", `/${locale}/dashboard/tracks/${address}`);
        const count = await stepButtons(page).count();
        for (let index = 0; index < count; index++) {
          await stepButtons(page).nth(index).click();
          await noControls(page);
          await expect(panel(page)).not.toContainText(text.approval);
          await expect(announced(page)).toHaveText("");
        }
      }
    });
  });

  test.describe(`a mentor's answer ${locale}`, () => {
    test("is shown where work waits: on the list, the big step and the track", async ({ page, site }) => {
      for (const [viewer, omars] of [["khalid", 2], ["sara", 2], ["noura", 2]] as const) {
        await visit(page, site, viewer, `/${locale}/dashboard`);
        const card = (id: string) => page.locator("main li").filter({ has: page.locator(`a[href$="/trainees/${id}"]`) });
        await expect(card("omar")).toContainText(waitingCount(omars));
        await expect(card("omar").locator("svg")).toHaveCount(1);
        if (viewer !== "khalid") await expect(card("lina")).not.toContainText(waitingCount(1).split(":")[0]);
        await expectSound(page);
        await card("omar").getByRole("link").click();
        const month = page.locator(`main a[href$="/trainees/omar/steps/month-3"]`);
        await expect(month).toContainText(waitingCount(1));
        const design = page.locator("main li").filter({ has: page.locator(`a[href$="/tracks/design"]`) });
        await expect(design).toContainText(waitingCount(1));
        await expect(page.getByRole("main")).not.toContainText(waitingCount(2));
        await expectSound(page);
      }
      // Omar himself gets no such marks.
      await visit(page, site, "omar", `/${locale}/dashboard`);
      await expect(page.getByRole("main")).not.toContainText(words.waitingCount.split(":")[0]);
    });

    for (const written of ["", "Nicely done"]) {
      test(`approves ${written ? "with" : "without"} a comment`, async ({ page, site }) => {
        await openStep(page, site, locale, "khalid", "week-9");
        await expect(panel(page).getByRole("heading", { name: new RegExp(nameOf("omar", locale)) })).toBeVisible();
        await expect(panel(page)).not.toContainText(text.yourNote);
        await expect(comment(page)).toHaveAccessibleDescription(text.commentHint);
        await tall(button(page, text.approve));
        await tall(button(page, text.return));
        await expectSound(page);
        await comment(page).fill(written);
        await mark(page);
        await comment(page).focus();
        await page.keyboard.press("Tab");
        await expect(button(page, text.approve)).toBeFocused();
        await page.keyboard.press("Enter");
        await expectChanged(page, "week-9", text.approved, "done");
        await noControls(page);
        const approvedBy = say("approvedBy", { name: nameOf("khalid", locale), date: "\u0000" }).split("\u0000")[0];
        await expect(panel(page)).toContainText(approvedBy);
        if (written) await expect(panel(page)).toContainText(written);
        await expectSound(page);

        await openStep(page, site, locale, "omar", "week-9");
        await expect(panel(page)).toContainText(approvedBy);
        if (written) await expect(panel(page)).toContainText(written);
        await noControls(page);
        // The mark on the list has one less.
        await visit(page, site, "khalid", `/${locale}/dashboard`);
        await expect(page.locator("main li")).toContainText(waitingCount(1));
      });
    }

    test("keeps a typed comment with its own step, until it is sent", async ({ page, site }) => {
      // A second step waiting for an answer.
      await site.db.query(`UPDATE "Step" SET "status" = 'waiting_review' WHERE "id" = 'week-10'`);
      await site.db.query(`INSERT INTO "StepSubmission" ("id", "stepId", "note") VALUES ('week-10-sent', 'week-10', 'Invented work')`);
      await openStep(page, site, locale, "khalid", "week-9");
      const open = (week: Week) => stepButtons(page).nth(places[week]).click();
      const typed = locale === "ar" ? "تعليق لم يُرسل" : "A comment not sent yet";
      await comment(page).fill(typed);
      await open("week-9");
      await expect(panel(page)).toHaveCount(0);
      await open("week-9");
      await expect(comment(page)).toHaveValue(typed);
      await open("week-10");
      await expect(comment(page)).toHaveValue("");
      await open("week-9");
      await expect(comment(page)).toHaveValue(typed);

      await mark(page);
      await button(page, text.approve).click();
      await expect(announced(page)).toHaveText(text.approved);
      // The same work waits again; answering the other step loads it without a reload.
      await site.db.query(`DELETE FROM "StepReview" WHERE "submissionId" = 'week-9-sent'`);
      await site.db.query(`UPDATE "Step" SET "status" = 'waiting_review' WHERE "id" = 'week-9'`);
      await open("week-10");
      await button(page, text.approve).click();
      await expect(announced(page)).toHaveText(text.approved);
      await open("week-9");
      await expect(comment(page)).toHaveValue("");
      expect(await marked(page)).toBe(true);
    });

    test("given again from a second tab: the same is accepted, another is refused", async ({ page, context, site }) => {
      // The same answer; the other decision; the same decision with a comment the first did not have.
      for (const again of ["same", "decision", "comment"] as const) {
        const same = again === "same";
        await site.reset();
        await openStep(page, site, locale, "khalid", "week-9");
        const other = await context.newPage();
        await openStep(other, site, locale, "khalid", "week-9");
        await button(other, text.approve).click();
        await expect(announced(other)).toHaveText(text.approved);
        await other.close();
        if (!same) await comment(page).fill("Changed my mind");
        await button(page, again === "decision" ? text.return : text.approve).click();
        await expect(announced(page)).toHaveText(same ? text.approved : text.answeredByYou);
        await expect(announced(page)).toBeFocused();
        await expect(panel(page).getByText(words.status.done, { exact: true })).toBeVisible();
        await noControls(page);
        await expectSound(page);
        await expect(panel(page)).not.toContainText("Changed my mind");
        const { rows } = await site.db.query(`SELECT "decision", "comment" FROM "StepReview" WHERE "submissionId" = 'week-9-sent'`);
        expect(rows).toEqual([{ decision: "approved", comment: null }]);
      }
    });

    test("returns only with a comment, which the trainee sees above the form", async ({ page, site }) => {
      await openStep(page, site, locale, "sara", "week-9");
      const before = await stepState(site.db);
      for (const blank of ["", "   "]) {
        await comment(page).fill(blank);
        await button(page, text.return).click();
        await expect(comment(page)).toHaveAccessibleDescription(`${text.commentHint} ${text.errors.commentMissing}`);
        await expect(comment(page)).toHaveAttribute("aria-invalid", "true");
        await expect(comment(page)).toBeFocused();
        await expect(comment(page)).toHaveValue(blank);
      }
      await expectSound(page);
      const long = "c".repeat(2001);
      await comment(page).fill(long);
      await button(page, text.approve).click();
      await expect(comment(page)).toHaveAccessibleDescription(`${text.commentHint} ${tooLong(2000)}`);
      await expect(comment(page)).toHaveValue(long);
      expect(await stepState(site.db)).toEqual(before);

      await comment(page).fill("Please add a test.");
      await mark(page);
      await button(page, text.return).focus();
      await page.keyboard.press("Enter");
      await expectChanged(page, "week-9", text.returned, "in_progress");
      await noControls(page);
      await expect(panel(page)).toContainText("Please add a test.");

      await openStep(page, site, locale, "omar", "week-9");
      await expect(panel(page)).toContainText("Please add a test.");
      await expect(stepButtons(page).nth(0)).toContainText(words.returned);
      await note(page).fill("Added it");
      await button(page, text.send).click();
      await expect(announced(page)).toHaveText(text.sent);
      // Only the latest exchange stays.
      await expect(panel(page)).toContainText("Added it");
      await expect(panel(page)).not.toContainText("Please add a test.");
      await expect(stepButtons(page).nth(0)).not.toContainText(words.returned);
    });

    test("comes too late when the other mentor answered first", async ({ page, browser, site }) => {
      await openStep(page, site, locale, "sara", "week-9");
      const context = await browser.newContext({ locale });
      try {
        const other = await context.newPage();
        await openStep(other, site, locale, "khalid", "week-9");
        await button(other, text.approve).click();
        await expect(announced(other)).toHaveText(text.approved);
      } finally {
        await context.close();
      }
      await comment(page).fill("Sara's answer");
      await button(page, text.return).click();
      await expect(announced(page)).toHaveText(text.answered);
      await expect(announced(page)).toBeFocused();
      await expect(panel(page).getByText(words.status.done, { exact: true })).toBeVisible();
      await expect(panel(page)).toContainText(nameOf("khalid", locale));
      await expect(panel(page)).not.toContainText("Sara's answer");
      await noControls(page);
      await expectSound(page);
    });

    test("cannot be given by the admin, who reads what was sent", async ({ page, site }) => {
      await openStep(page, site, locale, "noura", "week-9");
      await expect(panel(page)).toContainText(`My work on: ${weekOf("week-9").title.en}`);
      await expect(panel(page).locator("a")).not.toHaveCount(0);
      await noControls(page);
      await expectSound(page);
    });

    test("is not offered for steps that are not waiting, and nobody else starts them", async ({ page, site }) => {
      for (const viewer of ["khalid", "noura"]) {
        for (const week of ["week-10", "week-11", "week-12", "week-13"] as const) {
          await openStep(page, site, locale, viewer, week);
          await noControls(page);
        }
      }
    });
  });
}
