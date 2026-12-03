<!--
  tallao — SwipeDeck
  A pile of cards to decide on one by one: swipe the top card left or right (reject / approve,
  skip / keep), or press the buttons under the pile. For a review queue, moderation, matching.

    <SwipeDeck items={requests} leftLabel="Reject" rightLabel="Approve" onswipe={(r, side) => decide(r, side)} onundo={(r) => reopen(r)}>
      {#snippet card(request)}<RequestCard {request} />{/snippet}
      {#snippet empty()}<EmptyState title="All caught up" />{/snippet}
    </SwipeDeck>

  - Pointer: drag the top card; it follows the finger and tilts a little, with the decision it is
    heading to shown on it. Let go past 30% of its width (or flick it) and it flies out to that
    side and `onswipe(item, "left" | "right")` fires; short of that it springs back. Vertical
    scrolling of the page is untouched (`touch-action: pan-y`).
  - Buttons: two visible buttons, `leftLabel` and `rightLabel` (Reject and Approve by default), do
    the same as a swipe; they are how keyboard and screen-reader users decide, so they are always
    there. With `onundo`, an Undo button brings the last card back and calls `onundo(item, side)`.
  - Keyboard: the deck is a focusable group named `label` (`aria-keyshortcuts`): ← and → swipe the
    top card. When the buttons disable themselves (the pile is empty), the focus goes to the deck.
  - A polite live region says what was decided and how many cards are left. Only the top card is
    exposed: the ones behind are `inert` and hidden from screen readers. With no cards left it
    shows the `empty` snippet (or a short default text).
  - `index` (bindable) is the position of the top card in `items`; the deck never changes `items`.
  - Server and no JavaScript: the top card and the buttons render; deciding needs JavaScript.
  - Touch: the buttons are 44px under `pointer: coarse`. Reduced motion: no fly-out and no tilt,
    the next card shows at once.
-->
<script lang="ts" module>
  /** The side a card is swiped to. */
  export type SwipeSide = "left" | "right";
</script>

<script lang="ts" generics="T">
  import type { Snippet } from "svelte";

  import { tick } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { getActiveElement } from "$lib/internal/focus";
  import { prefersReducedMotion } from "$lib/motion";
  import { cn } from "$lib/utils";

  import Icon from "./icon.svelte";

  interface Props {
    items: T[];
    /** Position of the top card in `items` (bindable). */
    index?: number;
    /** Text of the left button and of the left-swipe hint ("Reject"). */
    leftLabel?: string;
    /** Text of the right button and of the right-swipe hint ("Approve"). */
    rightLabel?: string;
    /** Accessible name of the deck. */
    label?: string;
    undoLabel?: string;
    /** A short name for an item, used in the announcement ("Approve: Kaela"). */
    itemLabel?: (item: T) => string;
    /** How many cards show behind the top one. */
    peek?: number;
    class?: string;
    /** A decision on the top card. */
    onswipe?: (item: T, side: SwipeSide) => void;
    /** With it, an Undo button brings the last decided card back. */
    onundo?: (item: T, side: SwipeSide) => void;
    /** Draws one card; gets the item and its index. */
    card: Snippet<[T, number]>;
    /** Shown when no card is left. */
    empty?: Snippet;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const L = useLabels();
  let {
    items,
    index = $bindable(0),
    leftLabel = L.reject,
    rightLabel = L.approve,
    label = L.swipeDeck,
    undoLabel = L.swipeUndo,
    itemLabel,
    peek = 2,
    class: className = "",
    onswipe,
    onundo,
    card,
    empty,
    ...rest
  }: Props = $props();

  const count = $derived(items.length);
  const current = $derived(Math.max(0, index));
  const remaining = $derived(Math.max(0, count - current));
  const layers = $derived(
    Array.from({ length: Math.min(peek + 1, remaining) }, (_, depth) => ({ i: current + depth, depth })).reverse()
  );

  let root: HTMLElement | undefined = $state();
  let history = $state<{ index: number; side: SwipeSide }[]>([]);
  let drag = $state(0);
  let dragging = $state(false);
  let flying = $state<SwipeSide | null>(null);
  let announcement = $state("");
  let startX = 0;
  let startTime = 0;
  let width = $state(1);
  let reduced = $state(false);

  const sideLabel = (side: SwipeSide) => (side === "left" ? leftLabel : rightLabel);
  const left = (n: number) => L.swipeRemaining.replace("{n}", String(n));

  /** Keeps the focus inside the deck when the button just pressed disables itself. */
  function keepFocus() {
    tick().then(() => {
      const focused = getActiveElement();
      if (focused instanceof HTMLButtonElement && focused.disabled && root?.contains(focused)) root.focus();
    });
  }

  function decide(side: SwipeSide) {
    if (!remaining || flying) return;
    const i = current;
    const finish = () => {
      flying = null;
      drag = 0;
      history.push({ index: i, side });
      index = i + 1;
      const name = itemLabel ? `${sideLabel(side)}: ${itemLabel(items[i])}` : sideLabel(side);
      announcement = `${name}. ${left(count - i - 1)}`;
      onswipe?.(items[i], side);
      keepFocus();
    };
    reduced = prefersReducedMotion();
    if (reduced) return finish();
    flying = side;
    setTimeout(finish, 200);
  }

  function undo() {
    const last = history.pop();
    if (!last || flying) return;
    index = last.index;
    announcement = `${undoLabel}. ${left(count - last.index)}`;
    onundo?.(items[last.index], last.side);
    keepFocus();
  }

  function onpointerdown(event: PointerEvent) {
    if (flying || (event.target as HTMLElement).closest("a, button, input, select, textarea")) return;
    dragging = true;
    reduced = prefersReducedMotion();
    startX = event.clientX;
    startTime = event.timeStamp;
    width = (event.currentTarget as HTMLElement).offsetWidth || 1;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }
  function onpointermove(event: PointerEvent) {
    if (dragging) drag = event.clientX - startX;
  }
  function onpointerup(event: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    const speed = Math.abs(drag) / Math.max(1, event.timeStamp - startTime);
    if (Math.abs(drag) > width * 0.3 || (Math.abs(drag) > 24 && speed > 0.6)) decide(drag < 0 ? "left" : "right");
    else drag = 0;
  }

  function onkeydown(event: KeyboardEvent) {
    if ((event.target as HTMLElement).closest("input, select, textarea, [contenteditable='true']")) return;
    if (event.key === "ArrowLeft") decide("left");
    else if (event.key === "ArrowRight") decide("right");
    else return;
    event.preventDefault();
  }

  const topStyle = $derived(
    flying
      ? `transform: translateX(${flying === "left" ? -140 : 140}%) rotate(${flying === "left" ? -18 : 18}deg); opacity: 0;`
      : drag
        ? `transform: translateX(${drag}px)${reduced ? "" : ` rotate(${((drag / width) * 12).toFixed(2)}deg)`};`
        : ""
  );
  // How far the drag is to a decision, 0–1, for the hints on the card.
  const lean = $derived(flying ? 1 : Math.min(1, Math.abs(drag) / (width * 0.3)));
  const leaning = $derived<SwipeSide | null>(flying ?? (drag < 0 ? "left" : drag > 0 ? "right" : null));
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  {...rest}
  bind:this={root}
  class={cn("ta-swipedeck", className)}
  role="group"
  aria-label={label}
  aria-keyshortcuts="ArrowLeft ArrowRight"
  tabindex="0"
  {onkeydown}
>
  <div class="ta-swipedeck-deck">
    {#if remaining}
      {#each layers as layer (layer.i)}
        {@const top = layer.depth === 0}
        <div
          class={cn("ta-swipedeck-card", top && "ta-swipedeck-card--top", top && dragging && "ta-swipedeck-card--dragging")}
          style={top ? topStyle : undefined}
          style:--ta-swipedeck-depth={layer.depth}
          inert={!top}
          aria-hidden={top ? undefined : "true"}
          onpointerdown={top ? onpointerdown : undefined}
          onpointermove={top ? onpointermove : undefined}
          onpointerup={top ? onpointerup : undefined}
          onpointercancel={top ? onpointerup : undefined}
        >
          {@render card(items[layer.i], layer.i)}
          {#if top && leaning}
            <span
              class={cn("ta-swipedeck-hint", `ta-swipedeck-hint--${leaning}`)}
              style:opacity={lean}
              aria-hidden="true">{sideLabel(leaning)}</span
            >
          {/if}
        </div>
      {/each}
    {:else}
      <div class="ta-swipedeck-empty">
        {#if empty}{@render empty()}{:else}<p>{L.swipeEmpty}</p>{/if}
      </div>
    {/if}
  </div>
  <div class="ta-swipedeck-bar">
    <button type="button" class="ta-swipedeck-button ta-swipedeck-button--left" disabled={!remaining} onclick={() => decide("left")}>
      <Icon name="x" size={16} />{leftLabel}
    </button>
    {#if onundo}
      <button type="button" class="ta-swipedeck-button ta-swipedeck-button--undo" disabled={!history.length} onclick={undo}>{undoLabel}</button>
    {/if}
    <button type="button" class="ta-swipedeck-button ta-swipedeck-button--right" disabled={!remaining} onclick={() => decide("right")}>
      <Icon name="check" size={16} />{rightLabel}
    </button>
  </div>
  <p class="ta-swipedeck-status" aria-live="polite">{announcement}</p>
</div>

<style>
  .ta-swipedeck { position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.75rem; min-width: 0; border-radius: var(--ta-radius-lg); outline: none; }
  .ta-swipedeck:focus-visible { box-shadow: 0 0 0 2px rgb(var(--ta-accent) / 0.6); }

  .ta-swipedeck-deck { display: grid; width: 100%; padding-bottom: 1rem; }
  .ta-swipedeck-card {
    position: relative;
    grid-area: 1 / 1;
    min-width: 0;
    background: var(--ta-swipedeck-bg, rgb(var(--ta-bg)));
    border-radius: var(--ta-radius-lg);
    transform-origin: 50% 100%;
    transform: translateY(calc(var(--ta-swipedeck-depth, 0) * 0.5rem)) scale(calc(1 - var(--ta-swipedeck-depth, 0) * 0.04));
    opacity: calc(1 - var(--ta-swipedeck-depth, 0) * 0.25);
    transition:
      transform var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out),
      opacity var(--ta-duration-base, 180ms) ease-out;
  }
  .ta-swipedeck-card--top { z-index: 1; cursor: grab; touch-action: pan-y; user-select: none; }
  .ta-swipedeck-card--dragging { cursor: grabbing; transition: none; }

  /* The decision a drag heads to, stamped on the card. Colour is not the only cue: it is a word. */
  .ta-swipedeck-hint {
    position: absolute;
    top: 0.75rem;
    padding: 0.25rem 0.625rem;
    font-size: 0.875rem;
    font-weight: var(--ta-weight-bold, 700);
    letter-spacing: var(--ta-label-tracking, 0.06em);
    text-transform: var(--ta-label-case, uppercase);
    border: 2px solid currentColor;
    border-radius: var(--ta-radius-sm);
    background: rgb(var(--ta-bg) / 0.8);
    pointer-events: none;
  }
  .ta-swipedeck-hint--left { right: 0.75rem; color: rgb(var(--ta-danger)); rotate: 8deg; }
  .ta-swipedeck-hint--right { left: 0.75rem; color: rgb(var(--ta-success)); rotate: -8deg; }

  .ta-swipedeck-empty { grid-area: 1 / 1; display: grid; place-items: center; min-height: 8rem; padding: 1rem; text-align: center; color: rgb(var(--ta-text-dim)); }

  .ta-swipedeck-bar { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 0.75rem; }
  .ta-swipedeck-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
    min-height: 2.25rem;
    padding: 0 1rem;
    font: inherit;
    font-size: 0.875rem;
    font-weight: var(--ta-weight-strong, 600);
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-surface));
    border: 1px solid rgb(var(--ta-border));
    border-radius: 999px;
    cursor: pointer;
    transition:
      background-color var(--ta-duration-fast, 120ms),
      border-color var(--ta-duration-fast, 120ms),
      box-shadow var(--ta-duration-fast, 120ms);
  }
  .ta-swipedeck-button--left:hover:not(:disabled) { border-color: rgb(var(--ta-danger) / 0.7); box-shadow: 0 0 14px rgb(var(--ta-danger) / 0.3); }
  .ta-swipedeck-button--right:hover:not(:disabled) { border-color: rgb(var(--ta-success) / 0.7); box-shadow: 0 0 14px rgb(var(--ta-success) / 0.3); }
  .ta-swipedeck-button--undo:hover:not(:disabled) { background: rgb(var(--ta-elevated)); }
  .ta-swipedeck-button:focus-visible { outline: 2px solid rgb(var(--ta-accent) / 0.6); outline-offset: 2px; }
  .ta-swipedeck-button:disabled { opacity: 0.4; cursor: not-allowed; }

  .ta-swipedeck-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  @media (pointer: coarse) {
    .ta-swipedeck-button { min-height: 2.75rem; min-width: 2.75rem; }
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-swipedeck-card, .ta-swipedeck-button { transition: none; }
  }
</style>
