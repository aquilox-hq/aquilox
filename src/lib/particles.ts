/**
 * Glowing embers held by a force field around a hero orb: they leave from behind its rim, spiral out
 * into orbits and fade, the inner ones circling fastest. When the field drops they drift away.
 * Driven by the loop in fluid.ts, so nothing runs while the orb is at rest.
 */

interface Particle {
  /** Seconds since it left the rim; negative while it waits its turn. */
  age: number;
  life: number;
  angle: number;
  /** Orbit radius, in disc radii. */
  orbit: number;
  /** Dot radius in pixels, before scaling with the disc. */
  size: number;
  colour: Ember;
}

/** A bright centre and the glow around it. */
export interface Ember {
  core: string;
  glow: string;
}

export const between = (min: number, max: number) => min + Math.random() * (max - min);

/** The picture's own colours, burning: vivid, with a pale core on dark pages and a deep one on light. */
export function readColours(img: HTMLImageElement, light: boolean): Ember[] {
  const ctx = new OffscreenCanvas(12, 12).getContext('2d');
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, 12, 12);
  const { data } = ctx.getImageData(0, 0, 12, 12);
  const embers: Ember[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const rgb = [...data.slice(i, i + 3)];
    const max = Math.max(...rgb);
    // Skip greys and near-blacks: they have no colour to burn.
    if (max < 60 || (max - Math.min(...rgb)) / max < 0.4) continue;
    // Full brightness, with the weaker channels pushed down to deepen the hue.
    const vivid = rgb.map((c) => Math.max(0, 1 - (1 - c / max) * 1.3) * (light ? 225 : 255));
    const core = light ? vivid : vivid.map((c) => c + (255 - c) * 0.55);
    embers.push({ core: `rgb(${core.join(' ')})`, glow: `rgb(${vivid.join(' ')})` });
  }
  return embers;
}

// Shared with the wandering embers (ambient.ts), so both kinds look and move alike.
/** Dot radius in pixels, before `dotScale`. */
export const emberSize = () => between(0.5, 1.1);
/** Orbit radius, in disc radii. */
export const emberOrbit = () => between(1.08, 1.4);
/** Larger dots around a larger disc. */
export const dotScale = (disc: number) => 0.8 + disc / 250;
/** How far an ember drifts in and out of its orbit, in disc radii. */
export const swing = (age: number, seed: number) => 0.06 * Math.sin(age * 2 + seed * 40);
/** An uneven, fire-like brightness. */
export const flicker = (age: number, seed: number) =>
  0.75 + 0.25 * Math.sin(age * 11 + seed * 90) * Math.sin(age * 6.3 + seed * 50);

/** Lights up quickly and dies out gently over its life, 0 to 1. */
export const lifeFade = (age: number, life: number) =>
  Math.max(0, Math.min(1, age * 2, (life - age) * 1.2));
/** Burns down as it ages. */
export const burnDown = (age: number, life: number) => 1 - (0.35 * age) / life;

/** A bright dot in two soft halos. */
export function drawEmber(
  ctx: CanvasRenderingContext2D,
  { core, glow }: Ember,
  x: number,
  y: number,
  size: number,
  alpha: number,
): void {
  for (const [colour, spread, opacity] of [
    [glow, 4, 0.12],
    [glow, 2.2, 0.3],
    [core, 1, 1],
  ] as const) {
    ctx.globalAlpha = alpha * opacity;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, size * spread, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Returns a function that moves and draws the particles; `strength` is the field, 0 to 1. */
export function createParticles(canvas: HTMLCanvasElement, img: HTMLImageElement) {
  const ctx = canvas.getContext('2d');
  let colours: Ember[] = [];
  let particles: Particle[] = [];
  let last = 0;
  let drift = 0;

  const emit = (age: number): Particle => ({
    age,
    // Long enough to settle into orbit and circle, so the field shows.
    life: between(3, 6),
    angle: between(0, Math.PI * 2),
    orbit: emberOrbit(),
    size: emberSize(),
    colour: colours[Math.floor(Math.random() * colours.length)] ?? {
      core: 'currentColor',
      glow: 'currentColor',
    },
  });

  return (step: number, strength: number): void => {
    if (!ctx) return;
    const width = canvas.clientWidth;
    const disc = (img.parentElement?.clientWidth ?? 0) / 2;
    const scale = Math.min(devicePixelRatio, 2);
    const pixels = Math.round(width * scale);
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    ctx.setTransform(scale, 0, 0, scale, pixels / 2, pixels / 2);
    ctx.clearRect(-width / 2, -width / 2, width, width);
    if (strength === 0) {
      particles = [];
      last = drift = 0;
      return;
    }

    if (!particles.length) {
      const light = document.documentElement.dataset.theme === 'light';
      colours = readColours(img, light);
      // More for a larger disc, leaving one after another.
      const count = Math.round(14 + disc * 0.25);
      particles = Array.from({ length: count }, () => emit(-between(0, 2.5)));
    }
    // The field is dropping: let go.
    drift = strength < last ? drift + step * 0.9 : 0;
    last = strength;

    const dot = dotScale(disc);
    particles = particles.map((old) => {
      const p = old.age > old.life ? emit(0) : old;
      p.age += step;
      if (p.age < 0) return p;
      // Quick off the rim, then easing into an orbit that drifts in and out.
      const settle = 1 - Math.exp(-p.age * 2.4);
      const radius =
        disc * (0.92 + (p.orbit - 0.92) * settle + settle * swing(p.age, p.orbit) + drift);
      p.angle += (1.6 / p.orbit ** 3) * step;

      const alpha = lifeFade(p.age, p.life) * flicker(p.age, p.orbit) * strength;
      const size = p.size * dot * burnDown(p.age, p.life);
      const x = Math.cos(p.angle) * radius;
      const y = Math.sin(p.angle) * radius;
      drawEmber(ctx, p.colour, x, y, size, alpha);
      return p;
    });
  };
}
