<!--
  tallao — EdgeLight
  A wrapper whose border glows toward the pointer: put any card inside (or give it `class` and use
  it as the card). The light is a 1px ring drawn by a masked `::before` (a conic + radial gradient
  centred where the pointer is), so it costs no layout and never covers the content.

    <EdgeLight><Card>…</Card></EdgeLight>
    <EdgeLight color="accent-2" intensity={0.8} radius={180} class="panel">…</EdgeLight>

  - Purely presentational: it adds no role, no tab stop and no text. Any other attribute goes to
    the wrapper element.
  - The pointer is followed only on fine pointers (a mouse, a pen), at most once a frame, with
    one listener on the wrapper and one on the window (so the glow leans in before the pointer
    arrives). Touch screens get the static edge.
  - Reduced motion and the "calm" motion level show a static, subtle edge: nothing tracks the
    pointer. On the server it renders the static edge.
  - Tokens: `color` is a token name ("accent", "accent-2", "info"…) or an rgb triplet ("34 211 238");
    it sets `--ta-edge-rgb`. The wrapper's corners come from `--ta-edge-radius`
    (default `--ta-radius-lg`).
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  import { motion } from "$lib/motion";
  import { cn } from "$lib/utils";

  interface Props {
    /** A token name ("accent", "accent-2", "success"…) or an rgb triplet ("34 211 238"). */
    color?: string;
    /** How bright the glow is, 0 to 1. */
    intensity?: number;
    /** The reach of the glow around the pointer, in pixels. */
    radius?: number;
    /** The element to render (div, section, article, li…). */
    as?: string;
    class?: string;
    children?: Snippet;
    /** Any other attribute goes to the wrapper. */
    [key: string]: unknown;
  }

  let { color = "accent", intensity = 0.7, radius = 160, as = "div", class: className = "", children, ...rest }: Props = $props();

  const rgb = $derived(/^\d/.test(color.trim()) ? color.trim() : `var(--ta-${color})`);
  const level = $derived(Math.max(0, Math.min(1, intensity)));

  let el = $state<HTMLElement>();
  let live = $state(false);

  $effect(() => {
    const node = el;
    // Following the pointer is decoration: only at "full", only with a fine pointer.
    if (!node || !motion.ambient || typeof matchMedia !== "function" || !matchMedia("(pointer: fine)").matches) {
      live = false;
      return;
    }
    live = true;
    let frame = 0;
    let x = 0;
    let y = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      x = e.clientX;
      y = e.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const px = x - r.left;
        const py = y - r.top;
        // The angle from the centre points the conic light at the pointer; the distance outside
        // the box fades it so a pointer far away lights nothing.
        const angle = (Math.atan2(py - r.height / 2, px - r.width / 2) * 180) / Math.PI + 90;
        const dx = Math.max(0, -px, px - r.width);
        const dy = Math.max(0, -py, py - r.height);
        const near = Math.max(0, 1 - Math.hypot(dx, dy) / radius);
        node.style.setProperty("--ta-edge-x", `${px}px`);
        node.style.setProperty("--ta-edge-y", `${py}px`);
        node.style.setProperty("--ta-edge-angle", `${angle.toFixed(1)}deg`);
        node.style.setProperty("--ta-edge-near", near.toFixed(3));
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      if (frame) cancelAnimationFrame(frame);
      for (const p of ["--ta-edge-x", "--ta-edge-y", "--ta-edge-angle", "--ta-edge-near"]) node.style.removeProperty(p);
    };
  });
</script>

<svelte:element
  this={as}
  bind:this={el}
  {...rest}
  class={cn("ta-edge", live && "ta-edge--live", className)}
  style:--ta-edge-rgb={rgb}
  style:--ta-edge-intensity={level}
  style:--ta-edge-reach={`${radius}px`}
>
  {@render children?.()}
</svelte:element>

<style>
  .ta-edge {
    position: relative;
    border-radius: var(--ta-edge-radius, var(--ta-radius-lg));
    isolation: isolate;
  }

  /* The static edge: a faint ring in the colour, always there (server, touch, calm, reduce). */
  .ta-edge::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 1;
    padding: 1px;
    border-radius: inherit;
    background: linear-gradient(160deg, rgb(var(--ta-edge-rgb) / calc(var(--ta-edge-intensity) * 0.35)), rgb(var(--ta-edge-rgb) / 0.06) 55%, rgb(var(--ta-edge-rgb) / calc(var(--ta-edge-intensity) * 0.2)));
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
  }

  /* Following the pointer: a conic beam aimed at it, focused by a radial falloff around it. */
  .ta-edge--live::before {
    background:
      radial-gradient(var(--ta-edge-reach) circle at var(--ta-edge-x, -999px) var(--ta-edge-y, -999px), rgb(var(--ta-edge-rgb) / calc(var(--ta-edge-intensity) * var(--ta-edge-near, 0))), transparent 70%),
      conic-gradient(from calc(var(--ta-edge-angle, 0deg) - 40deg), rgb(var(--ta-edge-rgb) / calc(var(--ta-edge-intensity) * 0.75 * var(--ta-edge-near, 0))), transparent 80deg 280deg, rgb(var(--ta-edge-rgb) / calc(var(--ta-edge-intensity) * 0.75 * var(--ta-edge-near, 0)))),
      linear-gradient(rgb(var(--ta-edge-rgb) / 0.1), rgb(var(--ta-edge-rgb) / 0.1));
    transition: opacity var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out);
  }

  /* A soft outer bloom on the same side, outside the box. */
  .ta-edge--live::after {
    content: "";
    position: absolute;
    inset: -1px;
    z-index: -1;
    border-radius: inherit;
    background: radial-gradient(calc(var(--ta-edge-reach) * 0.8) circle at var(--ta-edge-x, -999px) var(--ta-edge-y, -999px), rgb(var(--ta-edge-rgb) / calc(var(--ta-edge-intensity) * 0.45 * var(--ta-edge-near, 0))), transparent 70%);
    filter: blur(10px);
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-edge--live::before { transition: none; }
  }

  /* Belt and braces: the script never goes live at calm or reduce; a stale class shows nothing more. */
  :global([data-tallao-motion="calm"]) .ta-edge--live::after,
  :global([data-tallao-motion="reduce"]) .ta-edge--live::after {
    display: none;
  }
</style>
