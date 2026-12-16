import { expect, type Page } from "@playwright/test";
import { contacts } from "../../src/data/contacts";
import { getDict, type Lang } from "./helpers";

/** "Leave a review" dialog, shared by reviews.spec.ts and reviews-samples.spec.ts. */
export const reviewForm = (page: Page, lang: Lang) => {
  const t = getDict(lang).reviews;
  const dialog = page.getByRole("dialog");
  return {
    dialog,
    product: (name: string) => dialog.getByRole("checkbox", { name, exact: true }),
    /** Stars and text of one chosen product. */
    card: (name: string) => {
      const card = dialog.getByRole("group", { name, exact: true });
      return {
        card,
        stars: (n: number) => card.getByRole("radio", { name: t.outOf.replace("{n}", String(n)), exact: true }),
        text: card.getByRole("textbox", { name: t.form.text, exact: true }),
      };
    },
    /** With a single product chosen. */
    stars: (n: number) => dialog.getByRole("radio", { name: t.outOf.replace("{n}", String(n)), exact: true }),
    name: dialog.getByRole("textbox", { name: t.form.name, exact: true }),
    city: dialog.getByRole("textbox", { name: t.form.city }),
    text: dialog.getByRole("textbox", { name: t.form.text, exact: true }),
    consent: dialog.locator("[name=consent]"),
    submit: dialog.getByRole("button", { name: t.form.submit }),
    message: dialog.getByTestId("review-message"),
    error: (field: string) => dialog.getByTestId(`review-error-${field}`),
  };
};

/** Replaces WhatsApp with an empty page: nothing leaves the test. */
export const stubWhatsapp = (page: Page) =>
  page
    .context()
    .route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<title>WhatsApp</title>" }),
    );

/** Clicks and returns the text WhatsApp would show. */
export const messageAfter = async (page: Page, click: () => Promise<void>) => {
  const [popup] = await Promise.all([page.waitForEvent("popup"), click()]);
  await popup.waitForURL(/wa\.me/);
  const url = new URL(popup.url());
  expect(url.origin + url.pathname, "the brand's number").toBe(contacts.whatsappHref);
  await popup.close();
  return url.searchParams.get("text");
};
