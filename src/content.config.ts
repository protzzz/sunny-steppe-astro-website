import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { reviewSchema } from "@lib/review-schema";

// One file per review: real/ for the site, samples/ for the demo and tests. How to add one: AGENTS.md, "New review".
const reviews = defineCollection({
  loader: glob({
    pattern: "{real,samples}/*.yaml",
    base: "./src/content/reviews",
    generateId: ({ entry }) => entry.replace(/^.*\/|\.yaml$/g, ""),
  }),
  schema: reviewSchema,
});

export const collections = { reviews };
