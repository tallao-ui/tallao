<!--
  tallao — SlideToConfirm
  A track with a handle to drag to the far end: past `threshold` (0.9 of the way by default) the
  handle completes the slide by itself and `onconfirm` fires; let go before it and the handle
  springs back. For an action a stray tap must not trigger.
  - The handle is a slider (the WAI-ARIA APG "slider" pattern) from 0 to 100, named by `label`
    ("Slide to confirm" by default): → or ↑ move it a quarter of the way, ← or ↓ back, End
    completes it, Home resets it; reaching the end by arrows completes it too. Once done its
    value text says "Confirmed" (`confirmedLabel`).
  - `resetAfter` (ms) puts the handle back at the start that long after it completes; without
    it the slider stays done until `reset()` is called or the component is remounted.
  - `disabled`: greyed, out of the tab order, and `aria-disabled` on the slider.
  - Reduced motion: the handle jumps instead of springing; dragging still works.
  - On the server it renders the idle track; dragging needs JavaScript.

    <SlideToConfirm label="Slide to publish" onconfirm={publish} resetAfter={2000} />
-->
<script lang="ts">
  import { onDestroy } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  interface Props {
    /** Accessible name of the slider, also written on the track. */
    label?: string;
    /** What the slider says once it is done. */
    confirmedLabel?: string;
    /** How far (0 to 1) the handle must go before it completes by itself. */
    threshold?: number;
    /** Puts the handle back at the start this many ms after it completes. */
    resetAfter?: number;
    disabled?: boolean;
    tone?: "default" | "danger";
    class?: string;
    onconfirm?: () => void;
    /** Drawing inside the handle (an arrow by default). */
    handle?: import("svelte").Snippet<[{ done: boolean }]>;
  }

  const {
    label,
    confirmedLabel,
    threshold = 0.9,
    resetAfter,
    disabled = false,
    tone = "default",
    class: className = "",
    onconfirm,
    handle,
  }: Props = $props();

  const L = useLabels();

  /** 0 to 1. */
  let value = $state(0);
  let done = $state(false);
  let dragging = $state(false);
  let track: HTMLElement | undefined = $state();
  let knob: HTMLElement | undefined = $state();
  let grab = 0;
  let resetTimer: ReturnType<typeof setTimeout> | undefined;

  const name = $derived(label ?? L.slideToConfirm);
  const percent = $derived(Math.round(value * 100));

  function complete() {
    value = 1;
    if (done) return;
    done = true;
    onconfirm?.();
    clearTimeout(resetTimer);
    if (resetAfter !== undefined) resetTimer = setTimeout(reset, resetAfter);
  }

  /** Puts the handle back at the start. */
  export function reset() {
    clearTimeout(resetTimer);
    done = false;
    value = 0;
  }

  function setValue(v: number) {
    value = Math.min(1, Math.max(0, v));
    if (value >= 1 || value >= threshold) complete();
  }

  /** The room the handle can travel, in px, and where the track starts. */
  function geometry() {
    const t = track!.getBoundingClientRect();
    const k = knob!.getBoundingClientRect();
    return { left: t.left, room: Math.max(1, t.width - k.width) };
  }

  function onpointerdown(e: PointerEvent) {
    if (disabled || done || e.button !== 0 || !track || !knob) return;
    e.preventDefault();
    knob.focus();
    try {
      knob.setPointerCapture?.(e.pointerId);
    } catch {
      // A synthetic pointer has nothing to capture.
    }
    const { left, room } = geometry();
    grab = e.clientX - (left + value * room);
    dragging = true;
  }

  function onpointermove(e: PointerEvent) {
    if (!dragging) return;
    const { left, room } = geometry();
    value = Math.min(1, Math.max(0, (e.clientX - grab - left) / room));
    if (value >= threshold) {
      dragging = false;
      complete();
    }
  }

  function onpointerup() {
    if (!dragging) return;
    dragging = false;
    if (value >= threshold) complete();
    else value = 0;
  }

  function onkeydown(e: KeyboardEvent) {
    if (disabled) return;
    const step = 0.25;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      if (!done) setValue(value + step);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      if (!done) setValue(value - step);
    } else if (e.key === "End") complete();
    else if (e.key === "Home") reset();
    else return;
    e.preventDefault();
  }

  onDestroy(() => clearTimeout(resetTimer));
</script>

<div
  bind:this={track}
  class={cn("ta-slide", `ta-slide--${tone}`, done && "ta-slide--done", dragging && "ta-slide--dragging", disabled && "ta-slide--off", className)}
  style:--ta-slide-value={value}
>
  <span class="ta-slide-fill" aria-hidden="true"></span>
  <span class="ta-slide-text" aria-hidden="true">{done ? (confirmedLabel ?? L.confirmed) : name}</span>
  <div
    bind:this={knob}
    class="ta-slide-handle"
    role="slider"
    tabindex={disabled ? -1 : 0}
    aria-label={name}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={percent}
    aria-valuetext={done ? (confirmedLabel ?? L.confirmed) : `${percent}%`}
    aria-disabled={disabled ? "true" : undefined}
    aria-orientation="horizontal"
    {onkeydown}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
  >
    {#if handle}
      {@render handle({ done })}
    {:else}
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        {#if done}<path d="M5 12.5l4.5 4.5L19 7.5" />{:else}<path d="M5 12h14M13 6l6 6-6 6" />{/if}
      </svg>
    {/if}
  </div>
</div>

<style>
  .ta-slide {
    --ta-slide-tone: var(--ta-accent);
    --ta-slide-knob: 2.5rem;
    --ta-slide-pad: 0.25rem;
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    max-width: 22rem;
    height: calc(var(--ta-slide-knob) + 2 * var(--ta-slide-pad));
    padding: var(--ta-slide-pad);
    box-sizing: border-box;
    overflow: hidden;
    background: rgb(var(--ta-surface) / 0.7);
    border: 1px solid rgb(var(--ta-slide-tone) / 0.4);
    border-radius: 9999px;
    user-select: none;
    -webkit-user-select: none;
  }
  .ta-slide--danger { --ta-slide-tone: var(--ta-danger); }
  .ta-slide--off { opacity: 0.5; }
  .ta-slide--done { border-color: rgb(var(--ta-success) / 0.6); }

  /* The covered part of the track, up to the handle's centre. */
  .ta-slide-fill {
    position: absolute;
    inset: 0;
    width: calc(var(--ta-slide-pad) + var(--ta-slide-knob) / 2 + (100% - var(--ta-slide-knob) - 2 * var(--ta-slide-pad)) * var(--ta-slide-value));
    background: linear-gradient(90deg, rgb(var(--ta-slide-tone) / 0.12), rgb(var(--ta-slide-tone) / 0.32));
    border-radius: inherit;
    transition: width var(--ta-duration-move, 240ms) var(--ta-ease-spring, ease-out);
  }
  .ta-slide--done .ta-slide-fill { background: rgb(var(--ta-success) / 0.25); }

  .ta-slide-text {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding-inline: calc(var(--ta-slide-knob) + 0.75rem);
    font-size: 0.8125rem;
    font-weight: 500;
    letter-spacing: 0.02em;
    color: rgb(var(--ta-text-dim));
    pointer-events: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ta-slide-handle {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: var(--ta-slide-knob);
    height: var(--ta-slide-knob);
    color: rgb(var(--ta-on-accent));
    background: var(--ta-accent-fill, color-mix(in srgb, rgb(var(--ta-slide-tone)) 80%, black));
    border-radius: 9999px;
    box-shadow: 0 0 16px -4px rgb(var(--ta-slide-tone) / 0.7);
    cursor: grab;
    touch-action: none;
    outline: none;
    transform: translateX(calc((100cqw - 100%) * var(--ta-slide-value)));
    transition: transform var(--ta-duration-move, 240ms) var(--ta-ease-spring, ease-out);
  }
  .ta-slide { container-type: inline-size; }
  .ta-slide--danger .ta-slide-handle { background: rgb(var(--ta-danger)); color: rgb(var(--ta-on-danger)); }
  .ta-slide--done .ta-slide-handle { background: rgb(var(--ta-success)); color: rgb(var(--ta-on-success)); }
  .ta-slide--off .ta-slide-handle { cursor: not-allowed; }
  .ta-slide-handle:focus-visible { box-shadow: 0 0 0 2px rgb(var(--ta-bg)), 0 0 0 4px rgb(var(--ta-slide-tone) / 0.7); }

  /* While the finger or pointer holds it, the handle follows with no lag. */
  .ta-slide--dragging .ta-slide-handle,
  .ta-slide--dragging .ta-slide-fill { transition: none; cursor: grabbing; }

  @media (prefers-reduced-motion: reduce) {
    .ta-slide-handle,
    .ta-slide-fill { transition: none; }
  }

  @media (pointer: coarse) {
    .ta-slide { --ta-slide-knob: 2.75rem; }
    .ta-slide-handle { min-width: 2.75rem; min-height: 2.75rem; }
  }
</style>
