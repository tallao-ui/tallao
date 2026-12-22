<!--
  tallao — MediaGallery
  The photos of a product: one large, and a rail of thumbnails that choose it.

    <MediaGallery label="Photos of Mini X" images={[{ src: "/a.png", alt: "Front" }, { src: "/b.png", alt: "Back" }]} />

  - Follows the WAI-ARIA APG "tabs" pattern with automatic activation: the thumbnails are a
    tablist (one Tab stop; arrows, Home and End move and choose) and the large photo its panel.
  - `rail`: thumbnails at the `end` (a column beside the photo), or `bottom` (a row). A column
    becomes a row when the gallery is narrow, by its own width and not the window's.
  - With one image there is no rail and no tabs.
  - `fit="contain"` (default) for cut-out products, `cover` for photos.
  - On the server it renders the chosen image, so the first photo shows before hydration. The
    others load when they are chosen; the first loads eagerly.
  - Without images, the `empty` snippet.
-->
<script lang="ts" module>
  export interface MediaImage {
    src: string;
    /** What the photo shows. */
    alt: string;
    /** Smaller file for the rail; `src` when missing. */
    thumb?: string;
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  interface Props {
    images: MediaImage[];
    /** Name of the gallery ("Photos of Mini X"). */
    label: string;
    /** Position of the photo shown. */
    index?: number;
    rail?: "end" | "bottom";
    fit?: "contain" | "cover";
    /** Name of each thumbnail; gets the image, its number and the total. */
    thumbLabel?: (image: MediaImage, n: number, total: number) => string;
    class?: string;
    empty?: Snippet;
    onchange?: (index: number) => void;
  }

  const L = useLabels();
  let {
    images,
    label,
    index = $bindable(0),
    rail = "end",
    fit = "contain",
    thumbLabel = (image: MediaImage, n: number, total: number) =>
      image.alt || L.slideOf.replace("{n}", String(n)).replace("{total}", String(total)),
    class: className = "",
    empty,
    onchange,
  }: Props = $props();

  const id = $props.id();
  // A shorter list (another variant's photos) never leaves the gallery pointing past its end.
  const current = $derived(Math.min(Math.max(0, index), Math.max(0, images.length - 1)));
  const shown = $derived(images[current]);
  let tabs: HTMLButtonElement[] = $state([]);

  function choose(next: number, focus = false) {
    if (next !== current) {
      index = next;
      onchange?.(next);
    }
    if (focus) tabs[next]?.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    const last = images.length - 1;
    const to =
      event.key === "ArrowDown" || event.key === "ArrowRight" ? (current === last ? 0 : current + 1)
      : event.key === "ArrowUp" || event.key === "ArrowLeft" ? (current === 0 ? last : current - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (to === null) return;
    event.preventDefault();
    choose(to, true);
  }
</script>

<div class={cn("ta-gallery", className)} role="group" aria-label={label}>
  {#if !shown}
    {@render empty?.()}
  {:else}
    <div class={cn("ta-gallery-layout", images.length > 1 && `ta-gallery-layout--${rail}`)}>
      <div
        class="ta-gallery-stage"
        id={`${id}-panel`}
        role={images.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={images.length > 1 ? `${id}-tab-${current}` : undefined}
      >
        {#key shown.src}
          <img class={cn("ta-gallery-image", `ta-gallery-image--${fit}`)} src={shown.src} alt={shown.alt} decoding="async" fetchpriority={current === 0 ? "high" : undefined} />
        {/key}
      </div>
      {#if images.length > 1}
        <div class="ta-gallery-rail" role="tablist" aria-label={label} tabindex="-1" {onkeydown}>
          {#each images as image, i (`${i}-${image.src}`)}
            <button
              bind:this={tabs[i]}
              type="button"
              role="tab"
              id={`${id}-tab-${i}`}
              class="ta-gallery-thumb"
              aria-selected={i === current}
              aria-controls={`${id}-panel`}
              aria-label={thumbLabel(image, i + 1, images.length)}
              tabindex={i === current ? 0 : -1}
              onclick={() => choose(i)}
            >
              <img src={image.thumb ?? image.src} alt="" loading="lazy" decoding="async" />
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .ta-gallery { container-type: inline-size; min-width: 0; }
  .ta-gallery-layout { display: grid; gap: 1rem; }
  .ta-gallery-layout--end { grid-template-columns: minmax(0, 1fr) auto; align-items: center; }

  .ta-gallery-stage { position: relative; aspect-ratio: var(--ta-gallery-ratio, 1); min-width: 0; }
  .ta-gallery-image { width: 100%; height: 100%; animation: ta-gallery-in var(--ta-duration-slow, 240ms) var(--ta-ease-out, ease-out); }
  .ta-gallery-image--contain { object-fit: contain; }
  .ta-gallery-image--cover { object-fit: cover; border-radius: var(--ta-radius-lg); }
  @keyframes ta-gallery-in { from { opacity: 0; } }

  .ta-gallery-rail { display: flex; flex-direction: column; gap: 0.5rem; }
  .ta-gallery-layout--bottom .ta-gallery-rail { flex-direction: row; overflow-x: auto; padding: 0.25rem; }

  .ta-gallery-thumb {
    flex: 0 0 auto;
    width: 4rem;
    height: 4rem;
    padding: 0.25rem;
    background: none;
    border: 1px solid transparent;
    border-radius: var(--ta-radius);
    cursor: pointer;
    transition: border-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-gallery-thumb img { display: block; width: 100%; height: 100%; object-fit: contain; }
  .ta-gallery-thumb:hover { border-color: rgb(var(--ta-subtle) / 0.6); }
  .ta-gallery-thumb[aria-selected="true"] { border-color: rgb(var(--ta-text)); }
  .ta-gallery-thumb:focus-visible { outline: 2px solid rgb(var(--ta-accent)); outline-offset: 2px; }

  @container (max-width: 30rem) {
    .ta-gallery-layout--end { grid-template-columns: minmax(0, 1fr); }
    .ta-gallery-layout--end .ta-gallery-rail { flex-direction: row; overflow-x: auto; padding: 0.25rem; }
  }

  /* On touch screens: the thumbnails never shrink under 44px. */
  @media (pointer: coarse) {
    .ta-gallery-thumb { min-width: 2.75rem; min-height: 2.75rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ta-gallery-image { animation: none; }
    .ta-gallery-thumb { transition: none; }
  }
</style>
