// Reviews logic without DOM and Astro (tested by Vitest). Data: src/content/reviews, loaded by data/reviews.ts.
import type { Lang } from "@i18n/types";

export const PRODUCT_IDS = ["xylitol", "lollipop", "gum"] as const;
export type ProductId = (typeof PRODUCT_IDS)[number];

export const MAX_RATING = 5;
/** Home page shows the newest reviews up to this number. */
export const MAX_REVIEWS = 10;
export const MAX_PRODUCT_REVIEWS = 3;
/** Longer reviews are folded to 5 lines with a "Read more" button. */
export const FOLD_AFTER = 200;
export const LIMITS = { name: 40, city: 40, text: 500 };

export interface Review {
  id: string;
  name: string;
  city?: string;
  source: "whatsapp" | "instagram" | "kaspi";
  /** Kaspi only. */
  url?: string;
  date: Date;
  product: ProductId;
  rating: number;
  /** Language the review was written in; it is never translated. */
  lang: Lang;
  text: string;
  sample: boolean;
}

/** Samples and real reviews never mix: a page shows one kind only. */
export const pickReviews = <T extends { sample: boolean }>(all: T[], samples: boolean) =>
  all.filter((r) => r.sample === samples);

/** Page language first, then newest; id breaks ties so every build gives the same order. */
export const sortReviews = <T extends Pick<Review, "id" | "lang" | "date">>(reviews: T[], lang: Lang) =>
  [...reviews].sort(
    (a, b) =>
      Number(b.lang === lang) - Number(a.lang === lang) ||
      b.date.getTime() - a.date.getTime() ||
      a.id.localeCompare(b.id),
  );

/** The newest `max` reviews, whatever their language. */
export const newestReviews = <T extends Pick<Review, "id" | "date">>(reviews: T[], max = MAX_REVIEWS) =>
  [...reviews].sort((a, b) => b.date.getTime() - a.date.getTime() || a.id.localeCompare(b.id)).slice(0, max);

export interface RatingSummary {
  average: number;
  count: number;
}

/** Average to one decimal, or null without reviews (nothing is shown then). */
export const summarize = (reviews: Pick<Review, "rating">[]): RatingSummary | null =>
  reviews.length === 0
    ? null
    : {
        average: Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10,
        count: reviews.length,
      };

/** 4.5 → "4,5", 5 → "5,0" (both languages use the comma). */
export const formatAverage = (average: number) => average.toFixed(1).replace(".", ",");

/** "дек. 2026" / "жел. 2026", without the Russian "г.". */
export const formatMonth = (date: Date, lang: Lang) => {
  const parts = new Intl.DateTimeFormat(lang === "kz" ? "kk" : "ru", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("month")} ${get("year")}`;
};

// --- Form ----------------------------------------------------------------------------------------

export interface ReviewDraft {
  /** One message can review several products, each with its own stars and text. */
  products: ProductId[];
  /** Kept when a product is unticked: ticking it again brings the text back. */
  opinions: Record<ProductId, { rating: number; text: string }>;
  name: string;
  city: string;
  consent: boolean;
}

export const emptyDraft: ReviewDraft = {
  products: [],
  opinions: { xylitol: { rating: 0, text: "" }, lollipop: { rating: 0, text: "" }, gum: { rating: 0, text: "" } },
  name: "",
  city: "",
  consent: false,
};

/** Always in the order of the form, whatever was ticked first. */
export const toggleProduct = (selected: ProductId[], id: ProductId) =>
  PRODUCT_IDS.filter((p) => (p === id ? !selected.includes(p) : selected.includes(p)));

/** Also the `name` of the input. */
export type RequiredField = "product" | `rating-${ProductId}` | `text-${ProductId}` | "name" | "consent";

/** In the order of the form: the first missing field gets the focus. */
export const missingFields = ({ products, opinions, name, consent }: ReviewDraft): RequiredField[] => {
  const missing: RequiredField[] = products.length === 0 ? ["product"] : [];
  for (const id of products) {
    if (!opinions[id].rating) missing.push(`rating-${id}`);
    if (!opinions[id].text.trim()) missing.push(`text-${id}`);
  }
  if (!name.trim()) missing.push("name");
  if (!consent) missing.push("consent");
  return missing;
};

export interface MessageLabels {
  hello: string;
  product: string;
  rating: string;
  name: string;
  city: string;
  text: string;
}

/** Message for WhatsApp, a block per product. Empty fields read "…" in the preview; an empty city is left out. */
export const buildMessage = (
  draft: ReviewDraft,
  labels: MessageLabels,
  productNames: Record<ProductId, string>,
  /** "{n} из 5" */
  outOf: string,
  /** Full wording of the agreement, as next to the checkbox. */
  consent: string,
) => {
  const line = (label: string, value: string) => `${label}: ${value.trim() || "…"}`;
  const opinion = (name: string, { rating, text }: { rating: number; text: string }) => [
    line(labels.product, name),
    line(labels.rating, rating ? outOf.replace("{n}", String(rating)) : ""),
    line(labels.text, text),
  ];
  const blocks = [
    [labels.hello, line(labels.name, draft.name), draft.city.trim() && line(labels.city, draft.city)],
    ...(draft.products.length > 0
      ? draft.products.map((id) => opinion(productNames[id], draft.opinions[id]))
      : [opinion("", { rating: 0, text: "" })]),
    [draft.consent && consent],
  ];
  return blocks
    .map((lines) => lines.filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n");
};

/** wa.me link with a ready message. Half of an emoji (cut by maxlength) would make encodeURIComponent throw. */
export const whatsappUrl = (whatsappHref: string, message: string) =>
  `${whatsappHref}?text=${encodeURIComponent(message.replace(/\p{Surrogate}/gu, ""))}`;
