<!--
  tallao — ProductCard
  A product in a listing: photo, name, one line of detail and price. The whole card is one link.

    <ProductCard href="/products/mini-x" title="Mini X" image="/mini-x.png" detail="12 h battery"
      price={29.99} currency="USD" locale="en" />

  - One link and one Tab stop per card: the link is the name, stretched over the card, so a
    screen reader hears "Mini X" and not the whole card. The photo is decorative beside it
    (`imageAlt` when it says something the name does not).
  - The name is a heading (`level`, h3 by default), so a listing can be walked by headings.
  - `soldOut` says so in words and dims the photo; `badge` is a short tag ("New", "-20%").
  - `actions` goes above the stretched link, for a button of its own (add to cart).
  - `colors` draws a small row of the colours it comes in, announced as names.
  - Plain HTML: it works on the server with no hydration, in an Astro page for example.
-->
<script lang="ts" module>
  export interface ProductCardColor {
    label: string;
    /** Any CSS colour. */
    color: string;
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  import Badge from "./badge.svelte";
  import Price from "./price.svelte";

  interface Props {
    href: string;
    title: string;
    image?: string;
    imageAlt?: string;
    /** The first cards of a page load at once; the rest, as they come into view. */
    eager?: boolean;
    /** One line under the name: the figure that decides ("49 g", "60 W"). */
    detail?: string;
    price: number;
    currency: string;
    locale?: string;
    compareAt?: number | null;
    /** The price is the lowest of its variants. */
    from?: boolean;
    badge?: string;
    soldOut?: boolean;
    soldOutLabel?: string;
    colors?: ProductCardColor[];
    level?: 2 | 3 | 4 | 5 | 6;
    fit?: "contain" | "cover";
    class?: string;
    actions?: Snippet;
    /** Any other attribute goes to the root <article>. */
    [key: string]: unknown;
  }

  const L = useLabels();
  const {
    href,
    title,
    image,
    imageAlt = "",
    eager = false,
    detail,
    price,
    currency,
    locale = "en",
    compareAt,
    from = false,
    badge,
    soldOut = false,
    soldOutLabel = L.soldOut,
    colors = [],
    level = 3,
    fit = "contain",
    class: className = "",
    actions,
    ...rest
  }: Props = $props();
</script>

<article {...rest} class={cn("ta-product", soldOut && "ta-product--out", className)}>
  <div class="ta-product-media">
    {#if image}
      <img class={`ta-product-image--${fit}`} src={image} alt={imageAlt} loading={eager ? "eager" : "lazy"} decoding="async" />
    {/if}
    {#if soldOut}
      <span class="ta-product-badge"><Badge>{soldOutLabel}</Badge></span>
    {:else if badge}
      <span class="ta-product-badge"><Badge variant="accent">{badge}</Badge></span>
    {/if}
  </div>
  <div class="ta-product-body">
    <svelte:element this={`h${level}`} class="ta-product-title"><a class="ta-product-link" {href}>{title}</a></svelte:element>
    {#if detail}<p class="ta-product-detail">{detail}</p>{/if}
    <div class="ta-product-foot">
      <Price value={price} {currency} {locale} {compareAt} {from} />
      {#if colors.length}
        <ul class="ta-product-colors">
          {#each colors as c (c.label)}
            <li style:background={c.color}><span class="ta-product-sr">{c.label}</span></li>
          {/each}
        </ul>
      {/if}
    </div>
    {#if actions}<div class="ta-product-actions">{@render actions()}</div>{/if}
  </div>
</article>

<style>
  .ta-product {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: rgb(var(--ta-surface));
    border-radius: var(--ta-radius-lg);
    color: rgb(var(--ta-text));
  }

  .ta-product-media { position: relative; aspect-ratio: var(--ta-product-ratio, 1); overflow: hidden; border-radius: inherit; }
  .ta-product-media img { display: block; width: 100%; height: 100%; transition: transform var(--ta-duration-slow, 240ms) var(--ta-ease-out, ease-out); }
  .ta-product-image--contain { object-fit: contain; padding: 8%; }
  .ta-product-image--cover { object-fit: cover; }
  .ta-product--out .ta-product-media img { opacity: 0.5; }
  .ta-product:hover .ta-product-media img { transform: scale(1.03); }
  .ta-product-badge { position: absolute; top: 0.75rem; left: 0.75rem; }

  .ta-product-body { display: flex; flex: 1; flex-direction: column; gap: 0.25rem; padding: 0.25rem 1rem 1rem; }
  .ta-product-title { margin: 0; font-size: 1rem; font-weight: var(--ta-weight-strong, 600); line-height: 1.3; overflow-wrap: anywhere; }
  .ta-product-link { color: inherit; text-decoration: none; outline: none; }
  .ta-product-link:focus-visible { text-decoration: underline; text-underline-offset: 0.2em; }
  /* The name is the link; its area is the card. */
  .ta-product-link::after { content: ""; position: absolute; inset: 0; border-radius: var(--ta-radius-lg); }
  .ta-product:has(.ta-product-link:focus-visible) { outline: 2px solid rgb(var(--ta-accent)); outline-offset: 2px; }
  .ta-product-detail { margin: 0; font-size: 0.875rem; color: rgb(var(--ta-text-dim)); }

  .ta-product-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.25rem 0.75rem; margin-top: auto; padding-top: 0.5rem; }
  .ta-product-colors { display: flex; gap: 0.25rem; margin: 0; padding: 0; list-style: none; }
  .ta-product-colors li { position: relative; width: 0.75rem; height: 0.75rem; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(var(--ta-text) / 0.45); }
  .ta-product-actions { position: relative; z-index: 1; margin-top: 0.5rem; }

  .ta-product-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  /* On touch screens the link already covers the card; the card itself never goes under 44px. */
  @media (pointer: coarse) {
    .ta-product { min-height: 2.75rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ta-product-media img { transition: none; }
    .ta-product:hover .ta-product-media img { transform: none; }
  }
</style>
