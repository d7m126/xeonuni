// The "view as" menu, the list of trainees, reading a trainee's pages and "Who can see this?".
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { Client } from "pg";
import { createTranslator } from "next-intl";
import { people } from "../prisma/sample-data";
import ar from "../messages/ar.json";
import en from "../messages/en.json";
import { getTraineeList } from "../src/lib/dashboard/get-trainee-dashboard";
import { startApp } from "./helpers/app";
import { createSampleDatabase } from "./helpers/database";
import { khalid, noura, sara, viewAs } from "./helpers/people";

const locales = ["en", "ar"] as const;
type Locale = (typeof locales)[number];
const messages = { en, ar };

const nameOf = (id: string, locale: Locale) => people.find((p) => p.id === id)!.name[locale]!;
const roleOf = (id: string) => people.find((p) => p.id === id)!.role;

const trigger = (page: Page, locale: Locale) =>
  page.getByRole("banner").getByRole("button", { name: messages[locale].viewAs.label });
const menu = (page: Page) => page.getByRole("menu");
const item = (page: Page, locale: Locale, id: string) =>
  menu(page).getByRole("menuitemradio", { name: nameOf(id, locale), exact: true });

async function visit(page: Page, address: string) {
  const response = await page.goto(address);
  await page.waitForLoadState("networkidle");
  return response;
}

async function choose(page: Page, locale: Locale, id: string) {
  await trigger(page, locale).click();
  await item(page, locale, id).click();
  await expect(trigger(page, locale)).toContainText(nameOf(id, locale));
}

async function expectSound(page: Page) {
  // Colours fade in after a hover or focus.
  await page.waitForTimeout(250);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: size.height });
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.setViewportSize(size);
}

async function tall(target: Locator) {
  expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
}

const notFound = (page: Page, locale: Locale) =>
  expect(page.getByRole("heading", { level: 1 })).toHaveText(messages[locale].notFound.title);

for (const locale of locales) {
  const text = messages[locale];
  const dir = locale === "ar" ? "rtl" : "ltr";

  test.describe(`the view as menu ${locale}`, () => {
    test("lists the five people in groups and marks the chosen one without color", async ({ page }) => {
      await visit(page, `/${locale}/dashboard`);
      const button = trigger(page, locale);
      await expect(button).toContainText(nameOf("omar", locale));
      await expect(button).toHaveAttribute("aria-expanded", "false");
      await tall(button);
      await button.click();
      await expect(menu(page)).toBeVisible();
      await expect(menu(page)).toHaveAttribute("dir", dir);
      await expect(menu(page)).toHaveAccessibleDescription(text.viewAs.note);
      for (const [role, ids] of [["trainee", ["omar", "lina"]], ["mentor", ["khalid", "sara"]], ["admin", ["noura"]]] as const) {
        const group = menu(page).getByRole("group", { name: text.viewAs.groups[role], exact: true });
        await expect(group.getByRole("menuitemradio")).toHaveCount(ids.length);
        for (const id of ids) await expect(group.getByRole("menuitemradio", { name: nameOf(id, locale), exact: true })).toBeVisible();
      }
      await expect(menu(page).getByRole("menuitemradio")).toHaveCount(5);
      for (const option of await menu(page).getByRole("menuitemradio").all()) await tall(option);
      const chosen = item(page, locale, "omar");
      await expect(chosen).toHaveAttribute("aria-checked", "true");
      await expect(chosen).toHaveCSS("font-weight", "600");
      await expect(chosen.locator("svg")).toBeVisible();
      await expect(item(page, locale, "sara")).toHaveAttribute("aria-checked", "false");
      await expect(item(page, locale, "sara").locator("svg")).toHaveCount(0);
      // The check mark is at the end of the line: left in Arabic, right in English.
      const [row, mark] = [await chosen.boundingBox(), await chosen.locator("svg").boundingBox()];
      expect(mark!.x + mark!.width / 2 > row!.x + row!.width / 2).toBe(locale === "en");
      const box = (await menu(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
      // Only the menu: Radix hides the rest of the page while it is open.
      await page.waitForTimeout(250);
      expect((await new AxeBuilder({ page }).include('[role="menu"]').analyze()).violations).toEqual([]);
    });

    test("opens and chooses with the keyboard", async ({ page }) => {
      await visit(page, `/${locale}/dashboard`);
      // Skip link, home link, language switch, "view as".
      for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
      await expect(trigger(page, locale)).toBeFocused();
      for (const key of ["Enter", "Space", "ArrowDown"]) {
        await page.keyboard.press(key);
        await expect(menu(page)).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(menu(page)).toHaveCount(0);
        await expect(trigger(page, locale)).toBeFocused();
      }
      await page.keyboard.press("Enter");
      await page.keyboard.press("End");
      await expect(item(page, locale, "noura")).toBeFocused();
      await page.keyboard.press("Home");
      const first = menu(page).getByRole("menuitemradio").first();
      await expect(first).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(menu(page).getByRole("menuitemradio").nth(1)).toBeFocused();
      await expect(menu(page).getByRole("menuitemradio").nth(1)).not.toHaveCSS("box-shadow", "none");
      await page.keyboard.press("End");
      // Radix moves the focus a moment after the key.
      await expect(item(page, locale, "noura")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.trainees.all);
      await expect(menu(page)).toHaveCount(0);
      await expect(trigger(page, locale)).toContainText(nameOf("noura", locale));
      expect(new URL(page.url()).pathname).toBe(`/${locale}/dashboard`);
    });

    test("closes on a click outside, and choosing the same person changes nothing", async ({ page }) => {
      await visit(page, `/${locale}/dashboard`);
      await trigger(page, locale).click();
      await expect(menu(page)).toBeVisible();
      // A corner of the page, away from the menu.
      await page.mouse.click(2, page.viewportSize()!.height - 2);
      await expect(menu(page)).toHaveCount(0);
      await expect(trigger(page, locale)).toContainText(nameOf("omar", locale));
      await trigger(page, locale).click();
      await item(page, locale, "omar").click();
      await expect(menu(page)).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(nameOf("omar", locale));
    });

    test("goes to the dashboard from any dashboard page, and keeps the person across languages", async ({ page }) => {
      for (const from of ["dashboard/tracks/design", "dashboard/steps/no-such-step", "dashboard/no-such-page"]) {
        await page.context().clearCookies();
        await visit(page, `/${locale}/${from}`);
        await choose(page, locale, "sara");
        await expect(page).toHaveURL(`/${locale}/dashboard`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.trainees.mine);
        await expect(page.locator("html")).toHaveAttribute("dir", dir);
      }
      const cookie = (await page.context().cookies()).find((c) => c.name === "view-as")!;
      expect(cookie).toMatchObject({ value: "sara", httpOnly: true, sameSite: "Lax", secure: false });
      expect(await page.evaluate(() => document.cookie)).not.toContain("view-as");
      const other = locale === "en" ? "ar" : "en";
      await page.locator(`a[hreflang="${other}"]`).click();
      await expect(page).toHaveURL(`/${other}/dashboard`);
      await expect(trigger(page, other)).toContainText(nameOf("sara", other));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages[other].trainees.mine);
    });

    test("keeps the chosen person when a link on another site is followed", async ({ page }) => {
      await visit(page, `/${locale}/dashboard`);
      await choose(page, locale, "sara");
      const app = new URL(page.url()).origin;
      await page.route("http://another-site.example/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<a href="${app}/${locale}/dashboard">the app</a>`,
        }),
      );
      await page.goto("http://another-site.example/");
      await page.getByRole("link", { name: "the app" }).click();
      await expect(page).toHaveURL(`${app}/${locale}/dashboard`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.trainees.mine);
      await expect(trigger(page, locale)).toContainText(nameOf("sara", locale));
    });

    test("is on every dashboard page and not on the home page", async ({ page }) => {
      await viewAs(page.context(), "noura");
      for (const at of ["", "/trainees/omar", "/trainees/lina/steps/lina-welcome", "/trainees/omar/tracks/design", "/trainees/omar/tracks/design/basics", "/trainees/nobody", "/nothing/here"]) {
        await visit(page, `/${locale}/dashboard${at}`);
        await expect(trigger(page, locale), at).toBeVisible();
      }
      await visit(page, `/${locale}`);
      await expect(page.getByRole("banner")).toBeVisible();
      await expect(trigger(page, locale)).toHaveCount(0);
      // Also not after moving there, and back, inside the app.
      await page.getByRole("link", { name: text.home.dashboardLink }).click();
      await expect(trigger(page, locale)).toBeVisible();
      await page.getByRole("banner").getByRole("link").first().click();
      await expect(page).toHaveURL(`/${locale}`);
      await expect(page.getByRole("link", { name: text.home.dashboardLink })).toBeVisible();
      await expect(trigger(page, locale)).toHaveCount(0);
    });

    test("shows nothing of the previous person after a switch", async ({ page }) => {
      await visit(page, `/${locale}/dashboard`);
      await choose(page, locale, "sara");
      await page.getByRole("link", { name: nameOf("lina", locale), exact: true }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(nameOf("lina", locale));
      await page.waitForLoadState("networkidle");

      await choose(page, locale, "omar");
      await expect(page).toHaveURL(`/${locale}/dashboard`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(nameOf("omar", locale));
      // Going back to Lina's page, now as Omar.
      await page.goBack();
      await expect(page).toHaveURL(`/${locale}/dashboard/trainees/lina`);
      await notFound(page, locale);
      await expect(page.getByRole("main")).not.toContainText(nameOf("lina", locale));

      // And a trainee's own page is not left for the next person either.
      await visit(page, `/${locale}/dashboard`);
      await page.getByRole("link", { name: /./ }).and(page.locator(`a[href="/${locale}/dashboard/tracks/speaking"]`)).click();
      await expect(page).toHaveURL(`/${locale}/dashboard/tracks/speaking`);
      await page.waitForLoadState("networkidle");
      await choose(page, locale, "khalid");
      await expect(page).toHaveURL(`/${locale}/dashboard`);
      await page.goBack();
      await expect(page).toHaveURL(`/${locale}/dashboard/tracks/speaking`);
      await notFound(page, locale);
    });
  });

  test.describe(`the list of trainees ${locale}`, () => {
    for (const [viewer, title, ids] of [
      [khalid, "mine", ["omar"]],
      [sara, "mine", ["omar", "lina"]],
      [noura, "all", ["omar", "lina"]],
    ] as const) {
      test(`${viewer.id} sees their trainees, each with path and progress`, async ({ page }) => {
        const list = await getTraineeList(locale, viewer);
        await viewAs(page.context(), viewer.id);
        await visit(page, `/${locale}/dashboard`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.trainees[title]);
        await expect(page).toHaveTitle(new RegExp(`^${text.trainees[title]} \\|`));
        const cards = page.locator("main li");
        await expect(cards).toHaveCount(ids.length);
        const progress = createTranslator({ locale, messages: text, namespace: "dashboard" });
        const number = (n: number) => n.toLocaleString(locale === "ar" ? "ar-u-nu-latn" : "en");
        for (const [index, id] of ids.entries()) {
          const card = cards.nth(index);
          const { path } = list[index];
          await expect(card.getByRole("heading", { level: 2 })).toHaveText(nameOf(id, locale));
          await expect(card).toContainText(path!.title);
          await expect(card).toContainText(
            progress("progress", { done: number(path!.progress.done), count: path!.progress.total, number: number(path!.progress.total) }),
          );
          await tall(card);
        }
        await expectSound(page);

        // Tab from the menu to each card's link, and Enter opens it.
        await trigger(page, locale).focus();
        for (const id of ids) {
          await page.keyboard.press("Tab");
          await expect(page.getByRole("link", { name: nameOf(id, locale), exact: true })).toBeFocused();
        }
        await page.keyboard.press("Enter");
        const last = ids[ids.length - 1];
        await expect(page).toHaveURL(`/${locale}/dashboard/trainees/${last}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(nameOf(last, locale));

        // A click anywhere on a card opens it.
        await visit(page, `/${locale}/dashboard`);
        const box = (await cards.first().boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height - 8);
        await expect(page).toHaveURL(`/${locale}/dashboard/trainees/${ids[0]}`);
      });
    }

    test("says so when a trainee has no path, and when there is nobody", async ({ page }) => {
      const database = await createSampleDatabase();
      const db = new Client({ connectionString: database.url });
      await db.connect();
      const app = await startApp(database.url);
      try {
        await db.query(`INSERT INTO "Person" ("id", "nameEn", "nameAr", "role") VALUES ('zed', 'Invented Zed', 'ياسر المخترع', 'trainee')`);
        await db.query(`DELETE FROM "MentorAssignment" WHERE "mentorId" = 'khalid'`);
        const zed = locale === "ar" ? "ياسر المخترع" : "Invented Zed";
        const as = async (id: string, at = "") => {
          await viewAs(page.context(), id, app.url);
          return visit(page, `${app.url}/${locale}/dashboard${at}`);
        };

        await as("khalid");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.trainees.mine);
        await expect(page.getByText(text.trainees.noneMine, { exact: true })).toBeVisible();
        await expect(page.locator("main li")).toHaveCount(0);
        await expectSound(page);

        await as("noura");
        const card = page.locator("main li").filter({ hasText: zed });
        await expect(card).toContainText(text.trainees.noPath);
        await card.getByRole("link").click();
        await expect(page).toHaveURL(`${app.url}/${locale}/dashboard/trainees/zed`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(zed);
        await expect(page.getByText(text.dashboard.noPath, { exact: true })).toBeVisible();
        await expect(page.getByText(text.tracks.noneOther, { exact: true })).toBeVisible();
        await expect(page.locator("main ol, main summary")).toHaveCount(0);
        await expectSound(page);

        // Omar stays in the database: he is who an unknown visitor is.
        await db.query(`UPDATE "Person" SET "role" = 'mentor' WHERE "role" = 'trainee'`);
        await as("noura");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.trainees.all);
        await expect(page.getByText(text.trainees.noneAll, { exact: true })).toBeVisible();
        await expectSound(page);
      } finally {
        await app.stop();
        await db.end();
        await database.drop();
      }
    });
  });

  test.describe(`a trainee's pages read by someone else ${locale}`, () => {
    test("link to each other, say who is read and offer nothing to change", async ({ page }) => {
      await viewAs(page.context(), "sara");
      const root = `/${locale}/dashboard/trainees/lina`;
      await visit(page, root);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(nameOf("lina", locale));
      await expect(page.locator("main summary")).toHaveCount(0);
      await expect(page.locator("main form, main input, main textarea, main select, main button")).toHaveCount(0);
      // Only her own things, and nothing private.
      await expect(page.locator(`main a[href*="lina-photography"]`)).toHaveCount(0);
      await expect(page.getByRole("main")).toContainText(text.tracks.noneOther);
      await expect(page.getByRole("heading", { name: text.tracks.titleOther, exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: text.nextStep.titleOther, exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: text.tracks.title, exact: true })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: text.nextStep.title, exact: true })).toHaveCount(0);
      await expect(page.getByRole("main")).toContainText(text.learningPath.returnedStepOther);
      const hrefs = await page.locator("main a").evaluateAll((links) => links.map((a) => a.getAttribute("href")!));
      const list = `/${locale}/dashboard`;
      for (const href of hrefs.filter((h) => h.startsWith(`/${locale}/`) && h !== list)) {
        expect(href.startsWith(root), href).toBe(true);
      }
      await expect(page.locator(`main a[href="${list}"]`)).toContainText(text.trainees.backMine);
      await expectSound(page);

      await page.locator(`main a[href="${root}/steps/lina-welcome"]`).first().click();
      await expect(page).toHaveURL(`${root}/steps/lina-welcome`);
      await expect(page.getByRole("main")).toContainText(text.learningPath.returnedOther);
      await expectSound(page);
      // As on her own pages, a company big step leads back to the path, here on her page.
      const back = page.locator(`main a[href="${root}"]`);
      const [, company] = (await back.textContent())!.match(new RegExp(`^${text.pathBlock.backTo.replace("{title}", "(.+)")}$`))!;
      expect(company.length).toBeGreaterThan(0);
      await back.click();
      await expect(page).toHaveURL(root);
    });

    test("a track and its big step lead back up", async ({ page }) => {
      await viewAs(page.context(), "noura");
      const root = `/${locale}/dashboard/trainees/omar`;
      await visit(page, root);
      await page.locator(`main a[href="${root}/tracks/design"]`).click();
      await expect(page).toHaveURL(`${root}/tracks/design`);
      await expect(page.getByRole("main")).toContainText(text.pathBlock.other.track.official);
      await expect(page.getByRole("main")).not.toContainText(text.pathBlock.approvedTrack);
      await expectSound(page);
      await page.locator(`main a[href="${root}/tracks/design/basics"]`).first().click();
      await expect(page).toHaveURL(`${root}/tracks/design/basics`);
      await expectSound(page);
      await page.locator(`main a[href="${root}/tracks/design"]`).click();
      await expect(page).toHaveURL(`${root}/tracks/design`);
      const back = page.locator(`main a[href="${root}"]`);
      await expect(back).toContainText(nameOf("omar", locale));
      await back.click();
      await expect(page).toHaveURL(root);
      await expect(page.locator(`main a[href*="/speaking"]`)).toHaveCount(0);
      await page.locator(`main a[href="${root}/tracks/terminal"]`).click();
      await expect(page.getByRole("main")).toContainText(text.pathBlock.other.track.shared);
    });
  });

  test.describe(`Who can see this? ${locale}`, () => {
    const summary = (page: Page) => page.locator("main summary");
    const panel = (page: Page) => page.locator("main details > div");
    const names = (ids: string[], in_: Locale) => new Intl.ListFormat(in_).format(ids.map((id) => nameOf(id, in_)));
    const form = (key: "mentors" | "admins", count: number) =>
      createTranslator({ locale, messages: text, namespace: "whoCanSee" })(key, { count });

    for (const [id, mentors] of [["omar", ["khalid", "sara"]], ["lina", ["sara"]]] as const) {
      test(`names ${id}'s mentors and the admin, and opens by keyboard`, async ({ page }) => {
        await viewAs(page.context(), id);
        await visit(page, `/${locale}/dashboard`);
        await expect(summary(page)).toHaveText(new RegExp(text.whoCanSee.title.replace("?", "\\?")));
        await expect(panel(page)).toBeHidden();
        await tall(summary(page));
        // Skip link, home link, language switch, "view as", then this.
        for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
        await expect(summary(page)).toBeFocused();
        await expect(summary(page)).not.toHaveCSS("box-shadow", "none");
        for (const key of ["Enter", "Space"]) {
          await page.keyboard.press(key);
          await expect(panel(page)).toBeVisible();
          await expect(panel(page).locator("p")).toHaveText([
            `${form("mentors", mentors.length)} ${names([...mentors], locale)}`,
            `${form("admins", 1)} ${nameOf("noura", locale)}`,
            text.whoCanSee.private,
          ]);
          await expectSound(page);
          await summary(page).focus();
          await page.keyboard.press(key);
          await expect(panel(page)).toBeHidden();
        }
      });
    }

    test("counts nobody, one, two and several", async ({ page }) => {
      const database = await createSampleDatabase();
      const db = new Client({ connectionString: database.url });
      await db.connect();
      const app = await startApp(database.url);
      try {
        const lines = async () => {
          await visit(page, `${app.url}/${locale}/dashboard`);
          await summary(page).click();
          await expect(panel(page)).toBeVisible();
          return panel(page).locator("p").allTextContents();
        };
        const add = (id: string, role: string) =>
          db.query(`INSERT INTO "Person" ("id", "nameEn", "nameAr", "role") VALUES ($1, $1, $1, $2)`, [id, role]);

        await db.query(`DELETE FROM "MentorAssignment"`);
        await db.query(`UPDATE "Person" SET "role" = 'mentor' WHERE "id" = 'noura'`);
        expect(await lines()).toEqual([text.whoCanSee.noMentor, text.whoCanSee.private]);

        await add("admin-a", "admin");
        await add("admin-b", "admin");
        for (const id of ["khalid", "sara", "noura"]) {
          await db.query(`INSERT INTO "MentorAssignment" ("mentorId", "traineeId") VALUES ($1, 'omar')`, [id]);
        }
        const [mentors, admins] = await lines();
        expect(mentors.startsWith(`${form("mentors", 3)} `)).toBe(true);
        for (const id of ["khalid", "sara", "noura"]) expect(mentors).toContain(nameOf(id, locale));
        expect(admins.startsWith(`${form("admins", 2)} `)).toBe(true);
        expect(admins).toContain("admin-a");
        expect(admins).toContain("admin-b");

        await db.query(`DELETE FROM "MentorAssignment" WHERE "mentorId" = 'noura'`);
        expect((await lines())[0].startsWith(`${form("mentors", 2)} `)).toBe(true);
      } finally {
        await app.stop();
        await db.end();
        await database.drop();
      }
    });

    test("is only on the trainee's own dashboard", async ({ page }) => {
      for (const [viewer, at] of [
        ["omar", "/tracks/design"], ["omar", "/tracks/design/basics"], ["omar", "/trainees/lina"],
        ["khalid", ""], ["sara", "/trainees/omar"], ["noura", ""], ["noura", "/trainees/lina"],
      ]) {
        expect(roleOf(viewer)).toBeDefined();
        await viewAs(page.context(), viewer);
        await visit(page, `/${locale}/dashboard${at}`);
        await expect(page.getByRole("main")).not.toContainText(text.whoCanSee.title);
        await expect(summary(page)).toHaveCount(0);
      }
    });
  });
}
