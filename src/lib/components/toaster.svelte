<!--
  tallao — Toaster
  Where the `toast()` notifications appear. A named region with aria-live:
  a screen reader reads them without moving focus (errors, as an alert).
  Hovering or focusing a notification pauses its countdown (WCAG 2.2.1).
  It sits in the browser's top layer to stay above the rest of the page.
  `stacked`: the notifications pile up as cards behind the newest one, and fan out into a list
  while the pointer is over them or focus is inside (every countdown pauses meanwhile).
-->
<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { fade, rise } from "$lib/motion";
  import { cn } from "$lib/utils";
  import { toast, toasts, type Toast } from "$lib/toast.svelte";

  const L = useLabels();
  const {
    position = "bottom-right",
    label = L.notifications,
    dismissLabel = L.dismiss,
    stacked = false,
    visibleToasts = 3,
    class: className = "",
  }: {
    position?: "top-right" | "top-left" | "bottom-right" | "bottom-left" | "top-center" | "bottom-center";
    /** Name of the region. */
    label?: string;
    dismissLabel?: string;
    /** Piles the notifications behind the newest one; they fan out on hover or focus. */
    stacked?: boolean;
    /** With `stacked`: how many show at once (the rest wait, hidden, until older ones leave). */
    visibleToasts?: number;
    class?: string;
  } = $props();

  let region: HTMLElement | undefined = $state();
  let list: HTMLElement | undefined = $state();

  // ——— The stack ———
  // Fanned out while the pointer is over it or focus is inside; every countdown waits meanwhile.
  let expanded = $state(false);
  const held = $derived(stacked && expanded);
  // The natural height of each card (a card behind the front one is cut to the front's height).
  const heights: Record<number, number> = $state({});
  const GAP = 8;
  // Newest first: index 0 is the card in front.
  const order = $derived(toasts.map((t) => t.id).reverse());
  const offsets = $derived.by(() => {
    const at: Record<number, number> = {};
    let y = 0;
    for (const id of order) {
      at[id] = y;
      y += (heights[id] ?? 0) + GAP;
    }
    return at;
  });

  function setExpanded(open: boolean) {
    if (!stacked || open === expanded) return;
    expanded = open;
    for (const t of toasts) (open ? pause : start)(t);
  }

  /** Keeps a card's natural height (scroll height plus borders, so a cut card still reports it). */
  function measure(id: number) {
    return (node: HTMLElement) => {
      const read = () => {
        heights[id] = node.scrollHeight + node.offsetHeight - node.clientHeight;
      };
      read();
      if (typeof ResizeObserver !== "function") return;
      const observer = new ResizeObserver(read);
      observer.observe(node);
      return () => observer.disconnect();
    };
  }

  // Stacked cards are placed by a transform of their own: they leave with a fade, not a rise.
  const leave = (node: Element, _params: unknown, options?: { direction?: "in" | "out" | "both" }) =>
    stacked ? fade(node, {}, options) : rise(node, { y: 8 }, options);

  // Countdown per notification, pausable.
  const clocks = new Map<number, { remaining: number; since: number; timer?: ReturnType<typeof setTimeout> }>();

  function start(t: Toast) {
    const r = clocks.get(t.id) ?? { remaining: t.duration ?? 5000, since: 0 };
    clocks.set(t.id, r);
    // Already running (focus and pointer leave at the same time), or it never expires.
    if (r.timer || !Number.isFinite(r.remaining)) return;
    r.since = Date.now();
    r.timer = setTimeout(() => toast.dismiss(t.id), r.remaining);
  }

  function pause(t: Toast) {
    const r = clocks.get(t.id);
    if (!r?.timer) return;
    clearTimeout(r.timer);
    r.timer = undefined;
    r.remaining -= Date.now() - r.since;
  }

  // New notifications start their clock (or wait, while the stack is open); the ones that left
  // release theirs.
  $effect(() => {
    const alive = new Set(toasts.map((t) => t.id));
    for (const t of toasts) {
      if (clocks.has(t.id)) continue;
      if (held) clocks.set(t.id, { remaining: t.duration ?? 5000, since: 0 });
      else start(t);
    }
    for (const [id, r] of clocks) {
      if (!alive.has(id)) {
        clearTimeout(r.timer);
        clocks.delete(id);
        delete heights[id];
      }
    }
    if (!toasts.length) expanded = false;
  });

  // With notifications, the region moves to the top layer (and back to the very top with each new one).
  $effect(() => {
    const r = region;
    const n = toasts.length;
    if (!r || typeof r.showPopover !== "function") return;
    try {
      if (r.matches(":popover-open")) r.hidePopover();
      if (n > 0) r.showPopover();
    } catch {
      // No Popover API: the region stays fixed with its z-index.
    }
  });
</script>

<section
  bind:this={region}
  popover="manual"
  aria-label={label}
  class={cn("ta-toaster", `ta-toaster--${position}`, stacked && "ta-toaster--stacked", held && "ta-toaster--expanded", className)}
>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <ol
    bind:this={list}
    class="ta-toaster-list"
    aria-live="polite"
    onpointerenter={() => setExpanded(true)}
    onpointerleave={() => {
      if (!list?.contains(document.activeElement)) setExpanded(false);
    }}
    onfocusin={() => setExpanded(true)}
    onfocusout={(e) => {
      if (!list?.contains(e.relatedTarget as Node | null)) setExpanded(false);
    }}
  >
    {#each toasts as t, index (t.id)}
      {@const depth = toasts.length - 1 - index}
      {@const hidden = stacked && depth >= visibleToasts}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <li
        out:leave
        {@attach measure(t.id)}
        class={cn(
          "ta-toast",
          `ta-toast--${t.variant}`,
          stacked && !held && depth > 0 && "ta-toast--behind",
          hidden && "ta-toast--waiting"
        )}
        style:--ta-stack-depth={stacked ? depth : undefined}
        style:--ta-stack-offset={stacked ? `${offsets[t.id] ?? 0}px` : undefined}
        style:--ta-stack-front={stacked ? `${heights[order[0]] ?? 0}px` : undefined}
        style:z-index={stacked ? toasts.length - depth : undefined}
        inert={hidden}
        role={t.variant === "error" ? "alert" : undefined}
        onpointerenter={() => !stacked && pause(t)}
        onpointerleave={() => !stacked && start(t)}
        onfocusin={() => !stacked && pause(t)}
        onfocusout={() => !stacked && start(t)}
      >
        <div class="ta-toast-body">
          <p class="ta-toast-message">{t.message}</p>
          {#if t.description}<p class="ta-toast-detail">{t.description}</p>{/if}
        </div>
        {#if t.action}
          <button
            type="button"
            class="ta-toast-action"
            onclick={() => {
              t.action?.onClick();
              toast.dismiss(t.id);
            }}>{t.action.label}</button
          >
        {/if}
        <button type="button" class="ta-toast-close" aria-label={dismissLabel} onclick={() => toast.dismiss(t.id)}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
        </button>
      </li>
    {/each}
  </ol>
</section>

<style>
  .ta-toaster {
    position: fixed;
    inset: auto;
    margin: 0;
    padding: 0;
    z-index: 70;
    width: min(24rem, calc(100vw - 2rem));
    background: transparent;
    border: none;
    overflow: visible;
    color: inherit;
  }

  /* Above a BottomNav (it sets --ta-bottom-nav-offset while it is shown) and the safe areas. */
  .ta-toaster {
    --ta-toaster-bottom: calc(1rem + var(--ta-bottom-nav-offset, env(safe-area-inset-bottom, 0px)));
    --ta-toaster-top: calc(1rem + env(safe-area-inset-top, 0px));
  }
  .ta-toaster--bottom-right { right: 1rem; bottom: var(--ta-toaster-bottom); }
  .ta-toaster--bottom-left { left: 1rem; bottom: var(--ta-toaster-bottom); }
  .ta-toaster--top-right { right: 1rem; top: var(--ta-toaster-top); }
  .ta-toaster--top-left { left: 1rem; top: var(--ta-toaster-top); }
  .ta-toaster--top-center { top: var(--ta-toaster-top); left: 50%; transform: translateX(-50%); }
  .ta-toaster--bottom-center { bottom: var(--ta-toaster-bottom); left: 50%; transform: translateX(-50%); }

  .ta-toaster-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ta-toast {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0.75rem 0.875rem;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-float, var(--ta-surface)) / var(--ta-float-alpha, 1));
    -webkit-backdrop-filter: blur(var(--ta-float-blur, 0px));
    backdrop-filter: blur(var(--ta-float-blur, 0px));
    border: 1px solid rgb(var(--ta-float-edge, var(--ta-border)) / var(--ta-float-edge-alpha, 1));
    border-left-width: 3px;
    border-radius: var(--ta-radius);
    box-shadow: var(--ta-float-ring, 0 0 #0000), 0 12px 32px -8px rgb(0 0 0 / 0.45);
    /* Enter: from @starting-style when it is added. Exit: a Svelte out transition (the node
       leaves the DOM), while the region stays painted until it ends. */
    transition:
      opacity var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out),
      transform var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out);
  }
  @starting-style {
    .ta-toast { opacity: 0; transform: translateY(8px); }
  }

  /* ——— Stacked ———
     Every card sits in the same grid cell, aligned to the edge the toaster grows from. Behind the
     front one each card steps back (a little higher or lower, a little smaller) and is cut to the
     front card's height, so only its edge shows. Open, each moves by the heights of the cards in
     front of it. Only transform and opacity animate; the cut height snaps. */
  .ta-toaster--stacked {
    --ta-stack-dir: -1;
    --ta-stack-origin: center bottom;
  }
  .ta-toaster--stacked:is(.ta-toaster--top-right, .ta-toaster--top-left, .ta-toaster--top-center) {
    --ta-stack-dir: 1;
    --ta-stack-origin: center top;
  }
  .ta-toaster--stacked .ta-toaster-list {
    display: grid;
    align-items: end;
  }
  .ta-toaster--stacked:is(.ta-toaster--top-right, .ta-toaster--top-left, .ta-toaster--top-center) .ta-toaster-list {
    align-items: start;
  }
  .ta-toaster--stacked .ta-toast {
    grid-area: 1 / 1;
    position: relative;
    transform-origin: var(--ta-stack-origin);
    transform: translateY(calc(var(--ta-stack-dir) * var(--ta-stack-depth, 0) * 0.625rem)) scale(calc(1 - var(--ta-stack-depth, 0) * 0.05));
  }
  .ta-toaster--stacked .ta-toast--behind {
    height: var(--ta-stack-front);
    overflow: hidden;
  }
  .ta-toaster--stacked .ta-toast > * {
    transition: opacity var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out);
  }
  .ta-toaster--stacked .ta-toast--behind > * { opacity: 0; }
  .ta-toaster--stacked .ta-toast--waiting {
    opacity: 0;
    pointer-events: none;
  }
  .ta-toaster--expanded .ta-toast {
    transform: translateY(calc(var(--ta-stack-dir) * var(--ta-stack-offset, 0px)));
  }
  /* The gap between open cards still belongs to the stack, so crossing it does not close it. */
  .ta-toaster--expanded .ta-toast::before {
    content: "";
    position: absolute;
    inset-inline: 0;
    bottom: 100%;
    height: 0.5rem;
  }
  .ta-toaster--expanded:is(.ta-toaster--top-right, .ta-toaster--top-left, .ta-toaster--top-center) .ta-toast::before {
    top: 100%;
    bottom: auto;
  }
  @starting-style {
    .ta-toaster--stacked .ta-toast {
      opacity: 0;
      transform: translateY(calc(var(--ta-stack-dir) * -2 * var(--ta-motion-distance, 8px))) scale(var(--ta-motion-scale, 0.96));
    }
  }

  .ta-toast--success { border-left-color: rgb(var(--ta-success)); }
  .ta-toast--error { border-left-color: rgb(var(--ta-danger)); }
  .ta-toast--warning { border-left-color: rgb(var(--ta-warning)); }
  .ta-toast--info { border-left-color: rgb(var(--ta-info)); }

  .ta-toast-body { flex: 1; min-width: 0; }
  .ta-toast-message { margin: 0; font-size: 0.875rem; font-weight: 500; }
  .ta-toast-detail { margin: 0.125rem 0 0; font-size: 0.8125rem; color: rgb(var(--ta-text-dim)); }

  .ta-toast-action {
    padding: 0.25rem 0.5rem;
    font: inherit;
    font-size: var(--ta-text-xs, 0.75rem);
    font-weight: var(--ta-weight-strong, 600);
    color: rgb(var(--ta-accent-hover));
    background: none;
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-sm);
    cursor: pointer;
  }

  .ta-toast-close {
    padding: 0.125rem;
    color: rgb(var(--ta-text-dim));
    background: none;
    border: none;
    border-radius: var(--ta-radius-sm);
    cursor: pointer;
  }
  .ta-toast-close:hover { color: rgb(var(--ta-text)); }
  .ta-toast-action:focus-visible,
  .ta-toast-close:focus-visible { outline: 2px solid rgb(var(--ta-accent) / 0.6); outline-offset: 2px; }

  /* The last toast's exit: the region leaves the top layer when the list empties, so the
     browser keeps it painted (display and overlay, allow-discrete) while the toast fades. */
  .ta-toaster {
    transition:
      display var(--ta-duration-exit, 150ms) allow-discrete,
      overlay var(--ta-duration-exit, 150ms) allow-discrete;
  }

  @media (prefers-reduced-motion: reduce) {
    @starting-style {
      .ta-toast { transform: none; }
    }
  }
  @media (pointer: coarse) {
    .ta-toast-action { min-height: 2.75rem; padding: 0.25rem 0.75rem; }
    .ta-toast-close { position: relative; }
    .ta-toast-close::after { content: ""; position: absolute; top: 50%; left: 50%; width: max(100%, 2.75rem); height: max(100%, 2.75rem); transform: translate(-50%, -50%); }
  }
</style>
