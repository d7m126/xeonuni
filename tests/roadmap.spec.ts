// The 26-week roadmap in the sample data, and how its many-line descriptions show.
import { expect, test } from "@playwright/test";
import * as sample from "../prisma/sample-data";
import { getTraineeDashboard } from "../src/lib/dashboard/get-trainee-dashboard";
import { open } from "./helpers/pages";

const company = sample.paths.find((path) => path.id === "company")!;
const weeks = company.bigSteps.flatMap((bigStep) => bigStep.steps);
const arabic = /\p{Script=Arabic}/u;
const headings = {
  checklist: ["Monthly acceptance checklist:", "قائمة القبول الشهرية:"],
  gates: ["Final quality gates:", "بوابات الجودة النهائية:"],
};

test.describe("roadmap data", () => {
  // No browser needed, so run once instead of once per screen size.
  test.skip(({ isMobile }) => isMobile, "the sample data does not depend on the screen size");

  test("six months of 4, 4, 5, 4, 4 and 5 weeks, one due each week", () => {
    expect(company.bigSteps.map((b) => b.id)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `month-${n}`));
    expect(company.bigSteps.map((b) => b.steps.length)).toEqual([4, 4, 5, 4, 4, 5]);
    expect(weeks.map((s) => s.id)).toEqual(Array.from({ length: 26 }, (_, i) => `week-${i + 1}`));
    expect(company.startsInDays).toBe(-73);
    expect(weeks.map((s) => s.dueInDays)).toEqual(weeks.map((_, i) => 7 * (i + 1) - 73));
  });

  test("every text is in both languages, with the same lines and bullets", () => {
    const texts = [
      company.title,
      company.goal!,
      ...company.bigSteps.map((b) => b.title),
      ...weeks.flatMap((s) => [s.title, s.description!]),
    ];
    for (const { en, ar } of texts) {
      expect(en?.trim(), ar).toBeTruthy();
      expect(ar, en).toMatch(arabic);
      expect(en).not.toMatch(arabic);
      const lines = [en!.split("\n"), ar!.split("\n")];
      expect(lines[1].length, en).toBe(lines[0].length);
      // Blank lines and bullets are on the same lines, and every written Arabic line has Arabic.
      const shape = (line: string) => (line === "" ? "blank" : line.startsWith("• ") ? "bullet" : "text");
      expect(lines[1].map(shape), en).toEqual(lines[0].map(shape));
      for (const line of lines[1].filter(Boolean)) expect(line).toMatch(arabic);
    }
  });

  test("the monthly checklist ends each month, and the final gates end the path", () => {
    const lastOfMonth = company.bigSteps.map((b) => b.steps.at(-1)!.id);
    for (const [language, index] of [["en", 0], ["ar", 1]] as const) {
      const having = (heading: string) =>
        weeks.filter((s) => s.description![language]!.split("\n").includes(heading)).map((s) => s.id);
      expect(having(headings.checklist[index])).toEqual(lastOfMonth);
      expect(having(headings.gates[index])).toEqual(["week-26"]);
    }
  });

  test("links are https only", () => {
    const links = weeks.flatMap((s) => (s.link === undefined ? [] : [s.link]));
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(new URL(link).protocol, link).toBe("https:");
  });
});

for (const [locale, direction] of [["en", "ltr"], ["ar", "rtl"]] as const) {
  test(`${locale}: a week's description shows line by line, without sideways scroll`, async ({ page }) => {
    const { path } = await getTraineeDashboard(locale);
    for (const [month, week] of [["month-3", "week-10"], ["month-6", "week-26"]]) {
      const bigStep = path.bigSteps.find((b) => b.id === month)!;
      const index = bigStep.steps.findIndex((s) => s.id === week);
      const { description } = bigStep.steps[index];
      await open(page, locale, undefined, month);
      await page.locator("main ol > li > button").nth(index).click();
      const text = page.locator('main [role="region"] p bdi').filter({ hasText: description!.split("\n")[1] });
      await expect(text).toHaveCSS("direction", direction);
      // What is on screen keeps every line and every blank line between the parts.
      expect((await text.evaluate((e) => (e.parentElement as HTMLElement).innerText)).split("\n")).toEqual(
        description!.split("\n"),
      );
      // At the project's own size (a computer or a phone), then the narrowest phone.
      for (const width of [page.viewportSize()!.width, 320]) {
        await page.setViewportSize({ width, height: 800 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
          `${week} at ${width}px`,
        ).toBeLessThanOrEqual(0);
      }
    }
  });
}
