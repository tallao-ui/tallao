<!--
  tallao — HoldToConfirm
  A button that acts only when held: a fill runs across it while the pointer, Space or Enter is
  held down, and when it reaches the end (`duration`, 1500 ms by default) `onconfirm` fires.
  Released early, the fill drains back and nothing happens. For a destructive or costly action
  where a second dialog would be too much.
  - A native <button>: Tab reaches it; Space or Enter held down fills it (a key repeat does not
    restart it), letting go or losing focus drains it. A plain click does nothing.
  - Screen readers hear the hint (`hint`, "Press and hold to confirm" by default) as the
    button's description (aria-describedby).
  - `tone="danger"` paints it and its fill in the danger tone; the label stays the cue.
  - The `icon` snippet gives a small shake when the hold starts (tallao/motion `shake`).
  - Reduced motion: the fill moves in four steps with no animation; holding still works.
  - On the server it renders the idle button; nothing runs until it is held.

    <HoldToConfirm tone="danger" onconfirm={remove}>Delete server</HoldToConfirm>
-->
<script lang="ts">
  import { onDestroy } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { prefersReducedMotion, shake } from "$lib/motion";
  import { cn } from "$lib/utils";

  interface Props {
    /** How long it must be held, in ms. */
    duration?: number;
    tone?: "default" | "danger";
    disabled?: boolean;
    /** What screen readers hear as the button's description. */
    hint?: string;
    class?: string;
    /** Fires once the fill reaches the end. */
    onconfirm?: () => void;
    /** Small drawing before the text; it shakes when the hold starts. */
    icon?: import("svelte").Snippet;
    /** The button text. */
    children?: import("svelte").Snippet;
    /** Any other attribute (aria-*, data-*) goes to the <button>. */
    [key: string]: unknown;
  }

  const {
    duration = 1500,
    tone = "default",
    disabled = false,
    hint,
    class: className = "",
    onconfirm,
    icon,
    children,
    ...rest
  }: Props = $props();

  const L = useLabels();
  const id = $props.id();

  /** How full it is, 0 to 1. */
  let progress = $state(0);
  let holding = $state(false);
  let iconEl: HTMLElement | undefined = $state();
  let frame = 0;
  let doneTimer: ReturnType<typeof setTimeout> | undefined;
  let startedAt = 0;
  let from = 0;

  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const nextFrame = (fn: () => void) =>
    typeof requestAnimationFrame === "function" ? requestAnimationFrame(fn) : (setTimeout(fn, 16) as unknown as number);
  const cancelFrame = (handle: number) =>
    typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(handle) : clearTimeout(handle);

  function stopLoop() {
    cancelFrame(frame);
    clearTimeout(doneTimer);
  }

  // Under reduced motion the fill jumps in quarters instead of running smoothly.
  const shown = (p: number) => (prefersReducedMotion() ? Math.floor(p * 4) / 4 : p);

  function start() {
    if (disabled || holding) return;
    stopLoop();
    holding = true;
    from = progress;
    startedAt = now();
    shake(iconEl, { distance: 2 });
    const remaining = duration * (1 - from);
    // The timer is what confirms; the frames only draw the fill.
    doneTimer = setTimeout(finish, remaining);
    const tickFill = () => {
      if (!holding) return;
      progress = shown(Math.min(1, from + (now() - startedAt) / duration));
      frame = nextFrame(tickFill);
    };
    frame = nextFrame(tickFill);
  }

  function finish() {
    stopLoop();
    holding = false;
    progress = 1;
    onconfirm?.();
    // A beat at full, then it empties for the next time.
    doneTimer = setTimeout(() => (progress = 0), 400);
  }

  /** Let go early: the fill drains back to empty, three times faster than it filled. */
  function release() {
    if (!holding) return;
    stopLoop();
    holding = false;
    if (prefersReducedMotion()) {
      progress = 0;
      return;
    }
    const top = progress;
    const drainFor = Math.max(1, (duration / 3) * top);
    const t0 = now();
    const drain = () => {
      progress = Math.max(0, top * (1 - (now() - t0) / drainFor));
      if (progress > 0) frame = nextFrame(drain);
    };
    frame = nextFrame(drain);
  }

  const isHoldKey = (e: KeyboardEvent) => e.key === " " || e.key === "Enter";

  function onkeydown(e: KeyboardEvent) {
    if (!isHoldKey(e)) return;
    // No click and no form submission: holding is the only way to act.
    e.preventDefault();
    if (!e.repeat) start();
  }

  function onkeyup(e: KeyboardEvent) {
    if (!isHoldKey(e)) return;
    e.preventDefault();
    release();
  }

  function onpointerdown(e: PointerEvent) {
    if (e.button !== 0) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      // A synthetic pointer has nothing to capture.
    }
    start();
  }

  onDestroy(stopLoop);
</script>

<button
  {...rest}
  type="button"
  class={cn("ta-hold", `ta-hold--${tone}`, holding && "ta-hold--holding", className)}
  {disabled}
  aria-describedby={`${id}-hint`}
  style:--ta-hold-progress={progress}
  {onkeydown}
  {onkeyup}
  {onpointerdown}
  onpointerup={release}
  onpointercancel={release}
  onlostpointercapture={release}
  onblur={release}
  oncontextmenu={(e) => holding && e.preventDefault()}
>
  <span class="ta-hold-fill" aria-hidden="true"></span>
  {#if icon}<span class="ta-hold-icon" bind:this={iconEl} aria-hidden="true">{@render icon()}</span>{/if}
  <span class="ta-hold-label">{@render children?.()}</span>
  <span class="ta-hold-hint" id={`${id}-hint`}>{hint ?? L.holdToConfirm}</span>
</button>

<style>
  .ta-hold {
    --ta-hold-tone: var(--ta-accent);
    position: relative;
    isolation: isolate;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 0.5rem 1rem;
    overflow: hidden;
    font: inherit;
    font-size: 0.875rem;
    font-weight: 500;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-hold-tone) / 0.1);
    border: 1px solid rgb(var(--ta-hold-tone) / 0.45);
    border-radius: var(--ta-radius);
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    touch-action: manipulation;
    outline: none;
    transition:
      border-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out),
      box-shadow var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-hold--danger { --ta-hold-tone: var(--ta-danger); }

  .ta-hold:hover:not(:disabled) { border-color: rgb(var(--ta-hold-tone) / 0.75); }
  .ta-hold:focus-visible { box-shadow: 0 0 0 2px rgb(var(--ta-bg)), 0 0 0 4px rgb(var(--ta-hold-tone) / 0.6); }
  .ta-hold--holding { box-shadow: 0 0 18px -6px rgb(var(--ta-hold-tone) / 0.7); }
  .ta-hold:disabled { opacity: 0.5; cursor: not-allowed; }

  /* The fill: scaled from the left by the progress, drawn behind the text. */
  .ta-hold-fill {
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(90deg, rgb(var(--ta-hold-tone) / 0.35), rgb(var(--ta-hold-tone) / 0.55));
    transform: scaleX(var(--ta-hold-progress, 0));
    transform-origin: left center;
  }
  :global([dir="rtl"]) .ta-hold-fill { transform-origin: right center; }

  .ta-hold-icon { display: inline-flex; }

  /* Read out as the description, never shown. */
  .ta-hold-hint {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-hold { transition: none; }
  }

  @media (pointer: coarse) {
    .ta-hold { min-height: 2.75rem; min-width: 2.75rem; font-size: 1rem; }
  }
</style>
