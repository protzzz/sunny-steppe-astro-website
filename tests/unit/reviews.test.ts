import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contacts } from "@data/contacts";
import { products } from "@data/products";
import { getDict, langs } from "@i18n/index";
import { reviewSchema } from "@lib/review-schema";
import {
  LIMITS,
  MAX_RATING,
  PRODUCT_IDS,
  buildMessage,
  emptyDraft,
  formatAverage,
  formatMonth,
  missingFields,
  newestReviews,
  pickReviews,
  sortReviews,
  summarize,
  toggleProduct,
  whatsappUrl,
  type ReviewDraft,
} from "@lib/reviews";

const review = {
  name: "Имя",
  city: "Алматы",
  source: "whatsapp",
  date: "2026-12-01",
  product: "gum",
  rating: 5,
  lang: "ru",
  text: "Текст",
  consent: true,
};

const draft: ReviewDraft = {
  ...emptyDraft,
  products: ["gum"],
  opinions: { ...emptyDraft.opinions, gum: { rating: 4, text: "Вкус & запах: 100%\nок?" } },
  name: " Динара ",
  consent: true,
};

describe("review file schema", () => {
  it("accepts a complete review; the city is optional", () => {
    expect(reviewSchema.safeParse(review).success).toBe(true);
    expect(reviewSchema.safeParse({ ...review, city: undefined }).success).toBe(true);
  });

  it.each([
    ["0 stars", { rating: 0 }],
    ["6 stars", { rating: 6 }],
    ["half a star", { rating: 4.5 }],
    ["unknown product", { product: "candy" }],
    ["unknown source", { source: "email" }],
    ["unknown language", { lang: "kk" }],
    ["blank name", { name: "  " }],
    ["blank text", { text: " " }],
    ["too long text", { text: "а".repeat(LIMITS.text + 1) }],
    ["date in the future", { date: "2999-01-01" }],
    ["photo", { photo: "me.jpg" }],
    ["brand reply", { reply: "Спасибо!" }],
    ["no consent to publication", { consent: false }],
    ["Kaspi without a link", { source: "kaspi" }],
    ["Kaspi with a link to another site", { source: "kaspi", url: "https://example.com/" }],
    ["a link on a WhatsApp review", { url: "https://kaspi.kz/shop/p/1/" }],
  ])("rejects: %s", (_, change) => {
    expect(reviewSchema.safeParse({ ...review, ...change }).success).toBe(false);
  });

  it("knows every product of the site", () => {
    expect([...PRODUCT_IDS].sort()).toEqual(products.map((p) => p.id).sort());
  });

  it("accepts a public Kaspi review with a link instead of consent", () => {
    const kaspi = { ...review, consent: undefined, source: "kaspi", url: "https://kaspi.kz/shop/p/1/" };
    expect(reviewSchema.safeParse(kaspi).success).toBe(true);
  });

  it("real/ has no samples, samples/ has nothing else, names are unique", () => {
    const names = (["real", "samples"] as const).flatMap((folder) => {
      const dir = new URL(`../../src/content/reviews/${folder}/`, import.meta.url);
      const files = readdirSync(dir).filter((f) => f.endsWith(".yaml"));
      for (const file of files) {
        const sample = /^sample: true$/m.test(readFileSync(new URL(file, dir), "utf-8"));
        expect(sample, `${folder}/${file}`).toBe(folder === "samples");
      }
      return files;
    });
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("choosing reviews", () => {
  const r = (id: string, lang: "ru" | "kz", day: number) => ({ id, lang, date: new Date(Date.UTC(2026, 0, day)) });

  it("never mixes samples with real reviews", () => {
    const all = [{ sample: true }, { sample: false }];
    expect(pickReviews(all, false)).toEqual([{ sample: false }]);
    expect(pickReviews(all, true)).toEqual([{ sample: true }]);
  });

  it("puts the page language first, then the newest", () => {
    const list = [r("a", "ru", 1), r("b", "kz", 2), r("c", "ru", 3)];
    expect(sortReviews(list, "ru").map((x) => x.id)).toEqual(["c", "a", "b"]);
    expect(sortReviews(list, "kz").map((x) => x.id)).toEqual(["b", "c", "a"]);
  });

  it("keeps the 10 newest", () => {
    const list = Array.from({ length: 12 }, (_, i) => r(`r${i}`, "ru", i + 1));
    const ids = newestReviews(list).map((x) => x.id);
    expect(ids).toHaveLength(10);
    expect(ids[0]).toBe("r11");
    expect(ids).not.toContain("r1");
  });
});

describe("rating", () => {
  it("averages to one decimal; null without reviews", () => {
    expect(summarize([])).toBeNull();
    expect(summarize([{ rating: 5 }, { rating: 4 }, { rating: 4 }])).toEqual({ average: 4.3, count: 3 });
    expect(formatAverage(5)).toBe("5,0");
    expect(formatAverage(4.3)).toBe("4,3");
  });

  it("formats the month without the Russian «г.»", () => {
    expect(formatMonth(new Date("2026-12-01"), "ru")).toBe("дек. 2026");
    expect(formatMonth(new Date("2026-12-01"), "kz")).toBe("жел. 2026");
  });

  it.each(langs)("%s: a word for every number of stars", (lang) => {
    expect(getDict(lang).reviews.form.ratingWords).toHaveLength(MAX_RATING);
  });
});

describe("form", () => {
  it("lists missing fields in the order of the form; spaces don't count", () => {
    expect(missingFields(emptyDraft)).toEqual(["product", "name", "consent"]);
    expect(missingFields({ ...draft, name: "  " })).toEqual(["name"]);
    expect(missingFields(draft)).toEqual([]);
  });

  it("asks for stars and a text for every chosen product, and only for them", () => {
    expect(missingFields({ ...draft, products: ["xylitol", "gum"] })).toEqual(["rating-xylitol", "text-xylitol"]);
  });

  it("keeps the chosen products in the order of the form", () => {
    expect(toggleProduct(["gum"], "xylitol")).toEqual(["xylitol", "gum"]);
    expect(toggleProduct(["xylitol", "gum"], "xylitol")).toEqual(["gum"]);
  });

  it("builds the message, a block per product; an empty city is left out", () => {
    const t = getDict("ru").reviews;
    const build = (d: ReviewDraft) => buildMessage(d, t.message, t.products, t.outOf, "Разрешаю опубликовать");
    const gum = "Продукт: Energy Gum\nОценка: 4 из 5\nОтзыв: Вкус & запах: 100%\nок?";
    const hello = "Здравствуйте! Хочу оставить отзыв на сайте.\nИмя: Динара";
    expect(build(draft)).toBe([hello, gum, "Разрешаю опубликовать"].join("\n\n"));

    const two: ReviewDraft = {
      ...draft,
      products: ["xylitol", "gum"],
      opinions: { ...draft.opinions, xylitol: { rating: 5, text: "Пеку" }, lollipop: { rating: 1, text: "Не выбран" } },
      city: "Астана",
      consent: false,
    };
    expect(build(two)).toBe(
      [`${hello}\nГород: Астана`, "Продукт: 100% Ксилит\nОценка: 5 из 5\nОтзыв: Пеку", gum].join("\n\n"),
    );
  });

  it("puts the whole message into the wa.me link: &, %, line breaks, emoji, Kazakh letters", () => {
    const message = "A & B 100%\nӘсел 😀 #1 ?";
    const url = new URL(whatsappUrl(contacts.whatsappHref, message));
    expect(url.origin + url.pathname).toBe(contacts.whatsappHref);
    expect(url.searchParams.get("text")).toBe(message);
  });

  it("survives an emoji cut in half by the length limit", () => {
    const url = new URL(whatsappUrl(contacts.whatsappHref, "ок " + "😀".slice(0, 1)));
    expect(url.searchParams.get("text")).toBe("ок ");
  });
});
