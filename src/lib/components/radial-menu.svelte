<!--
  tallao — RadialMenu
  A round trigger that fans its `items` out in an arc around itself, each one an icon with its
  label always written beside it. A menu button (the WAI-ARIA APG "menu button" pattern):
    - The trigger has aria-haspopup="menu" and aria-expanded; Enter, Space or ↓ open it with
      focus on the first item, ↑ on the last.
    - Inside, role="menu" with menuitems: → and ↓ go clockwise round the arc, ← and ↑ back
      (wrapping around), Home and End jump to the ends, a letter jumps to the next label.
    - Escape closes it and returns focus to the trigger; Tab or a click outside closes it.
    - Choosing an item runs its `onselect` and closes the menu.
  Geometry: `radius` (px from the trigger's centre), `spread` (degrees the arc covers) and
  `startAngle` (degrees of the first item, 0 = right, -90 = up, clockwise) place the items;
  `stagger` (ms) delays each one as they fan out. The ring floats in the browser's top layer
  (popover + the floating-layer contract), so no `overflow: hidden` clips it; it follows the
  trigger on scroll and resize. Reduced motion: the items appear in place, with no fan.
  On the server only the trigger is rendered.

    <RadialMenu label="Quick actions" items={[
      { icon: "plus", label: "New", onselect: create },
      { icon: "copy", label: "Duplicate", onselect: duplicate },
    ]} />
-->
<script lang="ts" module>
  import type { Snippet } from "svelte";

  import type { IconName } from "./icon.svelte";

  export interface RadialMenuItem {
    label: string;
    /** One of Icon's names, or a drawing of your own. */
    icon?: IconName | Snippet;
    onselect?: () => void;
    disabled?: boolean;
  }
</script>

<script lang="ts">
  import { tick } from "svelte";

  import { autoUpdate } from "@floating-ui/dom";

  import { restoreFocus } from "$lib/internal/focus";
  import { pushLayer } from "$lib/internal/layers";
  import { focusItem, menuItems, menuKeyboard } from "$lib/internal/menu";
  import { fade } from "$lib/motion";
  import { cn } from "$lib/utils";

  import Icon from "./icon.svelte";

  interface Props {
    /** Accessible name of the trigger and of the menu. */
    label: string;
    items: RadialMenuItem[];
    /** Distance from the trigger's centre to each item's centre, in px. */
    radius?: number;
    /** Degrees the arc covers (360 for a full ring). */
    spread?: number;
    /** Degrees of the first item: 0 = right, -90 = up, growing clockwise. */
    startAngle?: number;
    /** Delay between one item and the next as they fan out, in ms. */
    stagger?: number;
    open?: boolean;
    class?: string;
    onOpenChange?: (open: boolean) => void;
    /** The trigger's drawing (a plus that turns into a cross by default). */
    children?: Snippet<[{ open: boolean }]>;
  }

  let {
    label,
    items,
    radius = 88,
    spread = 180,
    startAngle = -180,
    stagger = 30,
    open = $bindable(false),
    class: className = "",
    onOpenChange,
    children,
  }: Props = $props();

  const id = $props.id();
  let triggerEl: HTMLButtonElement | undefined = $state();
  let ring: HTMLElement | undefined = $state();

  /** Each item's offset from the centre, in px. A full ring does not put two on one spot. */
  const placed = $derived.by(() => {
    const n = items.length;
    const full = Math.abs(spread) >= 360;
    const step = n <= 1 ? 0 : spread / (full ? n : n - 1);
    const first = n === 1 && !full ? startAngle + spread / 2 : startAngle;
    return items.map((item, i) => {
      const a = ((first + step * i) * Math.PI) / 180;
      return { item, x: Math.round(Math.cos(a) * radius), y: Math.round(Math.sin(a) * radius) };
    });
  });

  function setOpen(value: boolean) {
    if (open === value) return;
    open = value;
    onOpenChange?.(value);
  }

  async function openMenu(focus: "first" | "last") {
    setOpen(true);
    await tick();
    focusItem(ring, focus === "first" ? 0 : -1);
  }

  function close() {
    setOpen(false);
    restoreFocus(triggerEl ?? null);
  }

  function choose(item: RadialMenuItem) {
    if (item.disabled) return;
    item.onselect?.();
    close();
  }

  function triggerKeys(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openMenu(e.key === "ArrowDown" ? "first" : "last");
    }
  }

  const keyboard = menuKeyboard(() => setOpen(false));

  // Round the arc: → behaves as ↓ (clockwise), ← as ↑.
  function ringKeys(e: KeyboardEvent) {
    const list = menuItems(ring);
    const i = list.indexOf(e.target as HTMLElement);
    if (e.key === "ArrowRight") focusItem(ring, i + 1);
    else if (e.key === "ArrowLeft") focusItem(ring, i - 1);
    else return keyboard(e, ring);
    e.preventDefault();
  }

  // The ring is centred on the trigger, in the top layer, and follows it.
  $effect(() => {
    const r = ring;
    const t = triggerEl;
    if (!open || !r || !t) return;
    try {
      r.showPopover?.();
    } catch {
      // Already open, or the Popover API is missing: it stays fixed.
    }
    const place = () => {
      const box = t.getBoundingClientRect();
      r.style.left = `${box.left + box.width / 2}px`;
      r.style.top = `${box.top + box.height / 2}px`;
    };
    place();
    const stop = autoUpdate(t, r, place, {
      elementResize: typeof ResizeObserver !== "undefined",
      layoutShift: typeof IntersectionObserver !== "undefined",
    });
    const remove = pushLayer({
      inside: () => [r, t],
      dismiss: (reason) => (reason === "escape" ? close() : setOpen(false)),
    });
    return () => {
      remove();
      stop();
      if (r.isConnected) {
        try {
          r.hidePopover?.();
        } catch {
          // Already closed.
        }
      }
    };
  });
</script>

<button
  bind:this={triggerEl}
  type="button"
  id={`${id}-trigger`}
  class={cn("ta-radial-trigger", open && "ta-radial-trigger--open", className)}
  aria-label={label}
  aria-haspopup="menu"
  aria-expanded={open}
  aria-controls={open ? `${id}-menu` : undefined}
  onclick={() => (open ? setOpen(false) : openMenu("first"))}
  onkeydown={triggerKeys}
>
  {#if children}
    {@render children({ open })}
  {:else}
    <Icon name="plus" size={20} class="ta-radial-plus" />
  {/if}
</button>

{#if open}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div
    bind:this={ring}
    id={`${id}-menu`}
    role="menu"
    aria-label={label}
    popover="manual"
    class="ta-radial"
    style:--ta-radial-radius={`${radius}px`}
    onkeydown={ringKeys}
    out:fade
  >
    {#each placed as { item, x, y }, i (i)}
      <button
        type="button"
        role="menuitem"
        tabindex="-1"
        class="ta-radial-item"
        aria-disabled={item.disabled ? "true" : undefined}
        style:--ta-radial-x={`${x}px`}
        style:--ta-radial-y={`${y}px`}
        style:--ta-radial-delay={`${i * stagger}ms`}
        data-side={y > 1 ? "below" : "above"}
        onclick={() => choose(item)}
      >
        <span class="ta-radial-dot" aria-hidden="true">
          {#if typeof item.icon === "string"}
            <Icon name={item.icon} size={18} />
          {:else if item.icon}
            {@render item.icon()}
          {:else}
            {item.label.slice(0, 1)}
          {/if}
        </span>
        <span class="ta-radial-label">{item.label}</span>
      </button>
    {/each}
  </div>
{/if}

<style>
  .ta-radial-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    color: rgb(var(--ta-on-accent));
    background: var(--ta-accent-fill, color-mix(in srgb, rgb(var(--ta-accent)) 88%, black));
    border: 1px solid rgb(var(--ta-accent) / 0.6);
    border-radius: 9999px;
    box-shadow: 0 0 20px -6px rgb(var(--ta-accent) / 0.7);
    cursor: pointer;
    outline: none;
    font: inherit;
  }
  .ta-radial-trigger:focus-visible { box-shadow: 0 0 0 2px rgb(var(--ta-bg)), 0 0 0 4px rgb(var(--ta-accent) / 0.6); }
  .ta-radial-trigger :global(.ta-radial-plus) {
    transition: transform var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out);
  }
  .ta-radial-trigger--open :global(.ta-radial-plus) { transform: rotate(45deg); }

  /* The ring: a zero-size point at the trigger's centre, in the top layer; only items take clicks. */
  .ta-radial {
    position: fixed;
    inset: auto;
    width: 0;
    height: 0;
    margin: 0;
    padding: 0;
    overflow: visible;
    background: none;
    border: none;
    pointer-events: none;
    z-index: 50;
    color: rgb(var(--ta-text));
    font: inherit;
  }

  .ta-radial-item {
    position: absolute;
    left: 0;
    top: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    padding: 0;
    color: inherit;
    background: none;
    border: none;
    font: inherit;
    cursor: pointer;
    pointer-events: auto;
    outline: none;
    /* Centred on its point of the arc (the dot's centre, 1.25rem from the top). */
    translate: calc(var(--ta-radial-x) - 50%) calc(var(--ta-radial-y) - 1.25rem);
  }
  .ta-radial-item[aria-disabled="true"] { opacity: 0.5; cursor: not-allowed; }

  .ta-radial-dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.5rem;
    height: 2.5rem;
    font-size: 0.875rem;
    font-weight: var(--ta-weight-strong, 600);
    background: rgb(var(--ta-float, var(--ta-surface)) / var(--ta-float-alpha, 1));
    -webkit-backdrop-filter: blur(var(--ta-float-blur, 0px));
    backdrop-filter: blur(var(--ta-float-blur, 0px));
    border: 1px solid rgb(var(--ta-float-edge, var(--ta-border)) / var(--ta-float-edge-alpha, 1));
    border-radius: 9999px;
    box-shadow: var(--ta-float-ring, 0 0 #0000), 0 10px 24px -10px rgb(0 0 0 / 0.55);
    transition:
      border-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out),
      box-shadow var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-radial-item:hover:not([aria-disabled="true"]) .ta-radial-dot,
  .ta-radial-item:focus-visible .ta-radial-dot {
    border-color: rgb(var(--ta-accent));
    box-shadow: 0 0 0 3px rgb(var(--ta-accent) / 0.35), 0 0 18px -4px rgb(var(--ta-accent) / 0.7);
  }

  /* The label is always written, so the item never depends on its icon alone. */
  .ta-radial-label {
    max-width: 8rem;
    padding: 0.125rem 0.4rem;
    font-size: var(--ta-text-xs, 0.75rem);
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    background: rgb(var(--ta-float, var(--ta-surface)) / var(--ta-float-alpha, 1));
    border: 1px solid rgb(var(--ta-float-edge, var(--ta-border)) / var(--ta-float-edge-alpha, 1));
    border-radius: var(--ta-radius-sm);
  }

  /* Enter and exit: each item travels out from the centre, one after another (@starting-style);
     the ring leaves with display / overlay allow-discrete while it fades. */
  .ta-radial {
    transition:
      opacity var(--ta-duration-exit, 150ms) var(--ta-ease-exit, ease-in),
      display var(--ta-duration-exit, 150ms) allow-discrete,
      overlay var(--ta-duration-exit, 150ms) allow-discrete;
  }
  .ta-radial:not(:popover-open) { opacity: 0; }
  .ta-radial-item {
    transition:
      translate var(--ta-duration-enter, 200ms) var(--ta-ease-spring, ease-out) var(--ta-radial-delay, 0ms),
      opacity var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out) var(--ta-radial-delay, 0ms),
      scale var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out) var(--ta-radial-delay, 0ms);
  }
  @starting-style {
    .ta-radial:popover-open { opacity: 0; }
    .ta-radial:popover-open .ta-radial-item { translate: -50% -1.25rem; opacity: 0; scale: 0.4; }
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-radial-item { transition: opacity var(--ta-duration-fast, 120ms) linear; transition-delay: 0ms; }
    @starting-style {
      .ta-radial:popover-open .ta-radial-item { translate: calc(var(--ta-radial-x) - 50%) calc(var(--ta-radial-y) - 1.25rem); scale: 1; }
    }
    .ta-radial-trigger :global(.ta-radial-plus) { transition: none; }
  }
  :global([data-tallao-motion="reduce"]) .ta-radial-item { transition: none; }

  @media (pointer: coarse) {
    .ta-radial-trigger { min-width: 3rem; min-height: 3rem; }
    .ta-radial-dot { width: 2.75rem; height: 2.75rem; }
  }
</style>
