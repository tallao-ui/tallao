<!--
  tallao — HoverCard
  A preview card for a trigger (a member, a link, a channel): like Tooltip, but with rich content
  (an avatar, a few lines, a link). It opens after `delay` when the pointer rests on the trigger,
  and at once when the trigger gets keyboard focus; it stays open while the pointer is over the
  card or focus is inside it, and closes shortly after both leave (`closeDelay`). Escape closes it
  (WCAG 1.4.13: dismissible, hoverable, persistent).
  - The trigger is a snippet that receives the props it must carry, as in Popover and Tooltip:
    `{#snippet trigger(props)}<a {...props} href="/u/ana">Ana</a>{/snippet}`. While the card is
    open the trigger is described by it (aria-describedby).
  - The card sits right after the trigger in the DOM, so Tab goes from the trigger into any link
    the card holds. It is supplementary: everything in it must also be reachable another way.
  - It floats in the top layer (popover + the floating-layer contract: the float surface tokens,
    `@starting-style` enter, `allow-discrete` exit), positioned with `placement`.
  - On the server only the trigger is rendered.

    <HoverCard>
      {#snippet trigger(props)}<a {...props} href="/u/ana">@ana</a>{/snippet}
      <Avatar name="Ana Ruiz" /> <p>Moderator since 2021</p>
    </HoverCard>
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { createAttachmentKey } from "svelte/attachments";

  import { pushLayer } from "$lib/internal/layers";
  import { anchor, type Placement } from "$lib/internal/position";
  import { fade } from "$lib/motion";
  import { cn } from "$lib/utils";

  import type { TriggerProps } from "./popover.svelte";

  interface Props {
    open?: boolean;
    placement?: Placement;
    /** Wait before opening on hover, in ms (focus opens it at once). */
    delay?: number;
    /** Wait before closing once the pointer and focus have left, in ms. */
    closeDelay?: number;
    /** Accessible name of the card, when its content has no heading to name it. */
    ariaLabel?: string;
    class?: string;
    onOpenChange?: (open: boolean) => void;
    trigger: import("svelte").Snippet<[TriggerProps]>;
    children?: import("svelte").Snippet;
  }

  let {
    open = $bindable(false),
    placement = "bottom",
    delay = 500,
    closeDelay = 200,
    ariaLabel,
    class: className = "",
    onOpenChange,
    trigger,
    children,
  }: Props = $props();

  const id = $props.id();
  let triggerEl: HTMLElement | null = $state(null);
  let card: HTMLElement | undefined = $state();
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  function setOpen(value: boolean) {
    if (open === value) return;
    open = value;
    onOpenChange?.(value);
  }

  function show(wait: number) {
    clearTimeout(hideTimer);
    clearTimeout(showTimer);
    if (wait <= 0) setOpen(true);
    else showTimer = setTimeout(() => setOpen(true), wait);
  }

  function hide() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => setOpen(false), closeDelay);
  }

  const keep = () => clearTimeout(hideTimer);

  // Focus moving between the trigger and the card keeps it open.
  function onfocusout(e: FocusEvent) {
    const next = e.relatedTarget as Node | null;
    if (next && (triggerEl?.contains(next) || card?.contains(next))) return;
    hide();
  }

  const triggerProps = $derived({
    "aria-describedby": open ? `${id}-card` : undefined,
    onpointerenter: (e: PointerEvent) => {
      // A finger has no hover: a tap acts on the trigger itself.
      if (e.pointerType !== "touch") show(delay);
    },
    onpointerleave: hide,
    onfocus: () => show(0),
    onblur: onfocusout,
    [createAttachmentKey()]: (node: HTMLElement) => {
      triggerEl = node;
      return () => {
        if (triggerEl === node) triggerEl = null;
      };
    },
  });

  $effect(() => {
    const c = card;
    const a = triggerEl;
    if (!open || !c || !a) return;
    const release = anchor(a, c, { placement, gap: 8 });
    // Escape closes it; a click elsewhere passes through (the pointer leaving already closes it).
    const remove = pushLayer({ inside: () => [a, c], dismiss: () => setOpen(false), escapeOnly: true });
    return () => {
      remove();
      release();
    };
  });

  onDestroy(() => {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
  });
</script>

{@render trigger(triggerProps)}

{#if open}
  <div
    bind:this={card}
    id={`${id}-card`}
    popover="manual"
    role="group"
    aria-label={ariaLabel}
    class={cn("ta-hover-card", className)}
    onpointerenter={keep}
    onpointerleave={hide}
    onfocusin={keep}
    {onfocusout}
    out:fade
  >
    {@render children?.()}
  </div>
{/if}

<style>
  .ta-hover-card {
    position: fixed;
    inset: auto;
    margin: 0;
    z-index: 55;
    width: max-content;
    min-width: 12rem;
    max-width: min(20rem, calc(100vw - 1rem));
    padding: 0.875rem 1rem;
    overflow: visible;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-float, var(--ta-surface)) / var(--ta-float-alpha, 1));
    -webkit-backdrop-filter: blur(var(--ta-float-blur, 0px));
    backdrop-filter: blur(var(--ta-float-blur, 0px));
    border: 1px solid rgb(var(--ta-float-edge, var(--ta-border)) / var(--ta-float-edge-alpha, 1));
    border-radius: var(--ta-radius-lg);
    box-shadow: var(--ta-float-ring, 0 0 #0000), 0 14px 36px -10px rgb(0 0 0 / 0.5);
    font: inherit;
    font-size: 0.875rem;
  }

  /* Enter and exit. It rises in from @starting-style when it opens; when it closes, the browser
     keeps it painted in the top layer (display and overlay, allow-discrete) while it fades out.
     Reduced motion: no movement, and the duration tokens drop to nothing. */
  .ta-hover-card {
    transform-origin: var(--ta-anchor-origin, center);
    transition:
      opacity var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out),
      transform var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out),
      display var(--ta-duration-exit, 150ms) allow-discrete,
      overlay var(--ta-duration-exit, 150ms) allow-discrete;
  }
  .ta-hover-card:not(:popover-open) {
    opacity: 0;
    transform: translateY(2px) scale(0.98);
    transition-duration: var(--ta-duration-exit, 150ms);
    transition-timing-function: var(--ta-ease-exit, ease-in);
  }
  @starting-style {
    .ta-hover-card:popover-open { opacity: 0; transform: translateY(4px) scale(0.98); }
  }
  @media (prefers-reduced-motion: reduce) {
    .ta-hover-card:not(:popover-open) { transform: none; }
    @starting-style {
      .ta-hover-card:popover-open { transform: none; }
    }
  }
</style>
