<!--
  tallao — AsciiWake
  A turning 3D shape drawn in text glyphs (a cube, a torus or a sphere, lit from the upper
  left), with a glyph set to pick: classic (` .:-=+*#%@`), blocks, dots (braille) or binary.
  The pointer leaves a wake of glyphs that fades behind it, and a press sends out a ring.

    <AsciiWake shape="torus" glyphs="blocks" style="height: 20rem" />

  - Decorative: `aria-hidden`, not focusable, no text for assistive technology (the glyphs are
    drawn on a canvas, so they are not read either).
  - Canvas 2D with its own projection and a z-buffer per character cell. It draws nothing on the
    server (an empty sized box) and nothing when the browser gives no 2D canvas.
  - Size: it fills its width; the height is 18rem unless a class or style sets another.
  - Motion: it pauses off screen and in a hidden tab. Reduced motion draws one still frame and
    ignores the pointer. "calm" stops the turning; the wake and the ring, which answer the
    pointer, still move. Colours come from `--ta-accent` (the shape) and `--ta-accent-2` (the
    wake), read again when the theme changes.
-->
<script lang="ts" module>
  export type AsciiShape = "cube" | "torus" | "sphere";
  export type AsciiGlyphs = "classic" | "blocks" | "dots" | "binary";

  /** Glyph ramps from dark to bright; the first is the empty cell. */
  export const ASCII_RAMPS: Record<AsciiGlyphs, string[]> = {
    classic: [..." .:-=+*#%@"],
    blocks: [..." ░▒▓█"],
    dots: [..." ⠁⠃⠇⡇⣇⣧⣷⣿"],
    binary: [..." 01"],
  };

  /** Surface samples of a unit shape: [x, y, z, nx, ny, nz, …]. */
  function samples(shape: AsciiShape): Float32Array {
    const out: number[] = [];
    if (shape === "cube") {
      const m = 26;
      const faces: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      for (const [nx, ny, nz] of faces) {
        for (let i = 0; i <= m; i++) {
          for (let j = 0; j <= m; j++) {
            const u = (i / m) * 1.3 - 0.65;
            const v = (j / m) * 1.3 - 0.65;
            const x = nx ? nx * 0.65 : u;
            const y = ny ? ny * 0.65 : nx ? u : v;
            const z = nz ? nz * 0.65 : v;
            out.push(x, y, z, nx, ny, nz);
          }
        }
      }
    } else if (shape === "torus") {
      const R = 0.62;
      const r = 0.28;
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * Math.PI * 2;
        for (let j = 0; j < 36; j++) {
          const b = (j / 36) * Math.PI * 2;
          const nx = Math.cos(a) * Math.cos(b);
          const ny = Math.sin(b);
          const nz = Math.sin(a) * Math.cos(b);
          out.push(Math.cos(a) * (R + r * Math.cos(b)), r * Math.sin(b), Math.sin(a) * (R + r * Math.cos(b)), nx, ny, nz);
        }
      }
    } else {
      const n = 2600;
      const golden = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < n; i++) {
        const y = 1 - (2 * (i + 0.5)) / n;
        const rr = Math.sqrt(1 - y * y);
        const x = Math.cos(golden * i) * rr;
        const z = Math.sin(golden * i) * rr;
        out.push(x * 0.8, y * 0.8, z * 0.8, x, y, z);
      }
    }
    return new Float32Array(out);
  }
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { canvasLoop, clamp, localPoint, rgba, type CanvasFrame, type CanvasLoop } from "$lib/internal/canvas3d";
  import { prefersReducedMotion } from "$lib/motion";
  import { cn } from "$lib/utils";

  interface Props {
    /** The shape that turns. Default "cube". */
    shape?: AsciiShape;
    /** The glyph set. Default "classic". */
    glyphs?: AsciiGlyphs;
    /** Glyph size in CSS pixels (12 or more). Default 14. */
    cell?: number;
    /** Turning speed, as a multiple of the default. Default 1. */
    speed?: number;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const { shape = "cube", glyphs = "classic", cell = 14, speed = 1, class: className = "", ...rest }: Props = $props();

  const surface = $derived(samples(shape));
  const ramp = $derived(ASCII_RAMPS[glyphs] ?? ASCII_RAMPS.classic);

  let root = $state<HTMLElement>();
  let canvas = $state<HTMLCanvasElement>();
  let live = $state(false);
  let loop: CanvasLoop | null = null;

  let angleA = 0.6;
  let angleB = 0.5;
  let cols = 0;
  let rows = 0;
  let lum = new Float32Array(0);
  let depth = new Float32Array(0);
  let wake = new Float32Array(0);
  let rings: { c: number; r: number; age: number }[] = [];
  let trail: [number, number] | null = null;
  let glyphTime = 0;

  /** Light from the upper left, toward the viewer. */
  const LIGHT = (() => {
    const v = [-0.45, 0.55, 0.7];
    const m = Math.hypot(v[0], v[1], v[2]);
    return v.map((x) => x / m);
  })();

  function draw(f: CanvasFrame): boolean {
    const { ctx, width: w, height: h, dt, colors, ambient } = f;
    const size = Math.max(12, cell);
    const cw = size * 0.62;
    const ch = size * 1.05;
    const c = Math.max(1, Math.floor(w / cw));
    const r = Math.max(1, Math.floor(h / ch));
    if (c !== cols || r !== rows) {
      cols = c;
      rows = r;
      lum = new Float32Array(c * r);
      depth = new Float32Array(c * r);
      wake = new Float32Array(c * r);
    }
    if (ambient) {
      angleA += dt * 0.55 * speed;
      angleB += dt * 0.35 * speed;
    }
    glyphTime += dt;

    // Project the shape into the cells with a z-buffer.
    lum.fill(0);
    depth.fill(0);
    const ox = (cols * cw) / 2;
    const oy = (rows * ch) / 2;
    const scale = Math.min(cols * cw, rows * ch) * 0.42;
    const K = 3.2;
    const ca = Math.cos(angleA);
    const sa = Math.sin(angleA);
    const cb = Math.cos(angleB);
    const sb = Math.sin(angleB);
    const rot = (x: number, y: number, z: number): [number, number, number] => {
      // About X by A, then about Y by B.
      const y1 = y * ca - z * sa;
      const z1 = y * sa + z * ca;
      return [x * cb + z1 * sb, y1, -x * sb + z1 * cb];
    };
    for (let i = 0; i < surface.length; i += 6) {
      const [nx, ny, nz] = rot(surface[i + 3], surface[i + 4], surface[i + 5]);
      if (nz < -0.15) continue;
      const [x, y, z] = rot(surface[i], surface[i + 1], surface[i + 2]);
      const ooz = 1 / (K - z);
      const col = Math.floor((ox + x * scale * K * ooz) / cw);
      const row = Math.floor((oy - y * scale * K * ooz) / ch);
      if (col < 0 || row < 0 || col >= cols || row >= rows) continue;
      const k = row * cols + col;
      if (ooz <= depth[k]) continue;
      depth[k] = ooz;
      lum[k] = Math.max(0.04, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
    }

    // The wake fades; rings grow.
    const fade = Math.exp(-2.4 * dt);
    let awake = false;
    for (let k = 0; k < wake.length; k++) {
      wake[k] *= fade;
      if (wake[k] > 0.03) awake = true;
    }
    for (const ring of rings) ring.age += dt;
    rings = rings.filter((ring) => ring.age < 1.4);

    ctx.clearRect(0, 0, w, h);
    ctx.font = `${size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textBaseline = "top";
    const shapeCells: number[][] = [[], [], [], [], []];
    const wakeCells: number[][] = [[], [], [], []];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const k = row * cols + col;
        let e = wake[k];
        for (const ring of rings) {
          const d = Math.hypot(col - ring.c, (row - ring.r) * (ch / cw));
          const band = Math.abs(d - ring.age * 30);
          if (band < 1.4) e = Math.max(e, (1 - band / 1.4) * (1 - ring.age / 1.4));
        }
        if (e > 0.06) wakeCells[Math.min(3, Math.floor(e * 4))].push(k);
        else if (lum[k] > 0) shapeCells[Math.min(4, Math.floor(clamp(lum[k], 0, 0.999) * 5))].push(k);
      }
    }
    const top = ramp.length - 1;
    shapeCells.forEach((list, b) => {
      if (!list.length) return;
      ctx.fillStyle = rgba(colors.accent, 0.35 + b * 0.16);
      for (const k of list) {
        const g = ramp[Math.max(1, Math.round(clamp(lum[k], 0, 1) * top))];
        ctx.fillText(g, (k % cols) * cw, Math.floor(k / cols) * ch);
      }
    });
    const tick = Math.floor(glyphTime * 10);
    wakeCells.forEach((list, b) => {
      if (!list.length) return;
      ctx.fillStyle = rgba(colors.accent2, 0.3 + b * 0.23);
      for (const k of list) {
        const g = ramp[1 + ((k * 7 + tick) % top)];
        ctx.fillText(g, (k % cols) * cw, Math.floor(k / cols) * ch);
      }
    });

    return awake || rings.length > 0;
  }

  /** Marks the cells along the pointer's path since the last move. */
  function stir(x: number, y: number) {
    if (!cols || !rows) return;
    const size = Math.max(12, cell);
    const cw = size * 0.62;
    const ch = size * 1.05;
    const col = x / cw;
    const row = y / ch;
    const [fc, fr] = trail ?? [col, row];
    const steps = Math.max(1, Math.ceil(Math.hypot(col - fc, row - fr)));
    for (let s = 1; s <= steps; s++) {
      const c = Math.round(fc + ((col - fc) * s) / steps);
      const r = Math.round(fr + ((row - fr) * s) / steps);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const cc = c + dc;
          const rr = r + dr;
          if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
          const k = rr * cols + cc;
          wake[k] = Math.max(wake[k], 1 - (Math.abs(dc) * 0.2 + Math.abs(dr) * 0.35));
        }
      }
    }
    trail = [col, row];
  }

  $effect(() => {
    if (!canvas || !root) return;
    const c = canvas;
    const box = root;
    const started = untrack(() => canvasLoop(c, box, draw));
    loop = started;
    live = started.ok;
    if (!started.ok) return () => (loop = null);
    const move = (e: PointerEvent) => {
      if (prefersReducedMotion()) return;
      const [x, y] = localPoint(box, e);
      stir(x, y);
      started.wake(1500);
    };
    const leave = () => (trail = null);
    const down = (e: PointerEvent) => {
      if (prefersReducedMotion()) return;
      const [x, y] = localPoint(box, e);
      const size = Math.max(12, cell);
      rings = [...rings.slice(-3), { c: x / (size * 0.62), r: y / (size * 1.05), age: 0 }];
      started.wake(1600);
    };
    box.addEventListener("pointermove", move, { passive: true });
    box.addEventListener("pointerleave", leave);
    box.addEventListener("pointerdown", down);
    return () => {
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerleave", leave);
      box.removeEventListener("pointerdown", down);
      started.stop();
      loop = null;
    };
  });

  $effect(() => {
    void [surface, ramp, cell, speed];
    untrack(() => loop?.redraw());
  });
</script>

<div bind:this={root} class={cn("ta-ascii", className)} aria-hidden="true" data-shape={shape} data-glyphs={glyphs} data-live={live ? "" : undefined} {...rest}>
  <canvas bind:this={canvas} class="ta-ascii-canvas"></canvas>
</div>

<style>
  .ta-ascii {
    position: relative;
    width: 100%;
    height: 18rem;
    overflow: hidden;
  }

  .ta-ascii-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
</style>
