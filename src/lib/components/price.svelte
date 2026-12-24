<!--
  tallao — Price
  An amount of money in a shop: formatted with Intl for its currency and locale, with the price
  before a discount struck through beside it.

    <Price value={49.9} currency="USD" locale="es-PA" compareAt={59.9} />

  - A struck number says nothing to a screen reader, so each amount carries its meaning in words
    ("Price", "Before"): only the old price is a `<s>`.
  - `from` adds "From" when the variants of a product cost different amounts.
  - `compareAt` shows only when it is higher than `value`.
  - Figures are tabular, so a column of prices lines up. Pass `locale` explicitly: the server and
    the browser may have different defaults, and the HTML has to be the same on both.
-->
<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  interface Props {
    /** Amount in the currency's main unit (49.9, not cents). */
    value: number;
    /** ISO 4217 code. */
    currency: string;
    /** BCP 47 locale of the format. */
    locale?: string;
    /** Price before the discount: struck through when higher than `value`. */
    compareAt?: number | null;
    /** The lowest of several prices: adds "From". */
    from?: boolean;
    size?: "sm" | "md" | "lg";
    fromLabel?: string;
    beforeLabel?: string;
    class?: string;
    /** Any other attribute goes to the root <span>. */
    [key: string]: unknown;
  }

  const L = useLabels();
  const {
    value,
    currency,
    locale = "en",
    compareAt,
    from = false,
    size = "md",
    fromLabel = L.priceFrom,
    beforeLabel = L.priceBefore,
    class: className = "",
    ...rest
  }: Props = $props();

  const format = $derived(new Intl.NumberFormat(locale, { style: "currency", currency }));
  const discounted = $derived(typeof compareAt === "number" && compareAt > value);
</script>

<span {...rest} class={cn("ta-price", `ta-price--${size}`, className)}>
  {#if from}<span class="ta-price-from">{fromLabel}</span>{/if}
  <span class="ta-price-now">{format.format(value)}</span>
  {#if discounted}
    <span class="ta-price-before"><span class="ta-price-sr">{beforeLabel}</span> <s>{format.format(compareAt as number)}</s></span>
  {/if}
</span>

<style>
  .ta-price {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.375em;
    font-size: 1rem;
    font-variant-numeric: tabular-nums;
    color: rgb(var(--ta-text));
  }
  .ta-price--sm { font-size: 0.875rem; }
  .ta-price--lg { font-size: 1.75rem; line-height: 1.15; }

  .ta-price-now { font-weight: var(--ta-weight-strong, 600); }
  .ta-price-from,
  .ta-price-before {
    position: relative;
    font-size: max(0.75rem, 0.75em);
    color: rgb(var(--ta-text-dim));
  }

  .ta-price-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
