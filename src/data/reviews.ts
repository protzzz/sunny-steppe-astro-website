import { getCollection } from "astro:content";
import { getImage } from "astro:assets";
import { PUBLIC_REVIEW_SAMPLES } from "astro:env/client";
import { getProducts, products, type Product } from "@data/products";
import { getDict, localePath, reviewsLang } from "@i18n/index";
import type { Lang } from "@i18n/types";
import {
  MAX_PRODUCT_REVIEWS,
  formatMonth,
  newestReviews,
  pickReviews,
  sortReviews,
  summarize,
  type Review,
} from "@lib/reviews";

/** Review as a card: plain strings for the React island. */
export interface ReviewCardData extends Pick<
  Review,
  "id" | "name" | "city" | "product" | "rating" | "lang" | "text" | "sample" | "url"
> {
  /** "WhatsApp · дек. 2026" */
  meta: string;
}

/** Product as the reviews need it: names and a small pack shot. */
export interface ReviewProduct {
  id: Product["id"];
  /** "Lollipop с DHA, 7 шт" */
  name: string;
  /** "Lollipop с DHA" */
  shortName: string;
  /** Product page. */
  href: string;
  img: string;
}

const SOURCE_NAMES = { whatsapp: "WhatsApp", instagram: "Instagram", kaspi: "Kaspi.kz" };

/** Real reviews. Samples: with PUBLIC_REVIEW_SAMPLES (tests), or in dev while there are no real ones. */
const loadReviews = async (): Promise<Review[]> => {
  const all = (await getCollection("reviews")).map(({ id, data }) => ({ id, ...data }));
  const real = pickReviews(all, false);
  return PUBLIC_REVIEW_SAMPLES || (import.meta.env.DEV && real.length === 0) ? pickReviews(all, true) : real;
};

const toCard = ({ id, name, city, product, rating, lang, text, sample, url, ...r }: Review, pageLang: Lang) => ({
  id,
  name,
  city,
  product,
  rating,
  lang,
  text,
  sample,
  url,
  meta: `${SOURCE_NAMES[r.source]} · ${formatMonth(r.date, reviewsLang(pageLang))}`,
});

/** Home page: the newest 10. Product page: up to 3 about this product. */
export const getReviewCards = async (lang: Lang, product?: Product["id"]): Promise<ReviewCardData[]> => {
  const all = await loadReviews();
  const picked = product
    ? sortReviews(
        all.filter((r) => r.product === product),
        lang,
      ).slice(0, MAX_PRODUCT_REVIEWS)
    : sortReviews(newestReviews(all), lang);
  return picked.map((r) => toCard(r, lang));
};

/** Average over all reviews of a product, not only the ones shown. */
export const getRating = async (product: Product["id"]) =>
  summarize((await loadReviews()).filter((r) => r.product === product));

export const getReviewProducts = (lang: Lang): Promise<ReviewProduct[]> => {
  const { products: labels } = getDict(lang).reviews;
  return Promise.all(
    getProducts(lang).map(async ({ id, name }) => ({
      id,
      name,
      shortName: labels[id],
      href: localePath(lang, `/product/${id}`),
      // 2x of 34 px; the image is the same in both languages.
      img: (await getImage({ src: products.find((p) => p.id === id)!.img, width: 68, format: "webp" })).src,
    })),
  );
};
