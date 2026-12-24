<!--
  tallao — CartLine
  One product in a cart: photo, name, variant, quantity, line total and a way out.

    <ul>{#each lines as line (line.id)}
      <li><CartLine title={line.title} quantity={line.quantity} price={line.price} currency="USD"
        onquantity={(n) => set(line.id, n)} onremove={() => remove(line.id)} /></li>
    {/each}</ul>

  - It owns no state: the page keeps the cart, and gets each new quantity and the removal.
  - The controls name their product ("Quantity of Mini X", "Remove Mini X"), so they make sense
    out of the visual row. Quantity never goes under 1: removing is its own, explicit action.
  - `max` is what can be sold; at the limit, `note` says why ("Only 3 left").
  - `price` is the unit price; the line shows the total and, from two units on, the unit price.
-->
<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  import Icon from "./icon.svelte";
  import NumberInput from "./number-input.svelte";
  import Price from "./price.svelte";

  interface Props {
    title: string;
    href?: string;
    image?: string;
    /** Chosen variant ("Black, 65%"). */
    detail?: string;
    quantity: number;
    /** Most units that can be ordered. */
    max?: number;
    /** Unit price. */
    price: number;
    currency: string;
    locale?: string;
    /** A line about this product: a limit, a price that changed. */
    note?: string;
    disabled?: boolean;
    onquantity?: (quantity: number) => void;
    onremove?: () => void;
    quantityLabel?: string;
    removeLabel?: string;
    eachLabel?: string;
    class?: string;
  }

  const L = useLabels();
  const {
    title,
    href,
    image,
    detail,
    quantity,
    max = 999,
    price,
    currency,
    locale = "en",
    note,
    disabled = false,
    onquantity,
    onremove,
    quantityLabel,
    removeLabel,
    eachLabel = L.priceEach,
    class: className = "",
  }: Props = $props();

  const fullName = $derived(detail ? `${title}, ${detail}` : title);
  const quantityName = $derived(quantityLabel ?? L.quantityOf.replace("{item}", fullName));
  const removeName = $derived(removeLabel ?? L.removeItem.replace("{item}", fullName));
  const each = $derived(new Intl.NumberFormat(locale, { style: "currency", currency }).format(price));
</script>

<div class={cn("ta-cartline", className)}>
  <div class="ta-cartline-media">{#if image}<img src={image} alt="" loading="lazy" decoding="async" />{/if}</div>
  <div class="ta-cartline-text">
    {#if href}<a class="ta-cartline-title" {href}>{title}</a>{:else}<span class="ta-cartline-title">{title}</span>{/if}
    {#if detail}<span class="ta-cartline-detail">{detail}</span>{/if}
    {#if quantity > 1}<span class="ta-cartline-detail">{each} {eachLabel}</span>{/if}
    {#if note}<span class="ta-cartline-note">{note}</span>{/if}
  </div>
  <div class="ta-cartline-total"><Price value={price * quantity} {currency} {locale} /></div>
  <div class="ta-cartline-controls">
    <NumberInput
      value={quantity}
      min={1}
      {max}
      stepper
      size="sm"
      width="auto"
      inputClass="ta-cartline-quantity"
      ariaLabel={quantityName}
      {disabled}
      onchange={(value) => value !== null && value !== quantity && onquantity?.(value)}
    />
    {#if onremove}
      <button type="button" class="ta-cartline-remove" aria-label={removeName} title={removeName} {disabled} onclick={() => onremove()}>
        <Icon name="trash" size={16} />
      </button>
    {/if}
  </div>
</div>

<style>
  .ta-cartline {
    display: grid;
    grid-template-columns: 4.5rem minmax(0, 1fr) auto;
    grid-template-areas: "media text total" "media controls controls";
    gap: 0.5rem 0.875rem;
    align-items: start;
    color: rgb(var(--ta-text));
  }
  .ta-cartline-media { grid-area: media; aspect-ratio: 1; padding: 0.375rem; background: rgb(var(--ta-elevated)); border-radius: var(--ta-radius); }
  .ta-cartline-media img { display: block; width: 100%; height: 100%; object-fit: contain; }

  .ta-cartline-text { grid-area: text; display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; }
  .ta-cartline-title { font-size: 0.9375rem; font-weight: var(--ta-weight-strong, 600); line-height: 1.3; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
  a.ta-cartline-title:hover { text-decoration: underline; }
  a.ta-cartline-title:focus-visible { outline: 2px solid rgb(var(--ta-accent)); outline-offset: 2px; border-radius: 2px; }
  .ta-cartline-detail,
  .ta-cartline-note { font-size: 0.8125rem; color: rgb(var(--ta-text-dim)); font-variant-numeric: tabular-nums; }
  .ta-cartline-note { color: rgb(var(--ta-text)); }

  .ta-cartline-total { grid-area: total; }
  .ta-cartline-controls { grid-area: controls; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  .ta-cartline :global(.ta-cartline-quantity) { width: 3ch; }

  .ta-cartline-remove {
    display: inline-grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    color: rgb(var(--ta-text-dim));
    background: none;
    border: none;
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .ta-cartline-remove:hover:not(:disabled) { color: rgb(var(--ta-text)); background: rgb(var(--ta-elevated)); }
  .ta-cartline-remove:focus-visible { outline: 2px solid rgb(var(--ta-accent)); outline-offset: 1px; }
  .ta-cartline-remove:disabled { opacity: 0.4; cursor: not-allowed; }

  /* On touch screens: 44px for a finger. */
  @media (pointer: coarse) {
    .ta-cartline-remove { width: 2.75rem; height: 2.75rem; }
    a.ta-cartline-title { display: flex; align-items: center; min-height: 2.75rem; }
  }
</style>
