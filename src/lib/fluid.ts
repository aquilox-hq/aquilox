/**
 * Makes a picture stir like a quiet "voice orb" while its link is hovered or focused: it softens,
 * sways and breathes under a shimmer of film grain, then settles back.
 * The picture also bends around the pointer, and `--lean-x` / `--lean-y` on the link let the logo
 * lean towards it.
 * A canvas over the image draws this with a small WebGL shader. The effect grows from zero, so
 * the first and last frames match the still image underneath.
 * Without WebGL the canvas stays empty and the image simply shows.
 */

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 point;
void main() {
  point = corner * 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

// `point` runs from -0.5 to 0.5; `crop` maps it to the part of the image CSS shows.
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 point;
out vec4 colour;
uniform sampler2D image;
uniform vec2 crop;
uniform float time;
uniform float strength;
uniform vec2 pointer;
uniform float reach;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// Smooth noise from 0 to 1.
float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(hash(cell), hash(cell + vec2(1, 0)), f.x),
    mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x),
    f.y
  );
}
float clouds(vec2 p) {
  return noise(p) * 0.85 + noise(p * 2.0 + 7.3) * 0.15;
}
mat2 turn(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}

void main() {
  float radius = length(point) * 2.0;
  float slow = time * 0.4;
  // Rises and falls unevenly, like a quiet voice.
  float voice = 0.5 + 0.3 * sin(time * 1.1) + 0.2 * sin(time * 1.9 + 1.0);

  // Sway around the centre, then fold the clouds into themselves.
  vec2 p = turn(0.35 * sin(slow) + (1.0 - radius) * 0.6) * point * 1.8;
  vec2 fold = vec2(clouds(p + slow * 0.35), clouds(p + vec2(5.2, 1.3) - slow * 0.3)) - 0.5;
  vec2 wisp = vec2(
    clouds(p + fold * 1.5 + vec2(1.7, 9.2) + slow * 0.25),
    clouds(p + fold * 1.5 + vec2(8.3, 2.8) - slow * 0.2)
  ) - 0.5;

  // The picture, gently bent, with a little of its own blurred colour melted in.
  // It swells gently under the pointer.
  vec2 away = point - pointer;
  vec2 swell = away * exp(-dot(away, away) * 12.0) * 0.45 * reach;
  vec2 bent = 0.5 + (point - swell + wisp * 0.35 * strength) * crop;
  vec3 soft = textureLod(image, bent, 5.0).rgb;
  colour = vec4(mix(texture(image, bent).rgb, soft, 0.45 * strength), 1.0);
  // Faint mist that breathes with the voice.
  colour.rgb += smoothstep(0.0, 0.4, wisp.x + fold.y * 0.6) * (0.03 + 0.05 * voice) * strength;
  // Film grain, redrawn 12 times a second.
  float grain = hash(gl_FragCoord.xy + floor(time * 12.0) * 17.0) - 0.5;
  colour.rgb += grain * 0.14 * strength;
}`;

/** Compiles the shader and uploads the image. Null when WebGL 2 is unavailable. */
function createPainter(canvas: HTMLCanvasElement, img: HTMLImageElement) {
  const gl = canvas.getContext('webgl2');
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // Two triangles covering the canvas.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);

  // The image is a square, object-cover box, larger than the canvas and centred on it.
  const zoom = canvas.clientWidth / img.clientWidth;
  const ratio = img.naturalWidth / img.naturalHeight;
  gl.uniform2f(
    gl.getUniformLocation(program, 'crop'),
    zoom / Math.max(ratio, 1),
    zoom * Math.min(ratio, 1),
  );
  const time = gl.getUniformLocation(program, 'time');
  const strength = gl.getUniformLocation(program, 'strength');
  const pointer = gl.getUniformLocation(program, 'pointer');
  const reach = gl.getUniformLocation(program, 'reach');

  return (t: number, s: number, x: number, y: number, r: number) => {
    const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
    if (canvas.width !== size) {
      canvas.width = canvas.height = size;
      gl.viewport(0, 0, size, size);
    }
    gl.uniform1f(time, t);
    gl.uniform1f(strength, s);
    gl.uniform2f(pointer, x, y);
    gl.uniform1f(reach, r);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

/**
 * Sets up `link` so the image under `canvas` flows on hover and keyboard focus.
 * `onFrame` runs with each frame, for effects that share the loop.
 */
export function flowOnHover(
  link: HTMLElement,
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  onFrame?: (step: number, strength: number) => void,
): void {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let paint: ReturnType<typeof createPainter> | undefined;
  let running = false;
  let last = 0;
  let time = 0;
  let strength = 0;
  // How much the pointer pulls, where it is, and the smoothed point that follows it (-0.5 to 0.5).
  let reach = 0;
  let target = { x: 0, y: 0 };
  let pointer = { x: 0, y: 0 };

  const frame = (now: number) => {
    // The first frame's timestamp can be earlier than `last`, so never step backwards.
    const step = Math.min(Math.max(now - last, 0) / 1000, 0.05);
    last = now;
    const still = reducedMotion.matches;
    const hovered = link.matches(':hover') && !still;
    const active = hovered || (link.matches(':focus-visible') && !still);
    // Quick to respond, slow to settle.
    const ease = (from: number, to: number) =>
      from + (to - from) * (1 - Math.exp(-step * (to > from ? 7 : 4)));
    time += step;
    strength = ease(strength, active ? 1 : 0);
    reach = ease(reach, hovered ? 1 : 0);
    const follow = 1 - Math.exp(-step * 7);
    pointer.x += (target.x - pointer.x) * follow;
    pointer.y += (target.y - pointer.y) * follow;
    running = active || strength > 0.002 || reach > 0.002;
    if (!running) strength = reach = 0;

    paint?.(time, strength, pointer.x, pointer.y, reach);
    onFrame?.(step, strength);
    const lean = canvas.clientWidth * 0.06 * reach;
    link.style.setProperty('--lean-x', `${(pointer.x * lean).toFixed(2)}px`);
    link.style.setProperty('--lean-y', `${(-pointer.y * lean).toFixed(2)}px`);
    if (running) requestAnimationFrame(frame);
  };

  const start = () => {
    if (running || reducedMotion.matches || !img.complete || !img.naturalWidth) return;
    // Set up on first use, so visitors who never hover pay nothing.
    if (paint === undefined) paint = createPainter(canvas, img);
    if (!paint) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };

  const track = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = 0.5 - (e.clientY - box.top) / box.height;
    // Over the label the pointer is outside the circle: keep it on the rim.
    const inside = Math.min(1, 0.5 / Math.hypot(x, y));
    target = { x: x * inside, y: y * inside };
  };

  // A tap follows the link, so touch leaves the picture still.
  link.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch') return;
    track(e);
    if (reach === 0) pointer = { ...target };
    start();
  });
  link.addEventListener('pointermove', track);
  link.addEventListener('focus', () => link.matches(':focus-visible') && start());
}
