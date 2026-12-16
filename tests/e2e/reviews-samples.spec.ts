import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { getDict, langs, localePath, settle } from "./helpers";
import { reviewForm } from "./review-form";

// Sections filled with src/content/reviews/samples/: a separate build in dist-samples/ (playwright.config.ts).
test.beforeEach(async ({ page }) => {
  if (!process.env.BASE_URL) return;
  await page.goto("/");
  test.skip((await page.locator("[data-review-sample]").count()) === 0, "this server shows no samples");
});

for (const lang of langs) {
  const t = getDict(lang).reviews;
  const counter = (range: string, total: number) =>
    t.counter.replace("{range}", range).replace("{total}", String(total));

  test.describe(`/${lang} reviews with samples`, () => {
    test("home shows the 10 newest, page language first, each marked as a sample", async ({ page }) => {
      await page.goto(localePath(lang));
      const cards = page.getByTestId("reviews").locator("[data-review]");
      await expect(cards).toHaveCount(10);
      await expect(page.locator('[data-review="sample-oldest"]')).toHaveCount(0);
      await expect(cards.first().locator("[data-verbatim][lang]")).toHaveAttribute("lang", lang === "kz" ? "kk" : "ru");
      await expect(page.getByTestId("reviews").getByText(t.sample, { exact: true }).first()).toBeVisible();
    });

    test("stars match the rating, 1 to 5", async ({ page }) => {
      await page.goto(localePath(lang));
      for (const [id, rating] of [
        ["sample-no-city", 1],
        ["sample-erzhan", 4],
        ["sample-aigerim", 5],
      ] as const) {
        const card = page.locator(`[data-review="${id}"]`);
        await expect(
          card.getByRole("img", { name: `${t.rating}: ${t.outOf.replace("{n}", String(rating))}` }),
        ).toHaveCount(1);
        await expect(card.locator("svg.fill-gold")).toHaveCount(rating);
      }
      // No city: no stray separator.
      await expect(page.locator('[data-review="sample-no-city"]').getByText(/^WhatsApp · /)).toHaveCount(1);
    });

    test("arrows page through the list and stop at both ends", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name.includes("mobile"), "phones swipe");
      await page.goto(localePath(lang));
      await settle(page);
      const section = page.getByTestId("reviews");
      const count = section.getByTestId("reviews-counter");
      const prev = section.getByRole("button", { name: t.prev });
      const next = section.getByRole("button", { name: t.next });
      await expect(count).toHaveText(counter("1–3", 10));
      await expect(prev).toHaveAttribute("aria-disabled", "true");
      for (const range of ["4–6", "7–9", "8–10"]) {
        await next.click();
        await expect(count).toHaveText(counter(range, 10));
      }
      await expect(next).toHaveAttribute("aria-disabled", "true");
      await expect(next, "focus stays on the arrow").toBeFocused();
      await prev.click();
      await expect(count).toHaveText(counter("5–7", 10));
    });

    test("swiping moves the dots and the counter", async ({ page }, testInfo) => {
      test.skip(!testInfo.project.name.includes("mobile"), "phones only");
      await page.goto(localePath(lang));
      await settle(page);
      const section = page.getByTestId("reviews");
      const count = section.getByTestId("reviews-counter-mobile");
      await expect(count).toHaveText(counter("1", 10));
      const list = section.getByRole("region", { name: t.list });
      await list.evaluate((el) => el.scrollTo({ left: 314 }));
      await expect(count).toHaveText(counter("2", 10));
      await list.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
      await expect(count).toHaveText(counter("10", 10));
    });

    test("filter shows one product, resets the position and fills in the form", async ({ page }) => {
      await page.goto(localePath(lang));
      await settle(page);
      const section = page.getByTestId("reviews");
      const chips = section.getByRole("group", { name: t.filter });
      const all = chips.getByRole("button", { name: t.all, exact: true });
      const gum = chips.getByRole("button", { name: t.products.gum, exact: true });
      await section.getByRole("region", { name: t.list }).evaluate((el) => el.scrollTo({ left: el.scrollWidth }));

      await gum.click();
      await expect(gum).toHaveAttribute("aria-pressed", "true");
      await expect(all).toHaveAttribute("aria-pressed", "false");
      await expect(section.locator("[data-review]")).toHaveCount(2);
      await expect(section.locator("[data-review]").first()).toBeInViewport();

      await section.getByRole("button", { name: t.leave }).click();
      await expect(reviewForm(page, lang).product(t.products.gum)).toBeChecked();
      await page.keyboard.press("Escape");

      await all.click();
      await expect(section.locator("[data-review]")).toHaveCount(10);
    });

    test("a long review unfolds and folds back; short ones have no button", async ({ page }) => {
      await page.goto(localePath(lang));
      await settle(page);
      const card = page.locator('[data-review="sample-long"]');
      const text = card.locator("p[data-verbatim]");
      const folded = (await text.boundingBox())!.height;
      await card.getByRole("button", { name: t.more }).click();
      const less = card.getByRole("button", { name: t.less });
      await expect(less).toHaveAttribute("aria-expanded", "true");
      expect((await text.boundingBox())!.height).toBeGreaterThan(folded);
      await less.click();
      await expect(card.getByRole("button", { name: t.more })).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator('[data-review="sample-aigerim"]').getByRole("button")).toHaveCount(0);
    });

    test("product page: up to 3 reviews of this product, average, link to the home section", async ({ page }) => {
      await page.goto(localePath(lang, "/product/lollipop"));
      await settle(page);
      const section = page.getByTestId("reviews");
      await expect(section.getByRole("heading", { name: t.about.lollipop })).toBeVisible();
      await expect(section.locator("[data-review]")).toHaveCount(3);
      // Six samples: 5 5 5 4 5 5.
      await expect(section.getByTestId("product-rating")).toContainText("4,8 · 6");
      await section.getByRole("link", { name: t.allOnHome }).click();
      await expect(page).toHaveURL(new RegExp(`${localePath(lang)}#reviews$`));
      await expect(page.getByTestId("reviews")).toBeInViewport();
    });

    test("catalog cards show the average", async ({ page }) => {
      await page.goto(localePath(lang, "/catalog"));
      await expect(page.getByTestId("card-rating")).toHaveCount(3);
    });

    test("filled sections are accessible and don't widen the page", async ({ page }) => {
      for (const path of ["/", "/product/lollipop", "/catalog"]) {
        await page.goto(localePath(lang, path));
        await settle(page);
        const { violations } = await new AxeBuilder({ page }).analyze();
        const blocking = violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`);
        expect.soft(blocking, path).toEqual([]);
        const overflow = await page.evaluate(() => document.body.scrollWidth - document.body.clientWidth);
        expect.soft(overflow, `${path}: horizontal overflow, px`).toBe(0);
      }
    });
  });
}
