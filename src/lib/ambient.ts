/**
 * A few embers wandering behind the hero orbs. An active orb's force field pulls them into orbit
 * with its own embers (particles.ts), where they take on its colour; when it drops they keep their
 * speed, drift off and turn back to their own.
 * Each burns out after a while and a new one lights up elsewhere.
 * Paused while the hero is off screen, and absent with reduced motion.
 */
import {
  between,
  burnDown,
  dotScale,
  drawEmber,
  emberOrbit,
  emberSize,
  flicker,
  lifeFade,
  readColours,
  swing,
  type Ember,
} from './particles';

/** An orb that can pull. `strength` runs from 0 to 1; `x` and `y` are the pointer's, -1 to 1. */
export interface Field {
  orb: HTMLElement;
  texture: HTMLImageElement;
  strength: number;
  x: number;
  y: number;
}

interface Wanderer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  speed: number;
  /** Orbit radius when pulled, in disc radii. */
  orbit: number;
  size: number;
  /** Which colour of the palette, 0 to 1, so it keeps its place when the theme changes. */
  tint: number;
  /** Seconds since it lit up, and how long it burns. */
  age: number;
  life: number;
  /** The last orb to catch it, and how far it has taken on that orb's look, 0 to 1. */
  host?: Field;
  caught: number;
}

const COUNT = 18;

/** A new ember anywhere in the picture, `progress` (0 to 1) of the way through its life. */
function light(width: number, progress = 0): Wanderer {
  const life = between(6, 12);
  return {
    x: between(0, width),
    y: between(0, width),
    vx: 0,
    vy: 0,
    heading: between(0, Math.PI * 2),
    speed: between(10, 24),
    orbit: emberOrbit(),
    size: emberSize(),
    tint: Math.random(),
    age: life * progress,
    life,
    caught: 0,
  };
}

/**
 * Draws on `canvas`, which is centred on `picture` and may be larger. `onFrame` runs with each
 * frame and the active field, for effects that share the loop.
 */
export function startAmbient(
  canvas: HTMLCanvasElement,
  picture: HTMLElement,
  fields: Field[],
  onFrame?: (step: number, field: Field | undefined) => void,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let wanderers: Wanderer[] = [];
  let palettes = new Map<Field, Ember[]>();
  let theme: string | undefined;
  let onScreen = false;
  let running = false;
  let last = 0;

  const move = (p: Wanderer, step: number, width: number, field: Field | undefined) => {
    p.age += step;
    // Wander: keep a slow, wavering course, and turn back at the edge of the picture.
    p.heading += Math.sin(p.age * 0.7 + p.tint * 40) * step * 0.9;
    if (p.x < 0 || p.x > width || p.y < 0 || p.y > width)
      p.heading = Math.atan2(width / 2 - p.y, width / 2 - p.x) + (p.tint - 0.5) * 1.6;
    const ease = 1 - Math.exp(-step * 0.9);
    p.vx += (Math.cos(p.heading) * p.speed - p.vx) * ease;
    p.vy += (Math.sin(p.heading) * p.speed - p.vy) * ease;

    let near = false;
    if (field) {
      const { orb, strength } = field;
      const disc = orb.offsetWidth / 2;
      const dx = p.x - (orb.offsetLeft + disc);
      const dy = p.y - (orb.offsetTop + disc);
      const distance = Math.hypot(dx, dy) || 1;
      const ring = (p.orbit + swing(p.age, p.orbit)) * disc;
      // Straight towards the ring, and around it faster the closer it gets.
      const inward = Math.max(-240, Math.min(240, (ring - distance) * 2));
      const around = ((1.6 / p.orbit ** 3) * ring * ring) / Math.max(distance, ring);
      const pull = (1 - Math.exp(-step * 5)) * strength;
      p.vx += ((dx * inward - dy * around) / distance - p.vx) * pull;
      p.vy += ((dy * inward + dx * around) / distance - p.vy) * pull;
      // Each breaks off at its own angle when let go, so they spread out again.
      p.heading = Math.atan2(p.vy, p.vx) + (p.tint - 0.5) * 4;
      near = distance < ring * 1.8;
      if (near && p.host !== field) {
        p.host = field;
        p.caught = 0;
      }
    }
    p.caught += ((near ? 1 : 0) - p.caught) * (1 - Math.exp(-step * (near ? 4 : 0.8)));
    p.x += p.vx * step;
    p.y += p.vy * step;
  };

  const frame = (now: number) => {
    running = onScreen && !reducedMotion.matches;
    const scale = Math.min(devicePixelRatio, 2);
    const pixels = Math.round(canvas.clientWidth * scale);
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pixels, pixels);
    if (!running) return;
    const step = Math.min(Math.max(now - last, 0) / 1000, 0.05);
    last = now;

    const width = picture.clientWidth;
    if (theme !== document.documentElement.dataset.theme) {
      theme = document.documentElement.dataset.theme;
      palettes = new Map(fields.map((f) => [f, readColours(f.texture, theme === 'light')]));
    }
    if (!wanderers.length)
      // Partway through their lives, so they don't all burn out together.
      wanderers = Array.from({ length: COUNT }, () => light(width, Math.random()));

    // From the picture's corner, so positions match the orbs' offsets.
    const margin = ((canvas.clientWidth - width) / 2) * scale;
    ctx.setTransform(scale, 0, 0, scale, margin, margin);
    const strongest = fields.reduce((a, b) => (b.strength > a.strength ? b : a));
    const field = strongest.strength > 0 ? strongest : undefined;
    onFrame?.(step, field);
    const mixed = [...palettes.values()].flat();
    wanderers = wanderers.map((p) => (p.age > p.life ? light(width) : p));
    for (const p of wanderers) {
      move(p, step, width, field);
      const alpha = lifeFade(p.age, p.life) * flicker(p.age, p.orbit);
      const disc = (p.host?.orb.offsetWidth ?? 0) / 2;
      const size = p.size * burnDown(p.age, p.life) * (1 + (dotScale(disc) - 1) * p.caught);
      // Fades between its own colour and that of the orb that caught it.
      for (const [colours, share] of [
        [mixed, 1 - p.caught],
        [p.host && palettes.get(p.host), p.caught],
      ] as const) {
        const colour = colours?.[Math.floor(p.tint * colours.length)];
        if (colour && share > 0.01) drawEmber(ctx, colour, p.x, p.y, size, alpha * share);
      }
    }
    requestAnimationFrame(frame);
  };

  const start = () => {
    if (running || !onScreen || reducedMotion.matches) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };
  reducedMotion.addEventListener('change', start);
  // The colours come from the textures, so wait for them.
  void Promise.all(fields.map(({ texture }) => texture.decode())).then(() => {
    new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? false;
      start();
    }).observe(picture);
  });
}
