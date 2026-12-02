<!--
  tallao — GlassBubble
  A round glass lens over content that you drag around: it magnifies what is under it, bends it
  toward the rim and splits a coloured fringe along the edge (the accent on one side, accent-2 on
  the other). The component wraps the content the lens moves over.

    <GlassBubble><img src="/hero.jpg" alt="Our studio" /></GlassBubble>
    <GlassBubble size={160} zoom={1.6} bind:x bind:y>…</GlassBubble>

  - How it magnifies: where the browser applies SVG filters to `backdrop-filter` (Chromium), the
    lens is a displacement map that scales what is behind it and refracts it at the rim. Elsewhere
    (Firefox, Safari) it is plain magnification: the lens draws a second, inert copy of the content
    scaled around its centre (`aria-hidden`, `inert`; ids inside the content are repeated there, so
    keep the content free of ids that other code looks up, or pass `mirror={false}` for a lens
    that only tints and fringes).
  - Decorative: the lens is `aria-hidden` with no tab stop; the content stays as it is for screen
    readers and the keyboard. Dragging is by pointer (mouse, pen, touch) with pointer capture. The
    lens takes the pointer where it sits (it is what you grab): keep it off controls people must
    press, or place it with `x` / `y`. Keyboard dragging is not offered: the lens carries nothing.
  - Reduced motion and "calm" change nothing here: the lens never moves by itself.
  - On the server the lens renders at its starting place, tinted and fringed; the filter or the
    mirrored copy is chosen in the browser after mount.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  import { cn } from "$lib/utils";

  interface Props {
    /** Horizontal centre of the lens inside the box, in pixels. Bindable. */
    x?: number;
    /** Vertical centre of the lens inside the box, in pixels. Bindable. */
    y?: number;
    /** Diameter of the lens, in pixels. */
    size?: number;
    /** How much it magnifies (1 is none). */
    zoom?: number;
    /** How far the rim bends the picture, in pixels (the displacement filter only). */
    refraction?: number;
    /** Without the displacement filter, draw a scaled copy of the content in the lens. */
    mirror?: boolean;
    /** Called while the lens is dragged, with its new centre. */
    onmove?: (position: { x: number; y: number }) => void;
    class?: string;
    /** The content the lens moves over. */
    children?: Snippet;
    /** Any other attribute goes to the wrapper. */
    [key: string]: unknown;
  }

  let {
    x = $bindable(96),
    y = $bindable(96),
    size = 128,
    zoom = 1.5,
    refraction = 10,
    mirror = true,
    onmove,
    class: className = "",
    children,
    ...rest
  }: Props = $props();

  const uid = $props.id();
  const filterId = `${uid}-lens`;

  let box = $state<HTMLElement>();
  let filterable = $state(false);
  let dragging = $state(false);
  let mounted = $state(false);

  const z = $derived(Math.max(1, zoom));
  const half = $derived(size / 2);
  // A uniform zoom samples p at c + (p - c) / z: a displacement of (p - c)(1/z - 1). The map's red
  // falls 1 → 0 left to right (green top to bottom), so `scale` is size × (1 - 1/z).
  const lensScale = $derived(Math.round(size * (1 - 1 / z)));
  // The map: two linear ramps added (screen) inside a circle, neutral grey outside it.
  const map = $derived(
    "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs>` +
          `<linearGradient id="r"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient>` +
          `<linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#0f0"/><stop offset="1" stop-color="#000"/></linearGradient>` +
          `</defs><rect width="100%" height="100%" fill="#808000"/>` +
          `<circle cx="${half}" cy="${half}" r="${half}" fill="url(#r)"/>` +
          `<circle cx="${half}" cy="${half}" r="${half}" fill="url(#g)" style="mix-blend-mode:screen"/></svg>`
      )
  );

  $effect(() => {
    // SVG filters inside backdrop-filter render only in Chromium; other engines may parse the
    // value and draw nothing, so the check is on the engine, not on CSS.supports alone.
    const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands ?? [];
    const chromium = brands.some((b) => /Chromium/i.test(b.brand));
    mounted = true;
    filterable = chromium && typeof CSS !== "undefined" && CSS.supports?.("backdrop-filter", `url(#${filterId})`) === true;
  });

  function clamp(value: number, max: number) {
    return Math.max(0, Math.min(max, value));
  }

  let grab = { dx: 0, dy: 0 };

  function down(event: PointerEvent) {
    if (event.button !== 0 || !box) return;
    const r = box.getBoundingClientRect();
    grab = { dx: event.clientX - r.left - x, dy: event.clientY - r.top - y };
    dragging = true;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  function move(event: PointerEvent) {
    if (!dragging || !box) return;
    const r = box.getBoundingClientRect();
    x = Math.round(clamp(event.clientX - r.left - grab.dx, r.width || Infinity));
    y = Math.round(clamp(event.clientY - r.top - grab.dy, r.height || Infinity));
    onmove?.({ x, y });
  }

  function up(event: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
  }
</script>

<div bind:this={box} {...rest} class={cn("ta-bubble", className)}>
  {@render children?.()}
  <div
    class={cn("ta-bubble-lens", filterable && "ta-bubble-lens--filter", dragging && "ta-bubble-lens--dragging")}
    aria-hidden="true"
    style:width={`${size}px`}
    style:height={`${size}px`}
    style:transform={`translate(${x - half}px, ${y - half}px)`}
    style:backdrop-filter={filterable ? `url(#${filterId}) saturate(1.15)` : undefined}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
  >
    {#if filterable}
      <svg class="ta-bubble-defs" width="0" height="0" focusable="false">
        <filter id={filterId} x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
          <feImage href={map} x="0" y="0" width={size} height={size} preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={lensScale} xChannelSelector="R" yChannelSelector="G" result="zoomed" />
          <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="1" seed="4" result="ripple" />
          <feDisplacementMap in="zoomed" in2="ripple" scale={refraction} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
    {:else if mirror && mounted}
      <div
        class="ta-bubble-mirror"
        inert
        style:transform={`translate(${half - x}px, ${half - y}px) scale(${z})`}
        style:transform-origin={`${x}px ${y}px`}
        style:width={box ? `${box.clientWidth}px` : undefined}
      >
        {@render children?.()}
      </div>
    {/if}
  </div>
</div>

<style>
  .ta-bubble {
    position: relative;
    overflow: hidden;
    touch-action: none;
  }

  .ta-bubble-lens {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 2;
    border-radius: 9999px;
    overflow: hidden;
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-backdrop-filter: saturate(1.3) brightness(1.08) contrast(1.04);
    backdrop-filter: saturate(1.3) brightness(1.08) contrast(1.04);
    /* The fringe: the two accents split along opposite sides, like light through a prism. */
    box-shadow:
      inset 3px 2px 0 -1px rgb(var(--ta-accent) / 0.55),
      inset -3px -2px 0 -1px rgb(var(--ta-accent-2) / 0.55),
      inset 0 0 0 1px rgb(255 255 255 / 0.35),
      inset 0 10px 24px -14px rgb(255 255 255 / 0.55),
      0 14px 32px -12px rgb(0 0 0 / 0.55);
    transition: box-shadow var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out);
  }

  .ta-bubble-lens--dragging {
    cursor: grabbing;
    box-shadow:
      inset 4px 3px 0 -1px rgb(var(--ta-accent) / 0.7),
      inset -4px -3px 0 -1px rgb(var(--ta-accent-2) / 0.7),
      inset 0 0 0 1px rgb(255 255 255 / 0.45),
      inset 0 10px 24px -14px rgb(255 255 255 / 0.6),
      0 20px 40px -12px rgb(0 0 0 / 0.6);
  }

  /* A specular highlight at the top left, over whatever the lens shows. */
  .ta-bubble-lens::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(40% 30% at 32% 24%, rgb(255 255 255 / 0.35), transparent 70%);
    pointer-events: none;
  }

  .ta-bubble-mirror {
    position: absolute;
    top: 0;
    left: 0;
    pointer-events: none;
  }

  .ta-bubble-defs {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-bubble-lens {
      transition: none;
    }
  }

  /* Touch: the lens is the grab handle; never smaller than 44px. */
  @media (pointer: coarse) {
    .ta-bubble-lens {
      min-width: 2.75rem;
      min-height: 2.75rem;
    }
  }
</style>
