import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import ar from "../messages/ar.json";
import en from "../messages/en.json";

const languages = [
  { locale: "en", dir: "ltr", text: en, other: { locale: "ar", dir: "rtl", name: "العربية", text: ar } },
  { locale: "ar", dir: "rtl", text: ar, other: { locale: "en", dir: "ltr", name: "English", text: en } },
] as const;

function keys(value: object, prefix = ""): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === "object" ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

test("both languages have the same text keys", () => {
  expect(keys(ar).sort()).toEqual(keys(en).sort());
});

for (const { locale, dir, text, other } of languages) {
  test.describe(locale, () => {
    test("home page shows its text in the right direction and fits the screen", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });

      await page.goto(`/${locale}`);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect(page).toHaveTitle(text.app.name);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.home.title);
      for (const role of Object.values(text.home.roles)) {
        await expect(page.getByRole("heading", { name: role.name, exact: true })).toBeVisible();
      }

      const { overflow, logoX, switcherX } = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        logoX: document.querySelector("header a")!.getBoundingClientRect().x,
        switcherX: document.querySelector("header nav")!.getBoundingClientRect().x,
      }));
      expect(overflow).toBeLessThanOrEqual(0);
      expect(logoX < switcherX).toBe(dir === "ltr");
      expect(errors).toEqual([]);
    });

    test("has no accessibility violations", async ({ page }) => {
      for (const path of ["", "/missing-page"]) {
        await page.goto(`/${locale}${path}`);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      }
    });

    test("keyboard reaches the skip link, home link and language switch", async ({ page }) => {
      await page.goto(`/${locale}`);
      await page.keyboard.press("Tab");
      const skip = page.getByRole("link", { name: text.app.skipToContent });
      await expect(skip).toBeFocused();
      await expect(skip).toBeInViewport();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: text.app.name })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: other.name })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(`/${other.locale}`);
      await expect(page.locator("html")).toHaveAttribute("dir", other.dir);
      await expect(page.locator("html")).toHaveAttribute("lang", other.locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(other.text.home.title);
    });

    test("skip link moves focus to the content", async ({ page }) => {
      await page.goto(`/${locale}`);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(page.locator("main")).toBeFocused();
    });

    test("unknown address shows a translated page, and switching language keeps the address", async ({ page }) => {
      const response = await page.goto(`/${locale}/missing-page`);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(text.notFound.title);
      await page.getByRole("link", { name: other.name }).click();
      await expect(page).toHaveURL(`/${other.locale}/missing-page`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(other.text.notFound.title);
    });

    test.describe("first visit", () => {
      test.use({ locale: locale === "ar" ? "ar-SA" : "en-US" });
      test("opens in the browser's language", async ({ page }) => {
        await page.goto("/");
        await expect(page).toHaveURL(`/${locale}`);
      });
    });
  });
}
