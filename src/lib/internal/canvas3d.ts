/**
 * tallao — what the canvas 3D effects share (DotGlobe, ThinkingOrb, ParticleField, AsciiWake,
 * Metaballs)
 *
 * Canvas 2D only, with a small 3D projection of our own: no WebGL, no three.js.
 *
 * `canvasLoop()` owns the life of one canvas so every effect keeps the same rules:
 * - it only starts in the browser (call it from `$effect`), and does nothing when
 *   `getContext("2d")` gives null (jsdom, a blocked canvas): `ok` is false and the caller keeps
 *   its static fallback;
 * - the backing store follows the box size with devicePixelRatio capped at 2;
 * - it pauses off screen (IntersectionObserver) and while the tab is hidden;
 * - the motion level (`$lib/motion`): "reduce" draws one still frame (again on resize and theme
 *   change), "calm" runs frames only while the effect answers the pointer (`wake()`, or a draw
 *   that returns true because it is still settling), "full" runs the ambient loop;
 * - token colours (`--ta-accent`, `--ta-accent-2`, `--ta-text-dim`, `--ta-text`) are read from
 *   the computed style of the canvas at start and again when the theme changes (an attribute on
 *   <html>, or the system colour scheme), so ThemeScope and light/dark both apply.
 */
import { motionLevel, type MotionLevel } from "$lib/motion";

export type RGB = [number, number, number];

export interface TokenColors {
  accent: RGB;
  accent2: RGB;
  dim: RGB;
  text: RGB;
}

const FALLBACK: TokenColors = { accent: [168, 85, 247], accent2: [255, 45, 111], dim: [161, 161, 170], text: [250, 250, 250] };

/** "168 85 247" or "168, 85, 247" → [168, 85, 247]; anything else → the fallback. */
export function parseTriplet(value: string, fallback: RGB): RGB {
  const parts = value.trim().split(/[\s,]+/).map(Number);
  return parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n)) ? [parts[0], parts[1], parts[2]] : fallback;
}

/** The token colours as the element sees them (a ThemeScope above it included). */
export function readColors(el: Element): TokenColors {
  if (typeof getComputedStyle !== "function") return FALLBACK;
  const style = getComputedStyle(el);
  const get = (name: string, fallback: RGB) => parseTriplet(style.getPropertyValue(name) || "", fallback);
  return {
    accent: get("--ta-accent", FALLBACK.accent),
    accent2: get("--ta-accent-2", FALLBACK.accent2),
    dim: get("--ta-text-dim", FALLBACK.dim),
    text: get("--ta-text", FALLBACK.text),
  };
}

/** A canvas colour string. */
export const rgba = (c: RGB, alpha = 1) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;

/** Linear blend of two colours (t = 0 gives a). */
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const DEG = Math.PI / 180;

/** Rotates (x, y, z) about the Y axis by `yaw`, then about the X axis by `pitch` (radians). */
export function rotate(x: number, y: number, z: number, yaw: number, pitch: number): [number, number, number] {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
}

/** `n` points spread evenly over the unit sphere (a Fibonacci lattice), as [x, y, z, …]. */
export function fibonacciSphere(n: number): Float32Array {
  const out = new Float32Array(n * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = golden * i;
    out[i * 3] = Math.cos(a) * r;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = Math.sin(a) * r;
  }
  return out;
}

/** Latitude and longitude in degrees → a unit vector (y up, longitude 0 facing +z). */
export function latLonToVec(lat: number, lon: number): [number, number, number] {
  const phi = lat * DEG;
  const lambda = lon * DEG;
  return [Math.cos(phi) * Math.sin(lambda), Math.sin(phi), Math.cos(phi) * Math.cos(lambda)];
}

/** Mulberry32: a tiny deterministic generator (no Math.random, the same every run). */
export function generator(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CanvasFrame {
  ctx: CanvasRenderingContext2D;
  /** Size in CSS pixels. */
  width: number;
  height: number;
  /** The devicePixelRatio in use (capped at 2). */
  dpr: number;
  /** Seconds of animation so far; it does not advance under "reduce". */
  time: number;
  /** Seconds since the last frame (0 on a still frame). */
  dt: number;
  colors: TokenColors;
  level: MotionLevel;
  /** True when ambient motion may run ("full"). */
  ambient: boolean;
}

export interface CanvasLoop {
  /** False when the canvas has no 2D context: nothing is drawn. */
  readonly ok: boolean;
  /** Run frames for `ms` even without ambient motion (a response to the pointer). */
  wake(ms?: number): void;
  /** Draw again now (data or props changed). */
  redraw(): void;
  stop(): void;
}

const NOOP: CanvasLoop = { ok: false, wake() {}, redraw() {}, stop() {} };

/**
 * Starts the frame loop of `canvas`, sized to `box`. `draw` paints one frame and returns true
 * while it still needs frames to settle (inertia, a spring, a ripple), so the loop keeps going
 * under "calm" until the response is over.
 */
export function canvasLoop(canvas: HTMLCanvasElement, box: HTMLElement, draw: (frame: CanvasFrame) => boolean | void): CanvasLoop {
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    ctx = null;
  }
  if (!ctx || typeof window === "undefined") return NOOP;
  const context = ctx;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let time = 0;
  let last = 0;
  let raf = 0;
  let visible = true;
  let hidden = typeof document !== "undefined" && document.hidden === true;
  let wakeUntil = 0;
  let settling = false;
  let stopped = false;
  let colors = readColors(canvas);

  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const raf_ = (fn: FrameRequestCallback) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(fn) : (setTimeout(() => fn(now()), 16) as unknown as number));
  const cancel = (id: number) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id));

  function size() {
    const rect = box.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width || box.clientWidth || 0));
    height = Math.max(1, Math.round(rect.height || box.clientHeight || 0));
    dpr = Math.min(2, Math.max(1, (typeof devicePixelRatio === "number" && devicePixelRatio) || 1));
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  }

  function render(dt: number) {
    const level = motionLevel();
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    try {
      settling = draw({ ctx: context, width, height, dpr, time, dt: level === "reduce" ? 0 : dt, colors, level, ambient: level === "full" }) === true;
    } catch {
      settling = false;
    }
  }

  function wants(): boolean {
    if (stopped || !visible || hidden) return false;
    const level = motionLevel();
    if (level === "reduce") return false;
    return level === "full" || settling || now() < wakeUntil;
  }

  function tick(t: number) {
    raf = 0;
    if (stopped) return;
    const dt = last ? Math.min(0.05, Math.max(0, (t - last) / 1000)) : 0;
    last = t;
    if (motionLevel() !== "reduce") time += dt;
    render(dt);
    if (wants()) raf = raf_(tick);
    else last = 0;
  }

  function schedule() {
    if (!raf && wants()) raf = raf_(tick);
  }

  function redraw() {
    if (stopped || raf) return;
    render(0);
    schedule();
  }

  const onTheme = () => {
    colors = readColors(canvas);
    redraw();
    schedule();
  };
  const onVisibility = () => {
    hidden = document.hidden === true;
    schedule();
  };

  const resize = typeof ResizeObserver === "function" ? new ResizeObserver(() => (size(), redraw())) : null;
  resize?.observe(box);
  const io =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => {
          visible = entries.some((e) => e.isIntersecting);
          schedule();
        })
      : null;
  io?.observe(box);
  document.addEventListener("visibilitychange", onVisibility);
  const attrs = typeof MutationObserver === "function" ? new MutationObserver(onTheme) : null;
  attrs?.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tallao-motion", "data-tallao-theme", "class", "style"] });
  const queries = typeof matchMedia === "function" ? [matchMedia("(prefers-reduced-motion: reduce)"), matchMedia("(prefers-color-scheme: dark)")] : [];
  for (const q of queries) q?.addEventListener?.("change", onTheme);

  size();
  render(0);
  schedule();

  return {
    ok: true,
    wake(ms = 1200) {
      wakeUntil = Math.max(wakeUntil, now() + ms);
      schedule();
    },
    redraw,
    stop() {
      stopped = true;
      if (raf) cancel(raf);
      raf = 0;
      resize?.disconnect();
      io?.disconnect();
      attrs?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      for (const q of queries) q?.removeEventListener?.("change", onTheme);
    },
  };
}

/** Pointer position relative to an element, in CSS pixels. */
export function localPoint(el: Element, e: { clientX: number; clientY: number }): [number, number] {
  const r = el.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
