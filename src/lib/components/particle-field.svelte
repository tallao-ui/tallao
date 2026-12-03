<!--
  tallao — ParticleField
  A background of dots that scatter from the pointer and spring back. With `shape` the dots
  gather into a figure and morph between figures: a turning sphere, a turning ring, a grid, or
  the letters of `text` (sampled from an offscreen canvas). A press sends a shockwave.

    <section style="position: relative">
      <ParticleField shape="text" text="KTG" />
      <h1>…</h1>
    </section>

  - It fills its parent (absolutely positioned, `inset: 0`): give the parent `position:
    relative`. It listens to the pointer on the parent, so content placed above it keeps its
    clicks and the field still reacts.
  - Decorative: `aria-hidden` and no pointer events of its own. It draws nothing on the server
    (an empty box) and nothing when the browser gives no 2D canvas.
  - Motion: it pauses off screen and in a hidden tab. Reduced motion draws one still frame of
    the figure and ignores the pointer. "calm" stops the drift and the turning; scattering,
    springing back, morphing and the shockwave, which answer someone, still move. Colours come
    from `--ta-accent` and `--ta-accent-2`, read again when the theme changes.
-->
<script lang="ts" module>
  export type ParticleShape = "none" | "sphere" | "ring" | "grid" | "text";
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { DEG, canvasLoop, clamp, fibonacciSphere, generator, localPoint, rgba, rotate, type CanvasFrame, type CanvasLoop } from "$lib/internal/canvas3d";
  import { prefersReducedMotion } from "$lib/motion";
  import { cn } from "$lib/utils";

  interface Props {
    /** The figure the dots gather into. Default "none" (scattered). */
    shape?: ParticleShape;
    /** The text drawn with `shape="text"`. */
    text?: string;
    /** How many dots. Default: from the area (about one per 700 px², 120 to 1400). */
    count?: number;
    /** Reach of the pointer in CSS pixels. Default 90. */
    radius?: number;
    /** Side of each dot in CSS pixels. Default 1.8. */
    dotSize?: number;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const { shape = "none", text = "", count, radius = 90, dotSize = 1.8, class: className = "", ...rest }: Props = $props();

  let root = $state<HTMLElement>();
  let canvas = $state<HTMLCanvasElement>();
  let live = $state(false);
  let loop: CanvasLoop | null = null;

  // Particle state (plain arrays: it changes every frame).
  let n = 0;
  let px = new Float32Array(0);
  let py = new Float32Array(0);
  let vx = new Float32Array(0);
  let vy = new Float32Array(0);
  let hx = new Float32Array(0);
  let hy = new Float32Array(0);
  let hz = new Float32Array(0);
  let seed = new Float32Array(0);
  let placed = false;
  let lastW = 0;
  let lastH = 0;
  let turn = 0;
  let drift = 0;
  let pointer: [number, number] | null = null;
  let waves: { x: number; y: number; age: number }[] = [];
  let textCache: { key: string; pts: Float32Array } | null = null;
  let lattice: Float32Array | null = null;

  function allocate(size: number) {
    n = size;
    px = new Float32Array(n);
    py = new Float32Array(n);
    vx = new Float32Array(n);
    vy = new Float32Array(n);
    hx = new Float32Array(n);
    hy = new Float32Array(n);
    hz = new Float32Array(n).fill(1);
    seed = new Float32Array(n);
    const rand = generator(n * 7919 + 13);
    for (let i = 0; i < n; i++) seed[i] = rand();
    placed = false;
  }

  /** Filled pixels of `text` drawn to fit w × h, as [x, y, …] (cached per size and text). */
  function textPoints(w: number, h: number): Float32Array | null {
    const key = `${w}x${h}:${text}`;
    if (textCache?.key === key) return textCache.pts;
    if (!text.trim() || typeof document === "undefined") return null;
    const off = document.createElement("canvas");
    off.width = Math.max(1, Math.round(w));
    off.height = Math.max(1, Math.round(h));
    let g: CanvasRenderingContext2D | null = null;
    try {
      g = off.getContext("2d", { willReadFrequently: true });
    } catch {
      g = null;
    }
    if (!g) return null;
    const font = clamp(Math.min(h * 0.55, (w * 1.5) / Math.max(1, text.length)), 12, 400);
    g.font = `700 ${font}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#fff";
    g.fillText(text, off.width / 2, off.height / 2);
    let data: Uint8ClampedArray;
    try {
      data = g.getImageData(0, 0, off.width, off.height).data;
    } catch {
      return null;
    }
    const step = Math.max(2, Math.round(font / 28));
    const out: number[] = [];
    for (let y = 0; y < off.height; y += step) for (let x = 0; x < off.width; x += step) if (data[(y * off.width + x) * 4 + 3] > 128) out.push(x, y);
    const pts = new Float32Array(out);
    textCache = { key, pts };
    return pts.length ? pts : null;
  }

  /** Writes each dot's home (hx, hy) and depth (hz, 0 back to 1 front) for this frame. */
  function homes(w: number, h: number, kind: ParticleShape) {
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.34;
    if (kind === "text") {
      const pts = textPoints(w, h);
      if (pts) {
        const m = pts.length / 2;
        for (let i = 0; i < n; i++) {
          const j = Math.floor((i / n) * m) % m;
          hx[i] = pts[j * 2] + (seed[i] - 0.5) * 1.5;
          hy[i] = pts[j * 2 + 1] + (seed[(i + 1) % n] - 0.5) * 1.5;
          hz[i] = 1;
        }
        return;
      }
      kind = "grid";
    }
    if (kind === "sphere") {
      if (!lattice || lattice.length !== n * 3) lattice = fibonacciSphere(n);
      const s = lattice;
      for (let i = 0; i < n; i++) {
        const [x, y, z] = rotate(s[i * 3], s[i * 3 + 1], s[i * 3 + 2], turn, 0.35);
        const persp = 3 / (3 - z);
        hx[i] = cx + x * R * persp;
        hy[i] = cy - y * R * persp;
        hz[i] = (z + 1) / 2;
      }
    } else if (kind === "ring") {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 * 7;
        const b = seed[i] * Math.PI * 2;
        const tube = 0.18;
        const x0 = Math.cos(a / 7) * (1 + tube * Math.cos(b));
        const z0 = Math.sin(a / 7) * (1 + tube * Math.cos(b));
        const y0 = tube * Math.sin(b);
        const [x, y, z] = rotate(x0, y0, z0, turn, 62 * DEG);
        const persp = 3 / (3 - z);
        hx[i] = cx + x * R * 1.15 * persp;
        hy[i] = cy - y * R * 1.15 * persp;
        hz[i] = (z / 1.2 + 1) / 2;
      }
    } else if (kind === "grid") {
      const cols = Math.max(1, Math.round(Math.sqrt((n * w) / Math.max(1, h))));
      const rows = Math.ceil(n / cols);
      const gx = w / (cols + 1);
      const gy = h / (rows + 1);
      for (let i = 0; i < n; i++) {
        hx[i] = gx * ((i % cols) + 1);
        hy[i] = gy * (Math.floor(i / cols) + 1);
        hz[i] = 0.7;
      }
    } else {
      for (let i = 0; i < n; i++) {
        const sx = seed[i];
        const sy = seed[(i * 31 + 7) % n];
        hx[i] = sx * w + Math.sin(drift * 0.3 + sx * 40) * 10;
        hy[i] = sy * h + Math.cos(drift * 0.27 + sy * 40) * 10;
        hz[i] = 0.35 + 0.65 * seed[(i * 17 + 3) % n];
      }
    }
  }

  function draw(f: CanvasFrame): boolean {
    const { ctx, width: w, height: h, dt, colors, ambient, level } = f;
    const want = count ?? Math.round(clamp((w * h) / 700, 120, 1400));
    if (want !== n) allocate(Math.max(1, Math.round(want)));
    if (w !== lastW || h !== lastH) {
      textCache = null;
      lastW = w;
      lastH = h;
    }
    if (ambient) {
      turn += dt * 0.35;
      drift += dt;
    }
    homes(w, h, shape);
    const still = level === "reduce";
    if (!placed || still) {
      px.set(hx);
      py.set(hy);
      vx.fill(0);
      vy.fill(0);
      placed = true;
    }

    // Physics: a damped spring to home, a push away from the pointer, the shockwaves.
    let fastest = 0;
    if (dt > 0) {
      const k = 30;
      const damp = 7.5;
      const reach = Math.max(1, radius);
      for (const wv of waves) wv.age += dt;
      waves = waves.filter((wv) => wv.age < 1.3);
      for (let i = 0; i < n; i++) {
        let ax = (hx[i] - px[i]) * k - vx[i] * damp;
        let ay = (hy[i] - py[i]) * k - vy[i] * damp;
        if (pointer) {
          const dx = px[i] - pointer[0];
          const dy = py[i] - pointer[1];
          const d = Math.hypot(dx, dy);
          if (d < reach && d > 0.01) {
            const push = (1 - d / reach) ** 2 * 5200;
            ax += (dx / d) * push;
            ay += (dy / d) * push;
          }
        }
        for (const wv of waves) {
          const dx = px[i] - wv.x;
          const dy = py[i] - wv.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const band = Math.abs(d - wv.age * 620);
          if (band < 46) {
            const push = (1 - band / 46) * (1 - wv.age / 1.3) * 9000;
            ax += (dx / d) * push;
            ay += (dy / d) * push;
          }
        }
        vx[i] += ax * dt;
        vy[i] += ay * dt;
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
        const sp = Math.abs(vx[i]) + Math.abs(vy[i]);
        if (sp > fastest) fastest = sp;
      }
    }

    ctx.clearRect(0, 0, w, h);
    for (const wv of waves) {
      ctx.strokeStyle = rgba(colors.accent2, 0.5 * (1 - wv.age / 1.3));
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(wv.x, wv.y, wv.age * 620, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Three depth levels × slow / fast: six fills.
    const paths: number[][] = [[], [], [], [], [], []];
    for (let i = 0; i < n; i++) {
      const fast = Math.abs(vx[i]) + Math.abs(vy[i]) > 160 ? 3 : 0;
      paths[fast + Math.min(2, Math.floor(hz[i] * 3))].push(i);
    }
    const s = Math.max(0.5, dotSize);
    paths.forEach((list, b) => {
      if (!list.length) return;
      const depth = ((b % 3) + 0.5) / 3;
      ctx.fillStyle = rgba(b >= 3 ? colors.accent2 : colors.accent, 0.25 + depth * 0.6);
      ctx.beginPath();
      for (const i of list) {
        const size = s * (0.6 + depth * 0.7);
        ctx.rect(px[i] - size / 2, py[i] - size / 2, size, size);
      }
      ctx.fill();
    });

    return waves.length > 0 || fastest > 4;
  }

  $effect(() => {
    if (!canvas || !root) return;
    const c = canvas;
    const box = root;
    const started = untrack(() => canvasLoop(c, box, draw));
    loop = started;
    live = started.ok;
    const host = box.parentElement;
    if (!started.ok || !host) return () => (loop = null);
    const move = (e: PointerEvent) => {
      if (prefersReducedMotion()) return;
      pointer = localPoint(box, e);
      started.wake(1200);
    };
    const leave = () => {
      pointer = null;
      started.wake(1200);
    };
    const down = (e: PointerEvent) => {
      if (prefersReducedMotion()) return;
      const [x, y] = localPoint(box, e);
      waves = [...waves.slice(-3), { x, y, age: 0 }];
      started.wake(1600);
    };
    host.addEventListener("pointermove", move, { passive: true });
    host.addEventListener("pointerleave", leave);
    host.addEventListener("pointerdown", down);
    return () => {
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("pointerdown", down);
      started.stop();
      loop = null;
    };
  });

  // A new figure, text or count: morph to it (frames run while the dots travel).
  $effect(() => {
    void [shape, text, count, dotSize];
    untrack(() => {
      textCache = null;
      loop?.wake(2500);
      loop?.redraw();
    });
  });
</script>

<div bind:this={root} class={cn("ta-particles", className)} aria-hidden="true" data-shape={shape} data-live={live ? "" : undefined} {...rest}>
  <canvas bind:this={canvas} class="ta-particles-canvas"></canvas>
</div>

<style>
  .ta-particles {
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .ta-particles-canvas {
    width: 100%;
    height: 100%;
    display: block;
  }
</style>
