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
interface Ember {
  core: string;
  glow: string;
}

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** The picture's own colours, burning: vivid, with a pale core on dark pages and a deep one on light. */
function readColours(img: HTMLImageElement, light: boolean): Ember[] {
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
    orbit: between(1.08, 1.4),
    size: between(0.5, 1.1),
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

    const dot = 0.8 + disc / 250;
    particles = particles.map((old) => {
      const p = old.age > old.life ? emit(0) : old;
      p.age += step;
      if (p.age < 0) return p;
      // Quick off the rim, then easing into orbit drifting in and out.
      const settle = 1 - Math.exp(-p.age * 2.4);
      const radius =
        disc *
        (0.92 +
          (p.orbit - 0.92) * settle +
          0.06 * settle * Math.sin(p.age * 2 + p.orbit * 40) +
          drift);
      p.angle += (1.6 / p.orbit ** 3) * step;

      const fade = Math.min(1, p.age * 2, (p.life - p.age) * 1.2);
      const flicker =
        0.75 + 0.25 * Math.sin(p.age * 11 + p.orbit * 90) * Math.sin(p.age * 6.3 + p.orbit * 50);
      const alpha = Math.max(0, fade) * flicker * strength;
      // Burns down as it ages.
      const size = p.size * dot * (1 - (0.35 * p.age) / p.life);
      const x = Math.cos(p.angle) * radius;
      const y = Math.sin(p.angle) * radius;
      for (const [colour, spread, opacity] of [
        [p.colour.glow, 4, 0.12],
        [p.colour.glow, 2.2, 0.3],
        [p.colour.core, 1, 1],
      ] as const) {
        ctx.globalAlpha = alpha * opacity;
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.arc(x, y, size * spread, 0, Math.PI * 2);
        ctx.fill();
      }
      return p;
    });
  };
}
