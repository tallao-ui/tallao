<!--
  tallao — TiltCard
  A card that tilts in 3D toward the pointer, with a glare that slides across it like light on a
  glossy print. The tilt is a transform on an inner face inside a perspective wrapper, so it costs
  no layout; the face keeps the card's content as it is.

    <TiltCard><h3>Pro plan</h3><a href="/pricing">See plans</a></TiltCard>
    <TiltCard max={14} glare={false} as="article" aria-labelledby="t">…</TiltCard>

  - Purely presentational: it adds no role and no tab stop. Links and buttons inside keep working:
    the glare has `pointer-events: none`, and the face flattens while something in it has keyboard
    focus, so the focus ring never sits at an angle.
  - Fine pointers only (a mouse, a pen): touch screens get a flat card. The pointer is read at
    most once a frame, and the card eases back to flat when the pointer leaves.
  - Reduced motion keeps it flat with no glare. The "calm" level keeps the tilt (it answers the
    person) but nothing moves by itself. On the server it renders flat.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  import { motion } from "$lib/motion";
  import { cn } from "$lib/utils";

  interface Props {
    /** The largest tilt on either axis, in degrees. */
    max?: number;
    /** Draws the glare that follows the pointer. */
    glare?: boolean;
    /** Distance of the viewer, in pixels: smaller is a stronger 3D effect. */
    perspective?: number;
    /** The element to render (div, article, li, a…). */
    as?: string;
    class?: string;
    children?: Snippet;
    /** Any other attribute goes to the outer element. */
    [key: string]: unknown;
  }

  let { max = 8, glare = true, perspective = 900, as = "div", class: className = "", children, ...rest }: Props = $props();

  let el = $state<HTMLElement>();
  let active = $state(false);

  $effect(() => {
    const node = el;
    const level = motion.level;
    if (!node || level === "reduce" || typeof matchMedia !== "function" || !matchMedia("(pointer: fine)").matches) {
      active = false;
      return;
    }
    active = true;
    let frame = 0;
    let x = 0;
    let y = 0;
    const set = (rx: number, ry: number, gx: number, gy: number, on: boolean) => {
      node.style.setProperty("--ta-tilt-x", `${rx.toFixed(2)}deg`);
      node.style.setProperty("--ta-tilt-y", `${ry.toFixed(2)}deg`);
      node.style.setProperty("--ta-tilt-gx", `${gx.toFixed(1)}%`);
      node.style.setProperty("--ta-tilt-gy", `${gy.toFixed(1)}%`);
      node.style.setProperty("--ta-tilt-glare", on ? "1" : "0");
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      x = e.clientX;
      y = e.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const u = Math.max(0, Math.min(1, (x - r.left) / r.width));
        const v = Math.max(0, Math.min(1, (y - r.top) / r.height));
        // Pointer right → the right edge goes away (rotateY positive); pointer low → the bottom goes away.
        set((0.5 - v) * 2 * max, (u - 0.5) * 2 * max, u * 100, v * 100, true);
      });
    };
    const leave = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      set(0, 0, 50, 50, false);
    };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerleave", leave);
    return () => {
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerleave", leave);
      if (frame) cancelAnimationFrame(frame);
      for (const p of ["--ta-tilt-x", "--ta-tilt-y", "--ta-tilt-gx", "--ta-tilt-gy", "--ta-tilt-glare"]) node.style.removeProperty(p);
    };
  });
</script>

<svelte:element
  this={as}
  bind:this={el}
  {...rest}
  class={cn("ta-tilt", active && "ta-tilt--active", className)}
  style:--ta-tilt-perspective={`${perspective}px`}
>
  <div class="ta-tilt-face">
    {@render children?.()}
    {#if glare}<span class="ta-tilt-glare" aria-hidden="true"></span>{/if}
  </div>
</svelte:element>

<style>
  .ta-tilt {
    display: block;
    perspective: var(--ta-tilt-perspective, 900px);
    border-radius: var(--ta-radius-lg);
  }

  .ta-tilt-face {
    position: relative;
    height: 100%;
    border-radius: inherit;
    background: rgb(var(--ta-surface));
    border: 1px solid rgb(var(--ta-border));
    overflow: hidden;
    transform-style: preserve-3d;
    transform: rotateX(var(--ta-tilt-x, 0deg)) rotateY(var(--ta-tilt-y, 0deg));
    transition: transform var(--ta-duration-slow, 240ms) var(--ta-ease-out, ease-out);
    will-change: transform;
  }

  /* While the pointer moves the face follows closely; the long ease is only for settling back. */
  .ta-tilt--active:hover .ta-tilt-face {
    transition-duration: var(--ta-duration-fast, 120ms);
  }

  /* Keyboard focus inside: flat, so the focus ring is square to the reader. */
  .ta-tilt:has(:global(:focus-visible)) .ta-tilt-face {
    transform: none;
  }

  .ta-tilt-glare {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(80% 80% at var(--ta-tilt-gx, 50%) var(--ta-tilt-gy, 50%), rgb(255 255 255 / 0.18), rgb(var(--ta-accent) / 0.06) 40%, transparent 70%);
    mix-blend-mode: screen;
    opacity: var(--ta-tilt-glare, 0);
    transition: opacity var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out);
    pointer-events: none;
  }

  :global([data-tallao-theme="light"]) .ta-tilt-glare {
    mix-blend-mode: soft-light;
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-tilt-face {
      transition: none;
    }
  }

  :global([data-tallao-motion="reduce"]) .ta-tilt-face {
    transform: none;
  }
  :global([data-tallao-motion="reduce"]) .ta-tilt-glare {
    display: none;
  }
</style>
