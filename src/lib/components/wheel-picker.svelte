<!--
  tallao — WheelPicker
  An iOS-style scroll wheel: the options scroll past a lens in the middle and the one under it is
  the value. Native scrolling with CSS scroll-snap does the physics (a flick, the mouse wheel, a
  trackpad); each row turns on a cylinder (`rotateX` from its distance to the centre) and fades
  towards the edges.

    <Field label="Server region"><WheelPicker options={["EU", "US", "Asia"]} bind:value name="region" /></Field>

  - Pattern: the WAI-ARIA APG spinbutton, not a listbox. A wheel holds one value and moves it one
    step at a time, which is what a spinbutton is; it keeps a single tab stop whose value is read
    out (`aria-valuetext` is the option's label, `aria-valuenow` its position), it is what mobile
    screen readers turn into a swipe-up / swipe-down "adjustable" control, and a listbox would
    expose every row (sixty minutes, a hundred years) to browse mode. The rows themselves are
    `aria-hidden` and only drawn.
  - Keyboard (APG spinbutton): ↑ increases (the next option, the row below the lens) and ↓
    decreases; Page Up / Page Down move five; Home and End go to the first and the last. A click or
    tap on a row picks it.
  - In a Field it is named by the label text (the Field also recognises `role="spinbutton"`);
    outside one, give it `ariaLabel`. With `name` it submits the value in a hidden input.
  - `value` is bindable; `onchange` fires when it changes by the person (key, click, a scroll that
    settles on a row).
  - Server and no JavaScript: the rows render and scroll natively; centring the value on load and
    turning the cylinder need JavaScript.
  - Touch: rows grow to 44px under `pointer: coarse`. Reduced motion: keys and clicks jump without
    a smooth scroll and the rows stay flat (no cylinder).
-->
<script lang="ts" module>
  /** An option: a plain value (its text is the label), or a value with its own label. */
  export type WheelOption = string | number | { value: string | number; label: string };
</script>

<script lang="ts">
  import { untrack } from "svelte";

  import { useFieldLabel } from "$lib/internal/field";
  import { motion, prefersReducedMotion } from "$lib/motion";
  import { cn } from "$lib/utils";

  interface Props {
    options: WheelOption[];
    /** The selected option's value (bindable). Without one, the first option. */
    value?: string | number;
    /** Submits the value in a hidden input with this name. */
    name?: string;
    /** Accessible name, when it is not inside a Field. */
    ariaLabel?: string;
    /** Rows on show, an odd number (5 by default). */
    rows?: number;
    class?: string;
    onchange?: (value: string | number) => void;
    /** Any other attribute goes to the spinbutton element. */
    [key: string]: unknown;
  }

  let { options, value = $bindable(), name, ariaLabel, rows = 5, class: className = "", onchange, ...rest }: Props = $props();

  const fieldLabel = useFieldLabel();
  const labelledby = $derived(ariaLabel || rest["aria-label"] ? (rest["aria-labelledby"] as string | undefined) : ((rest["aria-labelledby"] as string | undefined) ?? fieldLabel));

  const items = $derived(options.map((o) => (typeof o === "object" ? o : { value: o, label: String(o) })));
  const count = $derived(items.length);
  const found = $derived(items.findIndex((o) => o.value === value));
  const index = $derived(found < 0 ? 0 : found);
  const visible = $derived(Math.max(3, rows % 2 ? rows : rows + 1));

  let viewport: HTMLElement | undefined = $state();
  /** The scroll position in rows (0 = the first option under the lens). */
  let position = $state(untrack(() => index));
  let itemHeight = 36;
  let frame = 0;
  let settle: ReturnType<typeof setTimeout> | undefined;
  let mounted = false;

  // Flat on the server and until mount (the server answers "reduce"), so hydration matches.
  let hydrated = $state(false);
  const flat = $derived(!hydrated || motion.level === "reduce");

  function measure() {
    const row = viewport?.querySelector<HTMLElement>(".ta-wheel-item");
    itemHeight = row?.offsetHeight || itemHeight;
  }

  function scrollToIndex(i: number, smooth: boolean) {
    position = i;
    if (!viewport) return;
    const top = i * itemHeight;
    if (typeof viewport.scrollTo === "function") viewport.scrollTo({ top, behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto" });
    else viewport.scrollTop = top;
  }

  function select(i: number, scroll = true) {
    if (!count) return;
    const next = Math.min(Math.max(0, i), count - 1);
    if (next !== index || found < 0) {
      value = items[next].value;
      onchange?.(items[next].value);
    }
    if (scroll) scrollToIndex(next, true);
  }

  // Centre the value: on mount, and whenever it changes from outside.
  $effect(() => {
    const i = index;
    if (!viewport) return;
    untrack(() => {
      measure();
      if (Math.round(viewport!.scrollTop / itemHeight) !== i || !mounted) scrollToIndex(i, mounted);
      mounted = true;
      hydrated = true;
    });
  });

  $effect(() => () => {
    if (frame) cancelAnimationFrame(frame);
    clearTimeout(settle);
  });

  /** The row a scroll settles on becomes the value. */
  function commit() {
    clearTimeout(settle);
    if (!viewport) return;
    const i = Math.round(viewport.scrollTop / itemHeight);
    position = i;
    if (i !== index && i >= 0 && i < count) select(i, false);
  }

  function onscroll() {
    if (!frame && typeof requestAnimationFrame === "function") {
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (viewport) position = viewport.scrollTop / itemHeight;
      });
    }
    clearTimeout(settle);
    settle = setTimeout(commit, 140);
  }

  function onkeydown(event: KeyboardEvent) {
    const step: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
    if (event.key in step) select(index + step[event.key]);
    else if (event.key === "Home") select(0);
    else if (event.key === "End") select(count - 1);
    else return;
    event.preventDefault();
  }

  function onclick(event: MouseEvent) {
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-index]");
    if (row) select(Number(row.dataset.index));
  }

  function rowStyle(i: number) {
    const d = i - position;
    const reach = (visible + 1) / 2;
    if (Math.abs(d) > reach + 1) return "opacity: 0";
    const opacity = Math.max(0.12, 1 - Math.abs(d) * 0.3).toFixed(3);
    if (flat) return `opacity: ${opacity}`;
    const angle = Math.max(-80, Math.min(80, -d * 22)).toFixed(2);
    return `opacity: ${opacity}; transform: rotateX(${angle}deg)`;
  }
</script>

<div class={cn("ta-wheel", className)} style:--ta-wheel-rows={visible}>
  <div
    {...rest}
    bind:this={viewport}
    class="ta-wheel-viewport"
    role="spinbutton"
    tabindex="0"
    aria-label={ariaLabel || (rest["aria-label"] as string | undefined)}
    aria-labelledby={labelledby}
    aria-valuenow={count ? index + 1 : undefined}
    aria-valuemin={count ? 1 : undefined}
    aria-valuemax={count ? count : undefined}
    aria-valuetext={count ? items[index].label : undefined}
    {onscroll}
    {onkeydown}
    {onclick}
  >
    <div class="ta-wheel-list" aria-hidden="true">
      {#each items as item, i (i)}
        <div class={cn("ta-wheel-item", i === index && "ta-wheel-item--selected")} data-index={i} style={rowStyle(i)}>{item.label}</div>
      {/each}
    </div>
  </div>
  <div class="ta-wheel-lens" aria-hidden="true"></div>
  {#if name}<input type="hidden" {name} value={count ? items[index].value : ""} />{/if}
</div>

<style>
  .ta-wheel {
    --ta-wheel-item: 2.25rem;
    position: relative;
    display: inline-block;
    min-width: 4.5rem;
    border-radius: var(--ta-radius-lg);
    background: linear-gradient(rgb(var(--ta-surface) / 0.55), rgb(var(--ta-elevated) / 0.55));
    border: 1px solid rgb(var(--ta-border) / 0.7);
  }
  .ta-wheel-viewport {
    position: relative;
    height: calc(var(--ta-wheel-item) * var(--ta-wheel-rows));
    overflow-y: auto;
    overscroll-behavior: contain;
    scroll-snap-type: y mandatory;
    scrollbar-width: none;
    perspective: 32rem;
    border-radius: inherit;
    outline: none;
    cursor: ns-resize;
    mask-image: linear-gradient(transparent, #000 30%, #000 70%, transparent);
  }
  .ta-wheel-viewport::-webkit-scrollbar { display: none; }
  .ta-wheel-viewport:focus-visible { box-shadow: 0 0 0 2px rgb(var(--ta-accent) / 0.6); mask-image: none; }
  .ta-wheel-list {
    padding-block: calc(var(--ta-wheel-item) * (var(--ta-wheel-rows) - 1) / 2);
    transform-style: preserve-3d;
  }
  .ta-wheel-item {
    display: flex;
    align-items: center;
    justify-content: center;
    height: var(--ta-wheel-item);
    padding-inline: 0.75rem;
    scroll-snap-align: center;
    font-size: 1rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    color: rgb(var(--ta-text-dim));
    backface-visibility: hidden;
    user-select: none;
  }
  .ta-wheel-item--selected { color: rgb(var(--ta-text)); font-weight: var(--ta-weight-strong, 600); text-shadow: 0 0 12px rgb(var(--ta-accent) / 0.45); }
  /* The lens: a glass band over the centre row. */
  .ta-wheel-lens {
    position: absolute;
    inset-inline: 0.25rem;
    top: 50%;
    height: var(--ta-wheel-item);
    translate: 0 -50%;
    pointer-events: none;
    border-radius: var(--ta-radius);
    border-block: 1px solid rgb(var(--ta-accent) / 0.45);
    background: rgb(var(--ta-accent) / 0.08);
    box-shadow: 0 0 18px rgb(var(--ta-accent) / 0.18) inset;
  }

  @media (pointer: coarse) {
    .ta-wheel { --ta-wheel-item: 2.75rem; }
    .ta-wheel-item { min-height: 2.75rem; }
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-wheel-viewport { scroll-behavior: auto; }
  }
</style>
