<!--
  tallao — Metaballs
  Blobs that drift, merge and part, filled with a gradient from `--ta-accent` to
  `--ta-accent-2`. A loader (`loading`) or a decoration.

    <Metaballs loading />                       a loader named "Loading"
    <Metaballs count={6} style="width: 12rem; height: 12rem" />   decoration

  - With `loading` it is `role="status"` with its `label` (default "Loading") as visually hidden
    text, so the wait is announced; without it, it is decoration (`aria-hidden`).
  - Canvas 2D: the field of the blobs is sampled on a coarse grid and its contour traced with
    marching squares (cheap, no blur). On the server, and with no 2D canvas, an SVG stands in:
    three circles merged by a blur and an alpha contrast filter.
  - Motion: it pauses off screen and in a hidden tab. Reduced motion draws one still frame. A
    loader keeps moving under "calm" (it answers a wait, like a spinner); a decoration stands
    still there. Colours are read again when the theme changes.
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { useLabels } from "$lib/i18n";
  import { canvasLoop, clamp, generator, rgba, type CanvasFrame, type CanvasLoop } from "$lib/internal/canvas3d";
  import { cn } from "$lib/utils";

  interface Props {
    /** A loader: `role="status"` with `label`. Default false (decoration). */
    loading?: boolean;
    /** What the loader announces (default: the "loading" label). */
    label?: string;
    /** How many blobs, 2 to 8. Default 5. */
    count?: number;
    /** Speed as a multiple of the default. Default 1. */
    speed?: number;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const { loading = false, label, count = 5, speed = 1, class: className = "", ...rest }: Props = $props();

  const L = useLabels();
  const id = $props.id();

  /** Each blob's path: radius and the frequencies and phases of a Lissajous figure. */
  const blobs = $derived.by(() => {
    const rand = generator(97);
    return Array.from({ length: clamp(Math.round(count), 2, 8) }, () => ({
      r: 0.13 + rand() * 0.07,
      fx: 0.5 + rand() * 0.7,
      fy: 0.4 + rand() * 0.7,
      px: rand() * Math.PI * 2,
      py: rand() * Math.PI * 2,
      ax: 0.18 + rand() * 0.14,
      ay: 0.18 + rand() * 0.14,
    }));
  });

  let root = $state<HTMLElement>();
  let canvas = $state<HTMLCanvasElement>();
  let live = $state(false);
  let loop: CanvasLoop | null = null;
  let t = 0;
  let field = new Float32Array(0);

  function draw(f: CanvasFrame): boolean {
    const { ctx, width: w, height: h, dt, colors, ambient, level } = f;
    const moving = level !== "reduce" && (ambient || loading);
    if (moving) t += dt * speed;
    const m = Math.min(w, h);
    const centres = blobs.map((b) => ({
      x: w / 2 + Math.sin(t * b.fx + b.px) * b.ax * w,
      y: h / 2 + Math.cos(t * b.fy + b.py) * b.ay * h,
      r2: (b.r * m) ** 2,
    }));

    // The field on a coarse grid of corners.
    const g = Math.max(3, Math.round(m / 40));
    const cols = Math.ceil(w / g) + 1;
    const rows = Math.ceil(h / g) + 1;
    if (field.length !== cols * rows) field = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let v = 0;
        const x = i * g;
        const y = j * g;
        for (const c of centres) v += c.r2 / ((x - c.x) ** 2 + (y - c.y) ** 2 + 1e-3);
        field[j * cols + i] = v;
      }
    }

    ctx.clearRect(0, 0, w, h);
    const fill = ctx.createLinearGradient(0, 0, w, h);
    fill.addColorStop(0, rgba(colors.accent, 0.95));
    fill.addColorStop(1, rgba(colors.accent2, 0.95));
    ctx.fillStyle = fill;
    ctx.beginPath();
    // Marching squares: per cell, walk the corners clockwise, keeping inside corners and the
    // interpolated crossing on every edge whose ends disagree.
    const lerp = (a: number, b: number) => (1 - a) / (b - a);
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const v = [field[j * cols + i], field[j * cols + i + 1], field[(j + 1) * cols + i + 1], field[(j + 1) * cols + i]];
        const inside = v.map((x) => x >= 1);
        if (!inside.some(Boolean)) continue;
        const x0 = i * g;
        const y0 = j * g;
        const corners: [number, number][] = [[x0, y0], [x0 + g, y0], [x0 + g, y0 + g], [x0, y0 + g]];
        if (inside.every(Boolean)) {
          ctx.rect(x0, y0, g + 0.5, g + 0.5);
          continue;
        }
        let first = true;
        for (let k = 0; k < 4; k++) {
          const n = (k + 1) % 4;
          if (inside[k]) {
            if (first) ctx.moveTo(corners[k][0], corners[k][1]);
            else ctx.lineTo(corners[k][0], corners[k][1]);
            first = false;
          }
          if (inside[k] !== inside[n]) {
            const s = lerp(v[k], v[n]);
            const x = corners[k][0] + (corners[n][0] - corners[k][0]) * s;
            const y = corners[k][1] + (corners[n][1] - corners[k][1]) * s;
            if (first) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            first = false;
          }
        }
        ctx.closePath();
      }
    }
    ctx.fill();
    return moving && loading;
  }

  $effect(() => {
    if (!canvas || !root) return;
    const c = canvas;
    const box = root;
    const started = untrack(() => canvasLoop(c, box, draw));
    loop = started;
    live = started.ok;
    return () => {
      started.stop();
      loop = null;
    };
  });

  $effect(() => {
    void [blobs, loading, speed];
    untrack(() => loop?.redraw());
  });
</script>

<div
  bind:this={root}
  class={cn("ta-metaballs", className)}
  class:ta-metaballs--loading={loading}
  role={loading ? "status" : undefined}
  aria-hidden={loading ? undefined : "true"}
  data-live={live ? "" : undefined}
  {...rest}
>
  {#if !live}
    <svg class="ta-metaballs-still" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <filter id="{id}-goo" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" />
        </filter>
        <linearGradient id="{id}-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" class="ta-metaballs-stop-a" />
          <stop offset="1" class="ta-metaballs-stop-b" />
        </linearGradient>
      </defs>
      <g filter="url(#{id}-goo)" fill="url(#{id}-fill)">
        <circle class="ta-metaballs-blob" cx="38" cy="44" r="17" />
        <circle class="ta-metaballs-blob ta-metaballs-blob--2" cx="62" cy="52" r="15" />
        <circle class="ta-metaballs-blob ta-metaballs-blob--3" cx="50" cy="66" r="11" />
      </g>
    </svg>
  {/if}
  <canvas bind:this={canvas} class="ta-metaballs-canvas" aria-hidden="true"></canvas>
  {#if loading}<span class="ta-metaballs-sr">{label ?? L.loading}</span>{/if}
</div>

<style>
  .ta-metaballs {
    position: relative;
    display: inline-block;
    width: 6rem;
    height: 6rem;
    flex: none;
  }

  .ta-metaballs-canvas,
  .ta-metaballs-still {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .ta-metaballs-stop-a {
    stop-color: rgb(var(--ta-accent));
  }

  .ta-metaballs-stop-b {
    stop-color: rgb(var(--ta-accent-2));
  }

  /* The stand-in loader moves its blobs with CSS while it waits (not when decorative). */
  .ta-metaballs--loading .ta-metaballs-blob {
    transform-box: view-box;
    transform-origin: 50% 50%;
    animation: ta-metaballs-orbit 2.4s var(--ta-ease-in-out, ease-in-out) infinite;
  }

  .ta-metaballs--loading .ta-metaballs-blob--2 {
    animation-direction: reverse;
  }

  .ta-metaballs--loading .ta-metaballs-blob--3 {
    animation-duration: 1.8s;
  }

  @keyframes ta-metaballs-orbit {
    0%,
    100% {
      transform: rotate(0deg) translateX(0);
    }
    50% {
      transform: rotate(180deg) translateX(6px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-metaballs--loading .ta-metaballs-blob {
      animation: none;
    }
  }

  :global([data-tallao-motion="reduce"]) .ta-metaballs--loading .ta-metaballs-blob {
    animation: none;
  }

  .ta-metaballs-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    padding: 0;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
