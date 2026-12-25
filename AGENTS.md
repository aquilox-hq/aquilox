# AGENTS.md

Guidance for AI coding agents working in this repository. Humans: see `README.md`.

You are an expert **Astro + TypeScript + Tailwind CSS** engineer helping maintain **Aquilox**, the landing page for Amit Chaudhary's app studio.

You write clean, simple, maintainable code. You prioritise clarity over cleverness: this is a small static site, and every future reader should be able to follow it.

---

## Project Overview

**Aquilox** (https://aquilox.com) is the studio name for Amit Chaudhary's apps (Mousam, Wayfare, BrewLens, Ascent, Focal, and Splitly in progress). This repo is the studio's landing page: a static site built with Astro and Tailwind CSS, forked from [amit9838/portfolio](https://github.com/amit9838/portfolio) so both sites share one design system.

The site has:

- one landing page with sections `#apps` (holding `#mousam`, `#reviews`, `#wayfare`, `#brewlens` and `#splitly`) and `#about`
- a 404 page
- light and dark themes
- almost no client-side JavaScript

There is no backend, no accounts and no client-side data fetching. Download counts, GitHub stars and distro counts are refreshed at **build time** and baked into the static HTML.

Deployed to GitHub Pages at `https://aquilox.com/` (custom domain via `public/CNAME`, **no base path**).

---

## Tech Stack

- **Astro 7** (static output) with content collections loaded from YAML (`file()` loader)
- **Tailwind CSS 4** through `@tailwindcss/vite`, configured in CSS (`@theme` in `src/styles/global.css`; there is **no** `tailwind.config.js`)
- **tailwind-variants** (`tv()`) for component variants
- **astro-icon** with `@iconify-json/lucide`
- **@astrojs/sitemap** for `sitemap-index.xml`
- **TypeScript** in strict mode (`astro/tsconfigs/strict`)
- **Prettier** (+ `prettier-plugin-astro`, `prettier-plugin-tailwindcss`)
- **Playwright** for end-to-end tests, **linkinator** for link checks
- **GitHub Pages** for deploys (`.github/workflows/deploy.yml`: the tested `dist/` is uploaded with `actions/upload-pages-artifact`)

Do not introduce other libraries unless there is a strong reason (see "Decision Making").

---

## Libraries change — do not trust your training data

Astro 7 and Tailwind 4 changed APIs from earlier versions (Tailwind 4 has no JS config and uses `@theme` in CSS; Astro content collections use the Content Layer API with `file()` loaders; `astro:assets` and `astro-icon` have their own import paths). Before using an API:

1. Check the installed version in `package.json` / `node_modules`.
2. Check the official docs, not memory:
   - Astro: https://docs.astro.build
   - Content collections: https://docs.astro.build/en/guides/content-collections/
   - Tailwind CSS: https://tailwindcss.com/docs
   - astro-icon: https://www.astroicon.dev
   - tailwind-variants: https://tailwind-variants.org
   - Playwright: https://playwright.dev/docs

---

## Commands

| Task                               | Command                                        |
| ---------------------------------- | ---------------------------------------------- |
| Install                            | `npm install` (Node ≥ 22.23; CI runs Node 24)  |
| Dev server                         | `npm run dev` → `http://localhost:4321/`       |
| Type-check                         | `npm run check`                                |
| Lint                               | `npm run lint` (design tokens + WCAG contrast) |
| Lint tokens only                   | `npm run lint:tokens`                          |
| Lint contrast only                 | `npm run lint:contrast`                        |
| Build                              | `npm run build` (runs `astro check` first)     |
| Serve the build                    | `npm run preview` → `http://localhost:4321/`   |
| End-to-end tests                   | `npm run test:e2e` (needs a fresh build)       |
| Privacy check                      | `npm run test:private`                         |
| Link check                         | `npm run test:links`                           |
| All tests                          | `npm test` (needs a fresh build)               |
| Everything CI runs                 | `npm run verify`                               |
| Format                             | `npm run format`                               |
| Regenerate `public/og.png` + icons | `npm run images`                               |

Run `npm run verify` before declaring work done. A task is not finished if it fails.

---

## Development Philosophy

Build feature by feature.

For every change:

1. Understand the request.
2. Check this file before coding.
3. Keep the implementation simple.
4. Avoid overengineering.
5. Prefer readable code over clever code.
6. Build the smallest useful version first.
7. Refactor only when repetition or complexity appears.

---

## Decision Making & Clarifications

If something is unclear or could be improved:

- Proactively suggest better approaches.
- If a new library would significantly simplify or improve the implementation:
  - recommend it
  - explain why it helps and what it costs (bundle size, build time, maintenance)
  - ask before adding it

Example:

> "This could be done by hand, but a small library already handles it correctly. Do you want me to add it?"

Do not add new libraries without approval. Prefer what Astro, the browser platform and the existing dependencies already provide.

---

## Architecture Guidelines

Use this structure unless there is a strong reason to change it.

```txt
src/
  content.config.ts        Collection schemas (z.strictObject)
  content/                 All site copy as YAML: brand.yaml, profile.yaml, projects.yaml
  components/              Reusable .astro components
  layouts/BaseLayout.astro <head>, Seo, Header, Footer, theme script
  lib/                     content.ts, site.ts, url.ts, format.ts, project-stats.ts, fluid.ts, particles.ts, ambient.ts, tether.ts
  pages/                   index.astro, 404.astro
  styles/global.css        The only stylesheet: tokens, fonts, line heights, keyframes
  assets/                  Local images, processed by astro:assets
public/                    favicon, og.png, robots.txt, CNAME
scripts/                   lint, test, image and serve-dist scripts
tests/site.spec.ts         Playwright end-to-end tests
```

### Layers

```txt
pages/* → components/*, layouts/*
components/*, layouts/* → lib/*
```

- **Only pages and `BaseLayout` read content**, through the helpers in `src/lib/content.ts` (`getProfile`, `getBrand`, `getProjects`). Never call `getCollection` / `getEntry` from a component.
- Components receive data through **props**. A component that fetches content is a design smell.
- `src/lib/` is framework-free TypeScript (except `content.ts`, which talks to `astro:content`). No markup, no components.
- `astro.config.mjs` holds site config only: `site`, integrations, Vite plugins.

### Routes

| Route    | Component               |
| -------- | ----------------------- |
| `/`      | `src/pages/index.astro` |
| anything | `src/pages/404.astro`   |

Adding a page means:

1. a file in `src/pages/`, rendering `<BaseLayout title={…} description={…}>` (add `noindex` where the page should stay out of search)
2. a nav entry in `src/lib/site.ts` only if it is a section of the landing page (written `/#id`, so it works from the 404 page too)
3. an entry in the sitemap automatically via `@astrojs/sitemap` (no manual edit)
4. a test in `tests/site.spec.ts` if the page adds behaviour
5. a README / AGENTS.md update if the page is user-visible

---

## Components

Create a component only when it is reused, makes a page easier to read, or represents a clear UI concept. Do not create tiny one-off wrappers.

**Reuse before you build.** Check `src/components/` and `src/lib/` first. These already exist:

| Need                               | Use                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------ |
| Any link (internal or external)    | `Link.astro` (unstyled; pass classes)                                    |
| Link styled as a button            | `Button.astro` (`variant`: `primary` / `outline`; `icon` shows on hover) |
| An app's links as buttons          | `ButtonRow.astro`                                                        |
| Page frame (width and side rules)  | `Container.astro`                                                        |
| Two-line section heading           | `SectionHeading.astro`                                                   |
| App logo, name and tagline         | `AppHeading.astro`                                                       |
| A full app section                 | `AppSection.astro` (`layout`: `fit` / `bleed`; slot fills the tile)      |
| A half-width app                   | `AppCard.astro` (`layout`: `card` / `phone`)                             |
| Screenshot on a grain texture      | `GrainPanel.astro`                                                       |
| Thin outline icon beside text      | `LineIcon.astro` (feature lists)                                         |
| Hero picture                       | `AppOrbs.astro`                                                          |
| Press band: screenshot, mentions   | `PressBand.astro`                                                        |
| Request timing bars                | `TimingChart.astro`                                                      |
| Theme toggle                       | `ThemeToggle.astro`                                                      |
| Header / footer                    | `Header.astro` / `Footer.astro`                                          |
| Logo                               | `LogoMark.astro`                                                         |
| Decorative art                     | `Constellation.astro` (404 page)                                         |
| Document head / meta               | `Seo.astro` (rendered by `BaseLayout`)                                   |
| Internal path with the deploy base | `url()` from `src/lib/url.ts`                                            |
| Content access                     | `getProfile`, `getBrand`, `getProjects` from `src/lib/content.ts`        |
| Section navigation list            | `nav` from `src/lib/site.ts`                                             |
| Number formatting                  | `fullCount`, `compactCount`, `slug` from `src/lib/format.ts`             |

### Variants

Use `tailwind-variants` (`tv()`), with a string-union prop (`variant`, `layout`, `size`), not boolean flags.

### Interactive bits

Use native elements and keep JavaScript tiny:

- `<dialog>` for any overlay (Escape, backdrop click, focus)
- `<button>` for toggles
- CSS (`:hover`, `:focus-visible`, `prefers-reduced-motion`) before JavaScript

If a design can be built with CSS or a native element, do that. Never add a client framework for one interaction; ask first.

---

## UI Implementation Rules (VERY IMPORTANT)

For any UI-related task:

- The goal is to **replicate the provided design exactly**.
- Match the UI **pixel-perfectly**.

When the user provides a design image or screenshot, you MUST:

- match layout exactly
- match spacing and margins
- match font sizes and hierarchy
- match colours and opacity
- match border radius
- match alignment and positioning
- match proportions of elements
- replicate all visible UI elements

Do not approximate. Do not simplify unless explicitly asked.

Design references live in `docs/design-ref/` (third-party screenshots, local only, never committed).

### Aquilox design rules

- The look is a white studio (near-black in the dark theme): one sans typeface, hairline rules, neutral greys. The colour comes from each app's grain texture in `src/assets/textures/`.
- Build from the existing primitives first (`Container`, `Button`, `Link`, `SectionHeading`, `GrainPanel`) and match their sizes and spacing.
- Content sits in `Container`, the 1180px frame with a hairline on each side. Sections are separated by a full-width `border-b border-line`. Only `PressBand` drops the frame; it is dark in both themes.
- App sections lead with the logo above the name, then a two-line tagline. The tagline's second line is `text-muted`; other headings have two lines, the second in `text-soft`. `soft` only meets contrast for large text (24px and up).
- Every screen must work in light and dark, from 320px wide to large desktops, with long names and descriptions (truncate or wrap, never overflow).
- Icons come from `astro-icon` (`lucide:*`). Logos Lucide lacks are SVGs in `src/icons/`, used by file name.
- Interactive elements are real `<a>` / `<button>` elements with an accessible name (`aria-label` for icon-only controls), visible focus and keyboard support.

---

## Styling Rules

- **Colours exist only as tokens in `src/styles/global.css`** (`--color-page`, `--color-surface`, `--color-line`, `--color-strong`, `--color-body`, `--color-muted`, `--color-accent`, `--color-pill`, …). Tailwind's default palette is disabled. Use token classes (`bg-surface`, `text-muted`), never hex or arbitrary colours. `npm run lint:tokens` enforces this (`src/assets/` artwork is exempt).
- Every text colour must meet WCAG AA in **both** themes. Light-theme values live in `:root[data-theme='light']`. Check with `npm run lint:contrast`.
- Blue `--color-accent` is for the logo and the focus ring, never text. Primary buttons are `bg-pill`.
- A new token goes in `@theme`, and in the light-theme override when it must flip.
- **Typeface:** Plus Jakarta Sans (`font-sans`) for everything. Headings are weight 500 (set globally). Don't add fonts.
- Paragraph line height is **1.55** site-wide via the theme. Don't add `leading-*` to paragraphs. Only headings and stat numbers override it. In a `tv()` string, put `leading-*` after the `text-*` size, or tailwind-merge drops it.
- Tailwind utility classes only. No inline `style` (except values known only at runtime), no CSS modules, no new `.css` files. `src/styles/global.css` is the only stylesheet.
- `dark:` is rarely needed: tokens flip with `data-theme`. Use it only when a token can't express the difference.
- If a class string repeats across files, give it a primitive rather than copying it.
- Mobile-first. Breakpoints: `xs` 481px (hero orbs, feature lists), `md` 861px (section links in the header, two-column sections); both are set in `@theme`. Nothing may scroll horizontally from 320px up.

---

## Accessibility

- Real `<a>` / `<button>` elements, 44px minimum touch targets, `aria-label` on icon-only controls, decorative icons `aria-hidden`.
- Heading levels stay in order on every page.
- Dialogs trap focus, close on Escape and lock scroll.
- Honour `prefers-reduced-motion` for every animation (the hero orbs' flow, 404 stars and page transitions already do).
- Focus is always visible (`:focus-visible` is styled globally).

---

## State Management Rules

This is a static site. There is no app state to manage.

| State           | Where                                                                                  |
| --------------- | -------------------------------------------------------------------------------------- |
| Theme           | `localStorage.theme`, applied before first paint by an inline script in `BaseLayout`   |
| Section anchors | plain `id` attributes                                                                  |
| Everything else | CSS (`:hover`, `:focus-visible`, `prefers-reduced-motion`) or a few lines of inline JS |

- Never duplicate content into client state; the content is rendered at build time.
- Keep `theme` as the storage key; changing it would lose users' saved preference.

---

## Performance Rules

- Static HTML by default. Client JS is a few inline scripts; keep it that way.
- Prefer CSS and native elements over JavaScript.
- Images go through `astro:assets` (`Image`), with dimensions set to avoid layout shift, and lazy loading below the fold.
- Fonts are self-hosted through `@fontsource-variable/*`. Never add an external font request.
- Live numbers (GitHub stars, Flathub downloads) are fetched by `src/lib/project-stats.ts` at **build time**, never in the browser.
- Animations use `transform` / `opacity` only (the one exception is the hero orbs: `fluid.ts`, `particles.ts`, `ambient.ts` and `tether.ts` in `src/lib/`, which pause off screen or when no orb is active), and are wrapped in `prefers-reduced-motion: no-preference`.

---

## TypeScript & Astro Rules

- Strict mode (`astro/tsconfigs/strict`). No `any`.
- `.astro` components declare `interface Props` in the frontmatter.
- `import type` for type-only imports.
- Keep frontmatter short: data loading and small derivations. Put logic in `src/lib/`.
- Named exports in `src/lib/`.
- No `console.log` in committed code; `console.warn` / `console.error` only for genuinely unexpected failures (the build-time stats loader warns when a fallback is kept).
- Add a short doc comment at the top of new lib or script modules, as existing files do.

---

## Content & Data Rules

- Pages hold no copy. Text lives in `src/content/*.yaml`; read it through `src/lib/content.ts`, not raw `getCollection`.
- YAML files are **keyed maps** (`id:` as the key), not lists with an `id` field: schemas use `z.strictObject`, which rejects an `id` key.
- Every schema is `strictObject`. To add a field, add it to `src/content.config.ts` first.
- The content ids are fixed: `profile` entry `me`, `brand` entry `aquilox` (`getProfile` / `getBrand` throw otherwise).
- Project tiers decide where an app appears: `flagship` (the first one leads the page), `showcase` (the first gets a full `AppSection`, the next two share the split section), `compact` (not on the page). `order` controls the sequence.
- An app on the page needs `headline`, `platform`, `icon`, `texture` and `screenshot`. Its first link is the main button.
- `timing` (Wayfare) must match the numbers in its screenshot.
- `stars`, `forks` and `downloads` in `projects.yaml` are fallbacks. `src/lib/project-stats.ts` refreshes them from GitHub and Flathub at build time. The GitHub API rate-limits anonymous requests, so `HTTP 403` warnings locally are expected. CI passes `GITHUB_TOKEN`.
- Project images live in `src/assets/projects/`, grain textures in `src/assets/textures/`; both are imported through the `image()` schema field.
- Don't make claims the sources don't support. Quotes must be verbatim, and numbers must come from a checkable source.
- After changing the name, title or tagline, run `npm run images` so `public/og.png` matches.

---

## Privacy (hard rules)

- **Never add a phone number** anywhere (content, code, tests, commits, PR text). The profile schema rejects unknown keys, and `npm run test:private` fails the build on anything shaped like one. Don't write the actual number in a test or script to "check" for it.
- **Never publish a resume PDF.** The resumes contain the phone number.

---

## SEO & Static Hosting Rules

- The site is served from the root of `https://aquilox.com` (custom domain via `public/CNAME`), so there is **no base path**. Keep `site: 'https://aquilox.com'` in `astro.config.mjs` and the CNAME in sync.
- `Seo.astro` owns the title, description, canonical URL, Open Graph / Twitter tags and JSON-LD. `BaseLayout` requires `title` and `description` on every page; pass `noindex` for the 404.
- `@astrojs/sitemap` generates the sitemap from `site`; `public/robots.txt` points at it.
- `public/og.png` is referenced as `https://aquilox.com/og.png`; the tests assert it. Regenerate it with `npm run images` after copy changes. Its download and star numbers are fetched live (through `src/lib/project-stats.ts`), and CI regenerates it before every build, so the weekly rebuild keeps them current. Its copy is in `scripts/generate-images.mjs`.
- Internal links go through `Link.astro` / `url()`, never hardcoded absolute URLs. External `http(s)` links open in a new tab with `rel="noopener noreferrer"` (handled by `Link.astro`).

---

## Testing notes

- `npm run test:e2e` builds nothing itself: run `npm run build` first. Playwright serves `dist/` with `scripts/serve-dist.mjs` on **port 4399**, which mimics GitHub Pages (404 page).
- Projects: Desktop Chrome and Pixel 7. The landing page is checked in both themes.
- Don't use `astro preview` in scripts or tests. Astro 7 detaches it into the background when not run in a TTY, so a test runner can't manage it. If one is left running, stop it with `npx astro preview stop`.
- Don't point tests at the dev server: it injects the Astro toolbar, which breaks link assertions.
- `npm run test:links` skips sites that block bots (LinkedIn, X, Dribbble) and the site's own live URLs.
- Add or update a test in `tests/site.spec.ts` when you add behaviour (new page, interactive component, navigation change).

---

## Linting and Validation

Run before declaring any task done:

```bash
npm run verify
```

`verify` = `lint` (tokens + contrast) + `build` (type-check + build) + `test` (privacy, e2e, links). Everything must pass with no errors or warnings.

- Don't silence a check without a comment saying why.
- Format with `npm run format` (Prettier, including Astro and Tailwind class sorting).
- CI (`.github/workflows/deploy.yml`) runs lint, build, the privacy check, e2e and link checks on every PR; link checks are non-blocking because external sites can be briefly down. Pushes to `main` deploy the build that was tested to GitHub Pages.

---

## Feature Implementation Rules

When the user asks to build a feature:

1. Read this file first.
2. Identify the files to change (content YAML, `content.config.ts`, components, pages, lib, tests, README / AGENTS.md).
3. Keep changes focused.
4. Do not rewrite unrelated code.
5. Follow existing patterns.
6. Check the result in the browser (`npm run dev`) in light and dark, at mobile and desktop widths.
7. Fix errors before finishing.

If the change affects documented behaviour, update `README.md` or this file in the same change.

---

## Communication Style

Be concise. Explain what changed and how to test it.

---

## Final Reminder

Before every implementation:

- Read this file
- Follow it strictly
- Build clean, simple, readable code
- Replicate UI exactly when designs are provided

---

## Git and deploy

- Default branch: `main`. Work on a feature branch.
- Ask before committing, pushing or opening a PR. Never commit until asked.
- Never add a `Co-Authored-By` (or any AI attribution) line to commits or PRs.
- Commit in phases: one commit per logical change, not one big commit.
- Pushes to `main` deploy to GitHub Pages via GitHub Actions (also rebuilt weekly to refresh stats).
- Not committed: `PLAN.md`, `docs/design-ref/` (third-party design screenshots), `dist/`, `.astro/`, test output.
- Credit for the original design (Andrei Hudovich, Dribbble) stays in the README.
