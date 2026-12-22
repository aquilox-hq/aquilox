/**
 * Holds the hero orbs loosely in place, each on a spring. They float a little at rest, and an active
 * orb's force field draws the others in and swings them around it, following the pointer. The lines
 * stay attached.
 * Each disc's outline also shifts a little, like a ball of liquid, and bulges towards the pointer or
 * the pull; what is inside keeps its shape.
 * Driven by the loop in ambient.ts, so it shares its pauses. Without it the picture is still.
 */
import type { Field } from './ambient';

/** How far an orb floats, and how far the field pulls its nearest neighbour, in drawing units. */
const FLOAT = 4;
const PULL = 22;
/** How far pulled orbs swing sideways, as a share of the pull. */
const SWING = 0.6;
/** How far the hovered orb follows the pointer. */
const LEAN = 5;
/** How far the outline strays from a circle, in % of the disc: at rest, and more when hovered. */
const RIPPLE = 1.8;
const RIPPLE_HOVER = 1.4;
/** How far it bulges towards the pointer, in the same unit. */
const BULGE = 5;

/**
 * `lines` join the orbs named by index in `data-bond="from to"`, in a drawing `size` units wide.
 * Each orb gets `--pull-x` / `--pull-y`, which its layers use to move together, and `--outline`,
 * the disc's border radius.
 */
export function createTethers(
  fields: Field[],
  lines: SVGLineElement[],
  picture: HTMLElement,
  size: number,
) {
  const bodies = fields.map((field, i) => ({
    field,
    phase: i * 2.1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    /** Where the outline is in its slow change; it runs faster while hovered. */
    flow: i * 1.7,
    // Which way the outline bulges, -1 to 1 across and down, and how fast that is changing.
    bulgeX: 0,
    bulgeY: 0,
    vBulgeX: 0,
    vBulgeY: 0,
  }));
  const ends = lines.flatMap((line) => {
    const [from = -1, to = -1] = (line.dataset.bond ?? '').split(' ').map(Number);
    const a = bodies[from];
    const b = bodies[to];
    return a && b ? [{ line, a, b }] : [];
  });
  let time = 0;

  return (step: number, active: Field | undefined): void => {
    time += step;
    const unit = size / picture.clientWidth;
    const place = ({ orb }: Field) => {
      const radius = (orb.offsetWidth / 2) * unit;
      return { x: orb.offsetLeft * unit + radius, y: orb.offsetTop * unit + radius, radius };
    };
    const centre = active && place(active);
    // Gravity comes from under the pointer, so moving it swings the others around.
    const source = active &&
      centre && {
        x: centre.x + active.x * centre.radius,
        y: centre.y + active.y * centre.radius,
      };

    for (const body of bodies) {
      const { field, phase } = body;
      const home = place(field);
      // The hovered orb stops floating, so it never slips from under the pointer; the others calm.
      const float = FLOAT * (1 - field.strength) * (1 - 0.5 * (active?.strength ?? 0));
      let targetX = float * Math.sin(time * 0.6 + phase);
      let targetY = float * Math.sin(time * 0.8 + phase * 1.6);
      let bulgeX = field.x;
      let bulgeY = field.y;
      // The hovered orb leans a little after the pointer.
      targetX += field.x * LEAN;
      targetY += field.y * LEAN;
      if (active && centre && source && field !== active) {
        const dx = source.x - home.x;
        const dy = source.y - home.y;
        const distance = Math.hypot(dx, dy) || 1;
        const gap = Math.max(
          0,
          Math.hypot(centre.x - home.x, centre.y - home.y) - centre.radius - home.radius,
        );
        // Weaker further away, and on the heavier, larger orbs.
        const weight = Math.min(1, 75 / home.radius);
        const pull = PULL * active.strength * weight * Math.exp(-gap / 220);
        // In towards the source and sideways around it: together a small, slow orbit.
        const turn = time * 1.1 + phase;
        const inward = pull * (0.75 + 0.25 * Math.cos(turn));
        const around = pull * (0.15 + SWING * Math.sin(turn));
        const pullX = (dx * inward + dy * around) / distance;
        const pullY = (dy * inward - dx * around) / distance;
        targetX += pullX;
        targetY += pullY;
        bulgeX += (pullX * 0.5) / PULL;
        bulgeY += (pullY * 0.5) / PULL;
      }
      // A loose spring: it overshoots a little before settling.
      body.vx += ((targetX - body.x) * 30 - body.vx * 5) * step;
      body.vy += ((targetY - body.y) * 30 - body.vy * 5) * step;
      body.x += body.vx * step;
      body.y += body.vy * step;

      // Loose enough to wobble when the pointer moves quickly.
      body.vBulgeX += ((bulgeX - body.bulgeX) * 90 - body.vBulgeX * 6) * step;
      body.vBulgeY += ((bulgeY - body.bulgeY) * 90 - body.vBulgeY * 6) * step;
      body.bulgeX += body.vBulgeX * step;
      body.bulgeY += body.vBulgeY * step;
      // Moving a side's meeting point towards the pointer fills out the corner beyond it. The
      // sides nearest the pointer move most.
      const { bulgeX: bx, bulgeY: by } = body;
      const bulge = [bx * (1 - by), bx * (1 + by), by * (1 - bx), by * (1 + bx)];
      body.flow += step * (0.8 + 0.7 * field.strength);
      const ripple = RIPPLE + RIPPLE_HOVER * field.strength;
      // Where the curves meet on each side: 50% all round is a circle. Each side has its own speed,
      // so the shape doesn't visibly repeat.
      const [top, bottom, left, right] = [0.9, 1.1, 0.7, 1.3].map(
        (speed, side) =>
          50 + ripple * Math.sin(body.flow * speed + side * 1.9) + BULGE * (bulge[side] ?? 0),
      ) as [number, number, number, number];
      const across = [top, 100 - top, 100 - bottom, bottom];
      const down = [left, right, 100 - right, 100 - left];
      const percent = (radii: number[]) => radii.map((n) => `${n.toFixed(2)}%`).join(' ');
      field.orb.style.setProperty('--outline', `${percent(across)} / ${percent(down)}`);
      field.orb.style.setProperty('--pull-x', `${(body.x / unit).toFixed(2)}px`);
      field.orb.style.setProperty('--pull-y', `${(body.y / unit).toFixed(2)}px`);
    }

    for (const { line, a, b } of ends) {
      const from = place(a.field);
      const to = place(b.field);
      line.setAttribute('x1', (from.x + a.x).toFixed(2));
      line.setAttribute('y1', (from.y + a.y).toFixed(2));
      line.setAttribute('x2', (to.x + b.x).toFixed(2));
      line.setAttribute('y2', (to.y + b.y).toFixed(2));
    }
  };
}
