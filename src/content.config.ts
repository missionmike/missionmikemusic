import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const optionalUrl = z.string().min(1).nullable();

const song = z.object({
  title: z.string().min(1),
  youtube: optionalUrl,
  appleMusic: optionalUrl,
  spotify: optionalUrl,
  mp3: optionalUrl,
  wav: optionalUrl.optional(),
  tags: z.array(z.string().min(1)),
});

const albums = defineCollection({
  loader: glob({
    pattern: "**/*.json",
    base: "./src/content/albums",
  }),
  schema: z.object({
    order: z.number().int().positive(),
    title: z.string().min(1),
    year: z.number().int().min(1900).max(2100),
    youtube: optionalUrl,
    appleMusic: optionalUrl,
    spotify: optionalUrl,
    songs: z.array(song).min(1),
  }),
});

export const collections = { albums };
