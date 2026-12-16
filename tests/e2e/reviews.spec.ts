import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { discoverPages, getDict, hasDist, langs, localePath, recordGoogle, settle, withoutLang } from "./helpers";
import astroConfig from "../../astro.config.mjs";
import { reviewsLang } from "../../src/i18n/index";
import { messageAfter, reviewForm, stubWhatsapp } from "./review-form";

// The build that goes to the hosting: real reviews only, possibly none. The form works either way.
// Cards, filter and arrows: reviews-samples.spec.ts.

for (const lang of langs) {
  const t = getDict(lang).reviews;

  const openForm = async (page: Page, path = "/") => {
    await page.goto(localePath(lang, path));
    await settle(page);
    const opener = page
      .getByTestId("reviews")
      .getByRole("button", { name: new RegExp(`^(${t.leave}|${t.noneButton})`) });
    await opener.click();
    const form = reviewForm(page, lang);
    await expect(form.dialog).toBeVisible();
    return { form, opener };
  };

  test.describe(`/${lang} reviews`, () => {
    test("no sample reviews on the site", async ({ page, request }) => {
      test.skip(!hasDist, "dev shows samples on purpose");
      for (const path of ["/", "/catalog/"]) {
        const html = await (await request.get(localePath(lang, path))).text();
        expect(html, path).not.toContain("data-review-sample");
      }
      await page.goto(localePath(lang));
      await expect(page.getByTestId("reviews").getByText(t.sample, { exact: true })).toHaveCount(0);
    });

    test("untranslated texts are marked as Russian for screen readers", async ({ page }) => {
      await page.goto(localePath(lang));
      const section = page.getByTestId("reviews");
      if (reviewsLang(lang) === lang) await expect(section).not.toHaveAttribute("lang");
      else await expect(section).toHaveAttribute("lang", "ru");
    });

    test("every product page shows its reviews or an invitation, never an empty block", async ({ page, request }) => {
      const pages = (await discoverPages(request, lang)).filter((p) => withoutLang(p).startsWith("/product/"));
      expect(pages.length).toBeGreaterThan(0);
      for (const path of pages) {
        await test.step(path, async () => {
          await page.goto(path);
          const section = page.getByTestId("reviews");
          const cards = await section.locator("[data-review]").count();
          await expect(section.getByTestId("reviews-empty")).toHaveCount(cards === 0 ? 1 : 0);
          await expect(section.getByTestId("product-rating")).toHaveCount(cards === 0 ? 0 : 1);
        });
      }
    });

    test("the product in a review leads to its page; on that page it is not a link", async ({ page }) => {
      await page.goto(localePath(lang));
      const links = page.getByTestId("reviews").locator("[data-review]").getByRole("link", { name: t.purchase });
      test.skip((await links.count()) === 0, "no reviews now");
      await links.first().click();
      await expect(page).toHaveURL(new RegExp(`${localePath(lang, "/product/")}[a-z]+/$`));
      await expect(page.getByTestId("reviews").locator("[data-review]").first()).toBeVisible();
      await expect(links).toHaveCount(0);
    });

    test("reviews from Kaspi link to their source", async ({ page }) => {
      await page.goto(localePath(lang));
      const links = page
        .getByTestId("reviews")
        .locator("[data-review]")
        .getByRole("link", { name: /^Kaspi\.kz · / });
      test.skip((await links.count()) === 0, "no Kaspi reviews now");
      for (const link of await links.all()) {
        await expect(link).toHaveAttribute("href", /^https:\/\/kaspi\.kz\/shop\/p\//);
        await expect(link).toHaveAttribute("target", "_blank");
      }
    });

    test("a filled form opens WhatsApp with the whole review", async ({ page }) => {
      await stubWhatsapp(page);
      const { form } = await openForm(page);
      const text = "Вкус & запах — 100%\nҮлкен рахмет 😀";
      await form.product(t.products.gum).check();
      await form.stars(4).check();
      await expect(form.dialog.getByTestId("review-rating-word")).toHaveText(t.form.ratingWords[3]);
      await form.name.fill("Әсел");
      await form.city.fill("Шымкент");
      await form.text.fill(text);
      await form.consent.check();

      const sent = await messageAfter(page, () => form.submit.click());
      expect(sent).toBe(
        [
          t.message.hello,
          `${t.message.name}: Әсел`,
          `${t.message.city}: Шымкент`,
          "",
          `${t.message.product}: ${t.products.gum}`,
          `${t.message.rating}: ${t.outOf.replace("{n}", "4")}`,
          `${t.message.text}: ${text}`,
          "",
          t.consent.replace("{site}", astroConfig.site ? new URL(astroConfig.site).hostname : ""),
        ].join("\n"),
      );
      await expect(form.dialog.getByRole("heading", { name: t.form.doneTitle })).toBeFocused();

      // The app may not have opened: the second button sends the same text.
      const again = await messageAfter(page, () =>
        form.dialog.getByRole("button", { name: t.form.reopen, exact: true }).click(),
      );
      expect(again).toBe(sent);
    });

    test("several products: each has its own stars and text, all in one message", async ({ page }) => {
      await stubWhatsapp(page);
      const { form } = await openForm(page);
      await expect(form.dialog.getByText(t.form.productNone)).toBeVisible();
      for (const name of [t.products.gum, t.products.xylitol, t.products.lollipop]) await form.product(name).check();
      const [xylitol, lollipop, gum] = [t.products.xylitol, t.products.lollipop, t.products.gum].map(form.card);
      await xylitol.stars(5).check();
      await xylitol.text.fill("Пеку с ним");
      await gum.stars(3).check();
      await gum.text.fill("Вкус кофе");
      await expect(xylitol.stars(5), "stars of one product don't change another").toBeChecked();
      await form.name.fill("Динара");
      await form.consent.check();

      // One product is not finished: nothing is sent, and it is clear which one.
      await form.submit.click();
      await expect(lollipop.stars(1)).toBeFocused();
      await expect(form.error("text-lollipop")).toBeVisible();
      await expect(form.error("text-gum")).toHaveCount(0);

      // Unticked by mistake: the text comes back.
      await form.product(t.products.gum).uncheck();
      await expect(gum.card).toHaveCount(0);
      await expect(form.message).not.toContainText("Вкус кофе");
      await form.product(t.products.gum).check();
      await expect(gum.text).toHaveValue("Вкус кофе");

      await form.product(t.products.lollipop).uncheck();
      const sent = await messageAfter(page, () => form.submit.click());
      const block = (name: string, n: number, text: string) =>
        `${t.message.product}: ${name}\n${t.message.rating}: ${t.outOf.replace("{n}", String(n))}\n${t.message.text}: ${text}`;
      expect(sent).toContain(
        `${block(t.products.xylitol, 5, "Пеку с ним")}\n\n${block(t.products.gum, 3, "Вкус кофе")}\n\n`,
      );
      expect(sent).not.toContain(t.products.lollipop);
    });

    test("an empty form shows every error and does not open WhatsApp", async ({ page }) => {
      await stubWhatsapp(page);
      let popups = 0;
      page.on("popup", () => popups++);
      const { form } = await openForm(page);
      await form.submit.click();
      for (const field of ["product", "name", "consent"] as const) {
        await expect(form.error(field)).toHaveText(t.form.errors[field]);
      }
      await expect(form.product(t.products.xylitol), "focus on the first mistake").toBeFocused();

      // A chosen product asks for its own stars and text.
      await form.product(t.products.gum).check();
      await expect(form.error("product")).toHaveCount(0);
      await form.submit.click();
      await expect(form.error("rating-gum")).toHaveText(t.form.errors.rating);
      await expect(form.error("text-gum")).toHaveText(t.form.errors.text);

      // A fixed field loses its error, the others keep theirs.
      await form.name.fill("Динара");
      await expect(form.error("name")).toHaveCount(0);
      await expect(form.error("text-gum")).toBeVisible();
      await form.name.fill("   ");
      await form.submit.click();
      await expect(form.error("name"), "spaces are not a name").toBeVisible();
      expect(popups).toBe(0);
    });

    test("consent is off by default, and its link explains it without losing the form", async ({ page }) => {
      const { form } = await openForm(page);
      await expect(form.consent, "never pre-ticked").not.toBeChecked();
      await expect(form.message, "no agreement in the message yet").not.toContainText(t.consent.slice(0, 20));
      await form.name.fill("Динара");
      const [policy] = await Promise.all([
        page.waitForEvent("popup"),
        form.dialog.getByRole("link", { name: t.form.consentMore }).click(),
      ]);
      await expect(policy.locator("#review-consent")).toBeInViewport();
      await expect(policy.locator("#review-consent")).toContainText(t.policy.t);
      await policy.close();
      await expect(form.name).toHaveValue("Динара");
    });

    test("the error under the first wrong field is on screen", async ({ page }) => {
      const { form } = await openForm(page);
      await form.product(t.products.gum).check();
      await form.stars(5).check();
      await form.name.fill("Динара");
      await form.submit.click();
      const error = (await form.error("text-gum").boundingBox())!;
      const footer = (await form.submit.boundingBox())!;
      expect(error.y + error.height, "not hidden behind the send button").toBeLessThan(footer.y);
    });

    test("a blocked tab is explained, with the text and a button to try again", async ({ page }) => {
      await page.addInitScript(() => {
        window.open = () => null;
      });
      const { form } = await openForm(page, "/product/lollipop");
      await form.stars(5).check();
      await form.name.fill("Динара");
      await form.text.fill("Вкусно");
      await form.consent.check();
      await form.submit.click();
      await expect(form.dialog.getByRole("heading", { name: t.form.blockedTitle })).toBeVisible();
      await expect(form.message).toContainText("Вкусно");
      await expect(form.dialog.getByText(/\+7 \(708\)/)).toBeVisible();

      // Back to the form, nothing lost.
      await form.dialog.getByRole("button", { name: t.form.edit }).click();
      await expect(form.text).toHaveValue("Вкусно");
    });

    test("closes with Escape, the button and the backdrop; keeps the draft and returns the focus", async ({
      page,
    }, testInfo) => {
      const { form, opener } = await openForm(page, "/product/gum");
      await expect(form.product(t.products.gum), "product of the page is chosen").toBeChecked();
      await form.name.fill("Ержан");

      await page.keyboard.press("Escape");
      await expect(form.dialog).toBeHidden();
      await expect(opener).toBeFocused();

      await opener.click();
      await expect(form.name, "draft is kept").toHaveValue("Ержан");
      await form.dialog.getByRole("button", { name: getDict(lang).ui.close }).click();
      await expect(form.dialog).toBeHidden();

      await opener.click();
      await page.mouse.click(testInfo.project.name.includes("mobile") ? 180 : 10, 5);
      await expect(form.dialog).toBeHidden();
      // The page scrolls again: `close` fires just after the dialog is hidden, so wait for it.
      await expect.poll(() => page.evaluate(() => document.documentElement.style.overflow)).toBe("");
    });

    test("the header stays on top while the form is open, after closing it and on the way home", async ({ page }) => {
      const { form } = await openForm(page, "/product/lollipop");
      const headerTop = () => page.evaluate(() => document.querySelector("header")!.getBoundingClientRect().top);
      expect(await page.evaluate(() => window.scrollY), "page is scrolled").toBeGreaterThan(300);
      expect(await headerTop(), "form open").toBe(0);
      await form.dialog.getByRole("button", { name: getDict(lang).ui.close }).click();
      await expect(form.dialog).toBeHidden();
      await expect.poll(headerTop, "form closed").toBe(0);
      await page.evaluate(() => window.scrollBy(0, -200));
      await expect.poll(headerTop, "scrolled up").toBe(0);

      const allReviews = page.getByRole("link", { name: t.allOnHome });
      if ((await allReviews.count()) === 0) return; // no reviews of this product now
      await allReviews.click();
      await expect(page).toHaveURL(/#reviews$/);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
      await expect.poll(headerTop, "home page").toBe(0);
    });

    test("long text stops at the limit; stars work from the keyboard", async ({ page }) => {
      const { form } = await openForm(page, "/product/gum");
      await form.text.fill("а".repeat(500));
      await form.text.press("End");
      await form.text.pressSequentially("бб");
      await expect(form.dialog.getByTestId("review-text-count")).toHaveText("500 / 500");
      await form.stars(2).check();
      await page.keyboard.press("ArrowRight");
      await expect(form.stars(3)).toBeChecked();
    });

    test("the open form is accessible and fits the screen", async ({ page }) => {
      const { form } = await openForm(page);
      for (const name of Object.values(t.products)) await form.product(name).check();
      await form.submit.click(); // with errors shown
      const { violations } = await new AxeBuilder({ page }).include("dialog").analyze();
      expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
      await expect(form.submit, "send button on screen").toBeInViewport({ ratio: 1 });
      const overflow = await form.dialog.evaluate((d) => d.scrollWidth - d.clientWidth);
      expect(overflow, "horizontal overflow, px").toBeLessThanOrEqual(0);
    });
  });
}

test("the review never reaches Google Analytics", async ({ page, context }) => {
  // Consent given; dataLayer holds everything gtag would send.
  await recordGoogle(context);
  await stubWhatsapp(page);
  await page.goto(localePath("ru"));
  const banner = page.locator("#consent-banner");
  test.skip((await banner.count()) === 0, "this build has no analytics");
  await page.getByRole("button", { name: getDict("ru").footer.cookieSettings }).click();
  await banner.getByRole("button", { name: getDict("ru").consent.accept }).click();
  await settle(page);

  const t = getDict("ru").reviews;
  await page.getByTestId("reviews").getByRole("button", { name: t.leave }).click();
  const form = reviewForm(page, "ru");
  await form.product(t.products.gum).check();
  await form.stars(5).check();
  await form.name.fill("СекретноеИмя");
  await form.text.fill("СекретныйТекст");
  await form.consent.check();
  await messageAfter(page, () => form.submit.click());
  // GA's enhanced measurement reads outbound <a href>: the message must not be in one.
  expect(await page.locator('a[href*="text="]').count()).toBe(0);
  const sent = await page.evaluate(() =>
    JSON.stringify(
      (window as unknown as { dataLayer: ArrayLike<unknown>[] }).dataLayer.map((entry) => Array.from(entry)),
    ),
  );
  expect(decodeURIComponent(sent)).not.toMatch(/Секретн/);
});
