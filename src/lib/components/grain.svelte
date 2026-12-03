<!--
  tallao — Grain
  Film grain over whatever holds it: an overlay that fills its positioned parent with noise drawn
  by an inline SVG (feTurbulence in a data URI, no request, no canvas). Put it last inside a box
  with `position: relative` (or anything positioned).

    <div class="hero" style="position: relative">… <Grain /></div>
    <Grain opacity={0.12} scale={1.5} blend="soft-light" animated />

  - Decorative: `aria-hidden`, `pointer-events: none`, no text. Content stays clickable through it.
  - `animated` jitters the grain like film (a stepped shift of the texture, eight frames a second).
    It is an ambient loop: it stands still at the "calm" level and under reduced motion.
  - Renders the same on the server: the texture is CSS, nothing waits for the browser.
  - The same overlay without a component: the `ta-grain` class from `tallao/base.css` on any
    positioned element (`--ta-grain-opacity`, `--ta-grain-size`, `--ta-grain-blend`), plus
    `ta-grain--animated` for the jitter.
-->
<script lang="ts" module>
  /** The noise tile: fractal turbulence, desaturated, in a 160px square. */
  export const GRAIN_TEXTURE =
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";
</script>

<script lang="ts">
  import { cn } from "$lib/utils";

  interface Props {
    /** How strong the grain is, 0 to 1. */
    opacity?: number;
    /** Size of the grain: 1 is a 160px tile, 2 is coarser. */
    scale?: number;
    /** CSS mix-blend-mode with what is below ("overlay", "soft-light", "multiply", "normal"…). */
    blend?: string;
    /** Jitters the grain like film; stops at "calm" and under reduced motion. */
    animated?: boolean;
    class?: string;
    /** Any other attribute goes to the overlay. */
    [key: string]: unknown;
  }

  let { opacity = 0.08, scale = 1, blend = "overlay", animated = false, class: className = "", ...rest }: Props = $props();
</script>

<div
  {...rest}
  class={cn("ta-grain-layer", animated && "ta-grain-layer--animated ta-ambient", className)}
  aria-hidden="true"
  style:--ta-grain-opacity={Math.max(0, Math.min(1, opacity))}
  style:--ta-grain-size={`${Math.round(160 * Math.max(0.1, scale))}px`}
  style:--ta-grain-blend={blend}
  style:--ta-grain-texture={GRAIN_TEXTURE}
></div>

<style>
  .ta-grain-layer {
    position: absolute;
    inset: 0;
    z-index: 1;
    border-radius: inherit;
    pointer-events: none;
    background-image: var(--ta-grain-texture);
    background-size: var(--ta-grain-size, 160px);
    opacity: var(--ta-grain-opacity, 0.08);
    mix-blend-mode: var(--ta-grain-blend, overlay);
  }

  /* The jitter moves the tile, not the layer: the box never grows past its parent. */
  .ta-grain-layer--animated {
    animation: ta-grain-jitter 1s steps(1) infinite;
  }

  @keyframes ta-grain-jitter {
    0% { background-position: 0 0; }
    12.5% { background-position: -37px 21px; }
    25% { background-position: 53px -61px; }
    37.5% { background-position: -71px -17px; }
    50% { background-position: 29px 47px; }
    62.5% { background-position: -13px 73px; }
    75% { background-position: 67px -29px; }
    87.5% { background-position: -43px -59px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-grain-layer--animated {
      animation: none;
    }
  }
  :global([data-tallao-motion="calm"]) .ta-grain-layer--animated,
  :global([data-tallao-motion="reduce"]) .ta-grain-layer--animated {
    animation: none;
  }
</style>
