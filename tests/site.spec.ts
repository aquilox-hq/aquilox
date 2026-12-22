import { expect, test, type Page } from '@playwright/test';

/** Collects console errors and uncaught exceptions for the page's lifetime. */
function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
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
      '“More than a match” for weather apps from Apple, Microsoft and Google',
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

test('hero orbs stay still until hovered, then flow', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no hover on touch screens');
  await page.goto('');
  const orb = page.locator('#top').getByRole('link', { name: 'Wayfare Desktop', exact: true });
  const canvas = orb.locator('[data-flow]');
  // Past the hover zoom, so only the flow can change the picture.
  const changes = async () => {
    await page.waitForTimeout(500);
    const before = await canvas.screenshot();
    await page.waitForTimeout(500);
    return !before.equals(await canvas.screenshot());
  };
  expect(await changes(), 'still at rest').toBe(false);
  await orb.hover();
  expect(await changes(), 'flows on hover').toBe(true);
  const lean = () => orb.evaluate((el) => parseFloat(el.style.getPropertyValue('--lean-x')));
  await orb.hover({ position: { x: 20, y: 60 } });
  await expect.poll(lean, { message: 'logo leans left' }).toBeLessThan(-0.5);
  await orb.hover({ position: { x: 100, y: 60 } });
  await expect.poll(lean, { message: 'logo leans right' }).toBeGreaterThan(0.5);
  await page.mouse.move(0, 0);
  await expect.poll(changes, { message: 'settles after leaving' }).toBe(false);
  expect(await lean(), 'logo back in the centre').toBeCloseTo(0);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await orb.hover();
  expect(await changes(), 'still with reduced motion').toBe(false);
});

test('hero orb glows stay behind every orb', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no hover on touch screens');
  await page.goto('');
  const disc = page
    .locator('#top')
    .getByRole('link', { name: 'Mousam Linux' })
    .locator('[data-flow]');
  const box = (await disc.boundingBox())!;
  // The largest square inside the round disc: a glow may show around it, never on it.
  const clip = {
    x: box.x + box.width * 0.16,
    y: box.y + box.height * 0.16,
    width: box.width * 0.68,
    height: box.height * 0.68,
  };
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
