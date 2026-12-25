import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { z } from 'astro/zod';
import { projectStats } from './lib/project-stats';

// strictObject everywhere: an unexpected key (e.g. `phone`) fails the build.

/** A two-line heading: the second line is set in a softer colour. */
const heading = z.tuple([z.string(), z.string()]);
const link = z.strictObject({ label: z.string(), url: z.url() });

const profile = defineCollection({
  loader: file('src/content/profile.yaml'),
  schema: z.strictObject({
    name: z.string(),
    /** Text after the amber ~ in the header logo, e.g. `/home` for `~/home`. */
    logoText: z.string().min(1),
    title: z.string(),
    tagline: z.string(),
    openToRemote: z.boolean(),
    openToRelocate: z.boolean(),
    timezone: z.string(),
    email: z.email(),
    socials: z.array(
      z.strictObject({
        name: z.string(),
        url: z.url(),
        /** Shown beside the name in the About section, e.g. "@amit9838". */
        handle: z.string(),
      }),
    ),
  }),
});

const brand = defineCollection({
  loader: file('src/content/brand.yaml'),
  schema: z.strictObject({
    name: z.string(),
    headline: heading,
    intro: z.string(),
    /** First-person note in the About section. */
    aboutHeading: heading,
    about: z.string(),
    footerHeading: heading,
    portfolio: z.url(),
    /** The studio's GitHub organisation. */
    github: z.url(),
    /** Apps being built, shown without links. */
    upcoming: z.array(z.strictObject({ name: z.string(), desc: z.string(), status: z.string() })),
  }),
});

const projects = defineCollection({
  loader: projectStats(file('src/content/projects.yaml')),
  schema: ({ image }) =>
    z.strictObject({
      name: z.string(),
      icon: image().optional(),
      tier: z.enum(['flagship', 'showcase', 'compact']),
      order: z.number(),
      /** Two-line tagline under the app's name; required for apps shown on the page. */
      headline: heading.optional(),
      desc: z.string(),
      /** Where it runs, e.g. "Web" or "Android". Shown under the app's orb in the hero. */
      platform: z.string().optional(),
      /** Release status shown after the name, e.g. "coming soon". */
      status: z.string().optional(),
      /** Grain artwork behind the app's screenshot and in its hero orb. */
      texture: image().optional(),
      screenshot: z.strictObject({ image: image(), alt: z.string() }).optional(),
      /** Feature list under a full app section. */
      features: z
        .strictObject({
          title: z.string(),
          items: z.array(
            z.strictObject({
              /** Iconify name of a line icon, e.g. `lucide:wind`. */
              icon: z.string(),
              name: z.string(),
              note: z.string(),
            }),
          ),
        })
        .optional(),
      /** Request timing chart. The numbers must match the app's screenshot. */
      timing: z
        .strictObject({
          title: z.string(),
          note: z.string(),
          steps: z.array(z.strictObject({ label: z.string(), ms: z.number().positive() })),
        })
        .optional(),
      stack: z.array(z.string()).default([]),
      links: z.array(link).min(1),
      repo: z
        .string()
        .regex(/^[\w.-]+\/[\w.-]+$/)
        .optional(), // owner/name
      stars: z.number().int().nonnegative().optional(), // fallback; replaced at build time
      forks: z.number().int().nonnegative().optional(),
      /** Flathub app ID: `downloads` is refreshed from Flathub at build time. */
      flathub: z.string().optional(),
      downloads: z.number().int().nonnegative().optional(), // fallback
      /** Number of distinct Linux distros packaging it (Repology: one per distro, not per release). */
      distros: z.number().int().positive().optional(),
      /** What others say about the app. Anything in quotation marks is verbatim from its source. */
      press: z
        .strictObject({
          heading: z.string(),
          /** The line under the heading, ending with `highlight` in gold. */
          intro: z.string(),
          highlight: z.string(),
          screenshot: z.strictObject({
            /** Large text across the screenshot's top edge, in Google's colours on hover. Decorative: `alt` must cover it. */
            label: z.string(),
            image: image(),
            alt: z.string(),
            caption: z.string(),
          }),
          /** Coverage of the app. The first is shown larger. */
          mentions: z.array(
            z.strictObject({
              text: z.string(),
              icon: z.enum(['ubuntu', 'newspaper', 'youtube']),
              /** Leads into the linked source, e.g. "Review by". */
              by: z.string(),
              source: z.string(),
              url: z.url(),
            }),
          ),
        })
        .optional(),
    }),
});

export const collections = { profile, brand, projects };
