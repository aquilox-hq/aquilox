import { expect, test, type Locator, type Page } from '@playwright/test';

/** Collects console errors and uncaught exceptions for the page's lifetime. */
function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** Stops the orbs floating, for tests that compare pixels. */
const holdOrbs = (page: Page) =>
  page.addStyleTag({ content: '[data-orb] > * { transform: none !important; }' });

/** A square well inside a disc, clear of its moving outline: glows and embers never show on it. */
async function insideDisc(disc: Locator) {
  const box = (await disc.boundingBox())!;
  return {
    x: box.x + box.width * 0.2,
    y: box.y + box.height * 0.2,
    width: box.width * 0.6,
    height: box.height * 0.6,
  };
}

for (const theme of ['dark', 'light'] as const) {
  test(`landing page renders cleanly in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
    const errors = trackErrors(page);
    const res = await page.goto('');
    expect(res?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Well-crafted software for everyday life',
    );
    for (const name of [
      'Mousam',
      'Best weather app on Linux',
      'Wayfare',
      'BrewLens',
      'Splitly',
      'Hi, I’m Amit I build apps I wish existed',
    ])
      await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, 'no horizontal scrolling').toBe(0);
    expect(errors).toEqual([]);
  });
}

test('unknown routes show the 404 page', async ({ page }) => {
  const res = await page.goto('this-page-does-not-exist');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page Not Found');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('theme toggle switches and remembers the theme', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('theme', 'dark');
      sessionStorage.setItem('seeded', '1');
    }
  });
  await page.goto('');
  await page.locator('header [data-theme-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('header links jump to their section, from any page', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones use the hero orbs instead');
  for (const [label, id] of [
    ['Apps', 'apps'],
    ['Reviews', 'reviews'],
    ['About', 'about'],
  ] as const) {
    await page.goto(id === 'about' ? 'missing-page' : '');
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: label, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/#${id}$`));
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
});

test('hero orbs link to each app', async ({ page }) => {
  for (const [name, id] of [
    ['Mousam Linux', 'mousam'],
    ['Wayfare Desktop', 'wayfare'],
    ['BrewLens Web', 'brewlens'],
    ['Splitly Android', 'splitly'],
  ] as const) {
    await page.goto('');
    await page.locator('#top').getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
});

test('hero orb textures stay still until hovered, then flow', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no hover on touch screens');
  await page.goto('');
  await holdOrbs(page);
  const orb = page.locator('#top').getByRole('link', { name: 'Wayfare Desktop', exact: true });
  const canvas = orb.locator('[data-flow]');
  // Past the hover zoom, so only the flow can change the picture.
  const changes = async () => {
    await page.waitForTimeout(500);
    const clip = await insideDisc(canvas);
    const before = await page.screenshot({ clip });
    await page.waitForTimeout(500);
    return !before.equals(await page.screenshot({ clip }));
  };
  expect(await changes(), 'still at rest').toBe(false);
  await orb.hover();
  expect(await changes(), 'flows on hover').toBe(true);
  await page.mouse.move(0, 0);
  await expect.poll(changes, { message: 'settles after leaving' }).toBe(false);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await orb.hover();
  expect(await changes(), 'still with reduced motion').toBe(false);
});

test('hero orb glows stay behind every orb', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no hover on touch screens');
  await page.goto('');
  await holdOrbs(page);
  const disc = page
    .locator('#top')
    .getByRole('link', { name: 'Mousam Linux' })
    .locator('[data-flow]');
  const clip = await insideDisc(disc);
  const before = await page.screenshot({ clip });
  // Every glow at full strength and size, so any overlap would show.
  await page.addStyleTag({
    content: '[data-orb] > img { opacity: 1 !important; scale: 3 !important; transition: none; }',
  });
  expect(before.equals(await page.screenshot({ clip })), 'disc is untouched').toBe(true);
});

test('hero orbs release particles only while hovered', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no hover on touch screens');
  await page.goto('');
  const orb = page.locator('#top').getByRole('link', { name: 'Splitly Android' });
  /** Whether anything is drawn on the particle canvas. */
  const visible = () =>
    orb.locator('[data-particles]').evaluate((el: HTMLCanvasElement) => {
      const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
      return data.some((value) => value > 0);
    });
  expect(await visible(), 'none at rest').toBe(false);
  await orb.hover();
  await expect.poll(visible, { message: 'released on hover' }).toBe(true);
  await page.mouse.move(0, 0);
  await expect.poll(visible, { message: 'gone after leaving' }).toBe(false);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await orb.hover();
  await page.waitForTimeout(500);
  expect(await visible(), 'none with reduced motion').toBe(false);
});

test('wandering embers are pulled in by a hovered orb', async ({ page, isMobile }) => {
  await page.goto('');
  const orb = page.locator('#top').getByRole('link', { name: 'Splitly Android' });
  /** Average distance of the embers from the orb, in disc radii. Null when none are drawn. */
  const distance = () =>
    page.locator('[data-ambient]').evaluate((el: HTMLCanvasElement) => {
      const box = el.getBoundingClientRect();
      const disc = document
        .querySelector('[data-orb]:nth-of-type(4) [data-flow]')!
        .getBoundingClientRect();
      const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
      let total = 0;
      let count = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (!data[i]) continue;
        const pixel = (i - 3) / 4;
        const x = box.x + ((pixel % el.width) / el.width) * box.width;
        const y = box.y + (Math.floor(pixel / el.width) / el.height) * box.height;
        total += Math.hypot(x - disc.x - disc.width / 2, y - disc.y - disc.height / 2);
        count++;
      }
      return count ? total / count / (disc.width / 2) : null;
    });
  await expect.poll(distance, { message: 'spread out at rest' }).toBeGreaterThan(2);
  if (!isMobile) {
    await orb.hover();
    await expect
      .poll(distance, { message: 'pulled into orbit', timeout: 15_000 })
      .toBeLessThan(1.7);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(distance, { message: 'none with reduced motion' }).toBeNull();
});

test('hero orbs float, and a hovered one draws the others in', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no hover on touch screens');
  await page.goto('');
  const orb = (name: string) => page.locator('#top').getByRole('link', { name });
  /** How far Mousam has moved from its place, in pixels to the right. */
  const shift = () =>
    orb('Mousam Linux').evaluate((el) => parseFloat(el.style.getPropertyValue('--pull-x')) || 0);
  await expect.poll(shift, { message: 'floats at rest' }).not.toBe(0);
  expect(Math.abs(await shift()), 'only slightly').toBeLessThan(5);

  /** The furthest any corner of the Mousam disc's outline is from a circle's 50%. */
  const ripple = () =>
    orb('Mousam Linux').evaluate((el) =>
      Math.max(
        ...(el.style.getPropertyValue('--outline').match(/[\d.]+/g) ?? ['50']).map((n) =>
          Math.abs(Number(n) - 50),
        ),
      ),
    );
  await expect.poll(ripple, { message: 'outline shifts' }).toBeGreaterThan(1);
  expect(await ripple(), 'only slightly').toBeLessThan(5);

  // Splitly is to its left, BrewLens to its right.
  await orb('Splitly Android').hover();
  await expect.poll(shift, { message: 'drawn to Splitly', timeout: 10_000 }).toBeLessThan(-5);
  await orb('BrewLens Web').hover();
  await expect.poll(shift, { message: 'drawn to BrewLens', timeout: 10_000 }).toBeGreaterThan(5);
});

test('pulled orbs swing sideways as well as inwards', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no hover on touch screens');
  await page.goto('');
  const orb = (name: string) => page.locator('#top').getByRole('link', { name });
  await orb('Mousam Linux').hover();
  await page.waitForTimeout(1500);
  const seen: number[] = [];
  /** How widely Splitly has moved across the line to Mousam so far, in pixels. */
  const swing = async () => {
    seen.push(
      await orb('Splitly Android').evaluate((el) => {
        const x = parseFloat(el.style.getPropertyValue('--pull-x'));
        const y = parseFloat(el.style.getPropertyValue('--pull-y'));
        return x * 0.68 + y * 0.73;
      }),
    );
    return Math.max(...seen) - Math.min(...seen);
  };
  await expect.poll(swing, { timeout: 12_000, intervals: [200] }).toBeGreaterThan(10);
});

test('the outline of a hovered orb bulges towards the pointer', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no hover on touch screens');
  await page.goto('');
  const orb = page.locator('#top').getByRole('link', { name: 'Mousam Linux' });
  /** Where the top edge's curves meet, in % from the left: 50 is a circle. */
  const top = () => orb.evaluate((el) => parseFloat(el.style.getPropertyValue('--outline')));
  const size = (await orb.boundingBox())!.width;
  await orb.hover({ position: { x: size * 0.88, y: size * 0.4 } });
  await expect.poll(top, { message: 'towards the right' }).toBeGreaterThan(53);
  await orb.hover({ position: { x: size * 0.12, y: size * 0.4 } });
  await expect.poll(top, { message: 'towards the left' }).toBeLessThan(47);
});

test('"Get in touch" scrolls to the contact links', async ({ page }) => {
  await page.goto('');
  await page.getByRole('link', { name: 'Get in touch' }).click();
  await expect(page).toHaveURL(/#about$/);
  await expect(page.locator('#about').getByRole('link', { name: 'Email me' })).toBeInViewport();
});

test('external links open in a new tab, internal ones do not', async ({ page }) => {
  for (const path of ['', 'missing-page']) {
    await page.goto(path);
    const links = await page.locator('a[href]').evaluateAll((as) =>
      as.map((a) => ({
        href: a.getAttribute('href')!,
        target: a.getAttribute('target'),
        rel: a.getAttribute('rel') ?? '',
      })),
    );
    for (const l of links) {
      if (/^https?:/.test(l.href)) {
        expect(l.target, l.href).toBe('_blank');
        expect(l.rel, l.href).toContain('noopener');
      } else if (!l.href.endsWith('.png')) {
        expect(l.target, l.href).toBeNull();
      }
    }
  }
});

test('buttons reveal their icon on hover', async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch screens have no hover');
  await page.goto('/');
  const button = page.locator('#about').getByRole('link', { name: 'Email me' });
  const icon = button.locator('svg');
  await expect(icon).toHaveCSS('opacity', '0');
  await button.hover();
  await expect(icon).toHaveCSS('opacity', '1');
});

test('about links to the portfolio, each social and email', async ({ page }) => {
  await page.goto('');
  const about = page.locator('#about');
  for (const name of ['Portfolio', 'GitHub', 'LinkedIn', 'X', 'Email me'])
    await expect(about.getByRole('link', { name: new RegExp(`^${name}\\b`) })).toBeVisible();
});

test('contact rows reveal an arrow on hover', async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch screens have no hover');
  await page.goto('');
  const row = page.locator('#about').getByRole('link', { name: /^LinkedIn/ });
  const arrow = row.locator('svg');
  await expect(arrow).toHaveCSS('opacity', '0');
  await row.hover();
  await expect(arrow).toHaveCSS('opacity', '1');
});

test('footer links to each app on the page and the GitHub organisation', async ({ page }) => {
  await page.goto('');
  const footer = page.locator('footer');
  for (const [name, href] of [
    ['Aquilox on GitHub', 'https://github.com/aquilox-hq'],
    ['Mousam', 'https://mousam.aquilox.com/'],
    ['Wayfare', 'https://wayfare.aquilox.com'],
    ['BrewLens', 'https://brewlens.aquilox.com/'],
    ['Splitly', 'https://splitly.aquilox.com/'],
  ] as const)
    await expect(footer.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveAttribute(
      'href',
      href,
    );
});

test('has link-preview tags and structured data', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    'https://aquilox.com/og.png',
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://aquilox.com/',
  );
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld['@type']).toBe('Organization');
  expect(ld.name).toBe('Aquilox');
  expect(ld.founder.name).toBe('Amit Chaudhary');
});

test('press mentions link to their sources', async ({ page }) => {
  await page.goto('');
  const reviews = page.locator('#reviews');
  await expect(reviews.getByRole('img')).toBeVisible();
  for (const [name, href] of [
    ['OMG! Ubuntu', /omgubuntu\.co\.uk/],
    ['LinuxLinks', /linuxlinks\.com/],
    ['DistroTube', /youtube\.com/],
  ] as const)
    await expect(reviews.getByRole('link', { name })).toHaveAttribute('href', href);
});

test('the Google label takes on its colours and rises on hover', async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch screens have no hover');
  await page.goto('');
  const label = page.locator('#reviews figure > span');
  await expect(label).toHaveText('Google');
  const colors = () =>
    label
      .locator('span')
      .evaluateAll((letters) => new Set(letters.map((el) => getComputedStyle(el).color)).size);
  const top = () => label.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const rest = await top();
  expect(await colors(), 'one colour at rest').toBe(1);
  for (const target of [label, page.locator('#reviews').getByRole('img')]) {
    await target.hover();
    await expect.poll(colors, { message: 'four colours on hover' }).toBe(4);
    await expect.poll(top, { message: 'rises on hover' }).toBeLessThan(rest - 3);
    await page.mouse.move(0, 0);
    await expect.poll(colors, { message: 'one colour after leaving' }).toBe(1);
    await expect.poll(top, { message: 'settles after leaving' }).toBeCloseTo(rest, 0);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await label.hover();
  await expect.poll(colors, { message: 'still coloured with reduced motion' }).toBe(4);
  expect(await top(), 'stays put with reduced motion').toBeCloseTo(rest, 0);
});

test('live numbers show in full', async ({ page }) => {
  await page.goto('');
  // Refreshed at build time, so match the shape: "137,436".
  const stat = page.locator('#mousam dl > div', { hasText: 'Flathub downloads' });
  await expect(stat.locator('dd')).toHaveText(/^\d{1,3}(,\d{3})+$/);
  await expect(page.locator('main')).not.toContainText('{');
});

test('each app shows its screenshot and links', async ({ page }) => {
  await page.goto('');
  for (const [id, actions] of [
    ['mousam', ['Visit website', 'GitHub']],
    ['wayfare', ['Download', 'Website', 'GitHub']],
    ['brewlens', ['Visit website', 'GitHub']],
    ['splitly', ['Visit website']],
  ] as const) {
    const app = page.locator(`#${id}`);
    await expect(app.getByRole('img')).toBeVisible();
    for (const name of actions)
      await expect(app.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();
  }
});

test('app screenshots move back on hover while their texture comes forward', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'touch screens have no hover');
  await page.goto('');
  for (const id of ['mousam', 'wayfare', 'brewlens', 'splitly']) {
    const shot = page.locator(`#${id}`).getByRole('img');
    const panel = shot.locator('..');
    const texture = panel.locator('img[alt=""]');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(shot).toHaveCSS('scale', '1.02');
    await panel.hover();
    await expect(shot).toHaveCSS('scale', '1');
    await expect(texture).toHaveCSS('scale', '1.01');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(shot).toHaveCSS('scale', '1.02');
    await expect(texture).toHaveCSS('scale', 'none');
  }
});

test('hero labels stay clear of the other orbs at every width', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 390, 480, 600, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const gap = await page.locator('[data-orb]').evaluateAll((orbs) => {
      const discs = orbs.map((orb) => orb.querySelector('[data-flow]')!.getBoundingClientRect());
      const labels = orbs.map((orb) => orb.lastElementChild!.getBoundingClientRect());
      const gaps = labels.flatMap((label, i) =>
        discs.flatMap((disc, j) => {
          if (i === j) return [];
          const radius = disc.width / 2;
          const x = disc.x + radius;
          const y = disc.y + radius;
          const nearX = Math.max(label.left, Math.min(x, label.right));
          const nearY = Math.max(label.top, Math.min(y, label.bottom));
          return [Math.hypot(x - nearX, y - nearY) - radius];
        }),
      );
      return Math.min(...gaps);
    });
    expect(gap, `gap at ${width}px`).toBeGreaterThan(0);
  }
});
