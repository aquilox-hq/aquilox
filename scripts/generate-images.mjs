// Renders the static images in public/ with Playwright: the link-preview (Open Graph) image
// and PNG icons for platforms that don't support SVG favicons.
// The image's numbers are fetched live, like the page's (src/lib/project-stats.ts), and CI runs
// this before every build, so the weekly rebuild keeps them current.
// Run after changing the name, title or tagline: `npm run images`.
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { compactCount } from '../src/lib/format.ts';
import { fetchFlathub, fetchGitHub } from '../src/lib/project-stats.ts';

// Each app's repo, Flathub ID and fallback numbers, from the top-level entries of projects.yaml.
const projects = (await readFile('src/content/projects.yaml', 'utf8'))
  .split(/^(?=\S)/m)
  .map((entry) =>
    Object.fromEntries(
      entry
        .matchAll(/^ {2}(repo|flathub|stars|downloads): (.+)$/gm)
        .map((m) => [m[1], m[2].trim()]),
    ),
  );
const warn = (message) => console.warn(message);
const live = await Promise.all(
  projects.map(async (p) => ({
    stars: (p.repo && (await fetchGitHub(p.repo, warn))?.stars) ?? Number(p.stars ?? 0),
    downloads:
      (p.flathub && (await fetchFlathub(p.flathub, warn))?.downloads) ?? Number(p.downloads ?? 0),
  })),
);
const total = (key) => live.reduce((sum, p) => sum + p[key], 0);
// "541" reads as "500+": round down to the hundred so the claim stays true until the next build.
const stars = total('stars');
const starsLabel = stars < 100 ? String(stars) : `${Math.floor(stars / 100) * 100}+`;

// Keep in sync with src/content/brand.yaml and the press quote in projects.yaml.
const og = {
  name: 'Aquilox',
  headline: ['Well-crafted software', 'for everyday life'],
  intro: 'Simple, thoughtful apps that stay out of your way.',
  facts: [
    `${compactCount(total('downloads'))} Flathub downloads`,
    `${starsLabel} GitHub stars`,
    'Featured on OMG! Ubuntu',
  ],
};

const dataUri = async (type, file) =>
  `data:${type};base64,${(await readFile(file)).toString('base64')}`;
const font = await dataUri(
  'font/woff2',
  'node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
);

// The hero picture (src/components/AppOrbs.astro): centre and size in % of its square.
const orbs = await Promise.all(
  [
    { app: 'mousam', icon: 'mousam.svg', x: 48.2, y: 46.8, size: 50, disc: 32 },
    { app: 'wayfare', icon: 'wayfare-icon.png', x: 81.8, y: 72.9, size: 22, disc: 42 },
    { app: 'brewlens', icon: 'brewlens-icon.png', x: 82.5, y: 16.4, size: 26, disc: 42 },
    { app: 'splitly', icon: 'splitly.svg', x: 15.7, y: 76.8, size: 24, disc: 42 },
  ].map(async (o) => ({
    ...o,
    texture: await dataUri('image/webp', `src/assets/textures/${o.app}.webp`),
    icon: await dataUri(
      o.icon.endsWith('.svg') ? 'image/svg+xml' : 'image/png',
      `src/assets/projects/${o.icon}`,
    ),
  })),
);

const mark = `<svg width="46" height="46" viewBox="0 0 24 24" fill="none"><path d="M4 18 L12 11 L20 5" stroke="#7d8590" stroke-width="1.6" stroke-linecap="round"/><circle cx="4" cy="18" r="2.3" fill="#0d1117"/><circle cx="20" cy="5" r="2.3" fill="#0d1117"/><circle cx="12" cy="11" r="3.8" fill="#2f86d6"/></svg>`;

const ogHtml = `<!doctype html><html><head><style>
  @font-face { font-family: Jakarta; font-weight: 200 800; src: url(${font}) format('woff2'); }
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; width: 1200px; height: 630px; background: #fcfcfd; color: #0d1117; font-family: Jakarta, sans-serif; padding: 64px 72px; display: flex; flex-direction: column; }
  .logo { display: flex; align-items: center; gap: 14px; font-size: 30px; font-weight: 600; letter-spacing: -0.02em; }
  h1 { margin-top: 84px; font-weight: 500; font-size: 62px; line-height: 1.06; letter-spacing: -0.045em; }
  h1 span { color: #7d8590; }
  p { margin-top: 24px; font-size: 25px; line-height: 1.5; color: #4b5360; }
  .facts { margin-top: auto; display: flex; gap: 32px; font-size: 20px; color: #646c78; }
  .orbs { position: absolute; right: 24px; top: 62px; width: 480px; height: 480px; }
  .orbs > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .orb { position: absolute; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; background-size: cover; background-position: center; }
  .orb i { position: absolute; inset: 0; margin: auto; aspect-ratio: 1; border-radius: 50%; background: #fff; display: grid; place-items: center; }
  .orb img { width: 62%; border-radius: 22%; }
</style></head><body>
  <div class="logo">${mark}${og.name}</div>
  <h1>${og.headline[0]}<br><span>${og.headline[1]}</span></h1>
  <p>${og.intro}</p>
  <div class="facts">${og.facts.map((f) => `<span>${f}</span>`).join('')}</div>
  <div class="orbs">
    <svg viewBox="0 0 560 560" fill="none" stroke="#7d8590" stroke-width="1.5"><path d="M88 430 L270 262 L462 92"/><path d="M270 262 L458 408" stroke-dasharray="2 7" stroke-linecap="round"/></svg>
    ${orbs.map((o) => `<div class="orb" style="left:${o.x}%;top:${o.y}%;width:${o.size}%;background-image:url(${o.texture})"><i style="width:${o.disc}%"><img src="${o.icon}"></i></div>`).join('')}
  </div>
</body></html>`;

const favicon = await readFile('public/favicon.svg', 'utf8');
const iconHtml = (size) =>
  `<!doctype html><html><head><style>*{margin:0} body{width:${size}px;height:${size}px}</style></head><body>${favicon.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`;

const browser = await chromium.launch();
const shots = [
  { html: ogHtml, w: 1200, h: 630, out: 'public/og.png' },
  { html: iconHtml(180), w: 180, h: 180, out: 'public/apple-touch-icon.png' },
  { html: iconHtml(32), w: 32, h: 32, out: 'public/favicon-32.png' },
];
for (const s of shots) {
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h } });
  await page.setContent(s.html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: s.out, omitBackground: s.out.includes('icon') });
  console.log('wrote', s.out);
  await page.close();
}
await browser.close();
