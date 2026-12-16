// Schema of src/content/reviews/{real,samples}/*.yaml. Apart from lib/reviews.ts to keep zod out of the browser bundle.
import { z } from "astro/zod";
import { LIMITS, MAX_RATING, PRODUCT_IDS } from "./reviews";

const DAY_MS = 24 * 60 * 60 * 1000;

export const reviewSchema = z
  // Strict: a typo in a key, or a field we don't show (photo, reply), fails the build.
  .strictObject({
    name: z.string().trim().min(1).max(LIMITS.name),
    city: z.string().trim().min(1).max(LIMITS.city).optional(),
    source: z.enum(["whatsapp", "instagram", "kaspi"]),
    /** Kaspi only: the public page with the review, linked from the card. */
    url: z.url({ protocol: /^https$/, hostname: /^kaspi\.kz$/ }).optional(),
    date: z.coerce.date().refine((d) => d.getTime() < Date.now() + DAY_MS, "date is in the future"),
    product: z.enum(PRODUCT_IDS),
    rating: z.number().int().min(1).max(MAX_RATING),
    lang: z.enum(["ru", "kz"]),
    text: z.string().trim().min(1).max(LIMITS.text),
    /** The author agreed to publication on this site. Not for Kaspi: there it is public, we quote it with a link. */
    consent: z.boolean().default(false),
    /** Placeholder for the layout: shown in dev and tests, never in dist/. */
    sample: z.boolean().default(false),
  })
  .refine((r) => (r.source === "kaspi") === Boolean(r.url), {
    path: ["url"],
    message: "a review from Kaspi needs a link to its page, the others have none",
  })
  .refine((r) => r.sample || r.source === "kaspi" || r.consent, {
    path: ["consent"],
    message: "a real review needs the author's agreement to publication: consent: true",
  });
