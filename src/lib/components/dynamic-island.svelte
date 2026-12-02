<!--
  tallao — DynamicIsland
  A pill that sits in a top bar and tells what runs now: a dot and a short text or timer when
  compact, a snippet of rich content (progress, actions) when expanded. Its width and height follow
  the content with a spring from the motion tokens.

    <DynamicIsland activities={[{ id: "deploy", label: "Deploying", detail: "02:14", progress: 0.4 }]}>
      {#snippet children(activity)}<p>{activity.label}</p>{/snippet}
      {#snippet actions(activity)}<Button size="sm" onclick={() => stop(activity.id)}>Stop</Button>{/snippet}
    </DynamicIsland>

  - The pill is a disclosure button (WAI-ARIA APG disclosure): `aria-expanded`, `aria-controls`
    pointing at the panel. Pressing it toggles `expanded` (bindable); Escape anywhere inside
    collapses it and returns focus to the pill.
  - `activities` is a queue. With more than one, the pill cycles through them every `cycle` ms
    (paused while it is hovered, focused or expanded, and at the "calm" and "reduce" motion levels:
    it is motion nobody asked for). The expanded panel shows "1 of 3" and a Next button, so every
    activity is reachable without waiting.
  - A polite live region announces an activity when it appears or its label changes (not when
    only its `detail` ticks, so a timer stays quiet); the cycling itself is never announced.
  - `children(activity)` replaces the panel's default body (label, detail, a progress bar when
    `progress` is set); `compact(activity)` replaces the pill's text; `actions(activity)` sits under
    the body. With no activities it renders nothing.
  - Reduced motion: no morph (the size jumps), no cross-fade, the dot does not pulse; the calm
    level stops the dot's pulse (an ambient loop).
  - Server: renders the compact pill and the collapsed panel (`hidden`) with the first activity.
-->
<script lang="ts" module>
  export interface IslandActivity {
    id: string;
    /** Short text for the pill ("Deploying"). */
    label: string;
    /** A timer or a figure beside it ("02:14", "3 / 8"). */
    detail?: string;
    /** 0 to 1: draws a progress bar in the default expanded body. */
    progress?: number;
    tone?: "accent" | "accent-2" | "success" | "warning" | "danger" | "info";
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { untrack } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { motion } from "$lib/motion";
  import { cn } from "$lib/utils";

  const L = useLabels();

  interface Props {
    /** What runs now; the first one shows first. */
    activities: IslandActivity[];
    /** Whether the panel is open (bindable). */
    expanded?: boolean;
    /** Milliseconds each activity shows when several run. 0 never cycles. */
    cycle?: number;
    /** Name of the island's group; defaults to the kit's "Live activity". */
    label?: string;
    /** Name of the Next button; defaults to the kit's "Next activity". */
    nextLabel?: string;
    /** Replaces the pill's text. */
    compact?: Snippet<[IslandActivity]>;
    /** Replaces the panel's default body. */
    children?: Snippet<[IslandActivity]>;
    /** Controls under the panel's body. */
    actions?: Snippet<[IslandActivity]>;
    onexpandedchange?: (expanded: boolean) => void;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  let {
    activities,
    expanded = $bindable(false),
    cycle = 4000,
    label,
    nextLabel,
    compact,
    children,
    actions,
    onexpandedchange,
    class: className = "",
    ...rest
  }: Props = $props();

  const id = $props.id();
  let index = $state(0);
  let paused = $state(false);
  let pill = $state<HTMLButtonElement>();
  let innerW = $state(0);
  let innerH = $state(0);
  let announcement = $state("");

  const count = $derived(activities.length);
  const current = $derived(count ? activities[Math.min(index, count - 1)] : undefined);
  const percent = $derived(current?.progress == null ? null : Math.round(Math.min(1, Math.max(0, current.progress)) * 100));

  function setExpanded(next: boolean) {
    if (expanded === next) return;
    expanded = next;
    onexpandedchange?.(next);
  }

  function next() {
    if (count > 1) index = (Math.min(index, count - 1) + 1) % count;
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && expanded) {
      event.stopPropagation();
      setExpanded(false);
      pill?.focus();
    }
  }

  // Cycles the queue: only with several activities, while nobody looks at it, at the "full" level.
  $effect(() => {
    if (count < 2 || !cycle || paused || expanded || !motion.ambient) return;
    const timer = setInterval(next, Math.max(1000, cycle));
    return () => clearInterval(timer);
  });

  // Announces an activity that appears or changes; cycling is never announced.
  // The first set (what the page loaded with) is not announced.
  let seen: Map<string, string> | null = null;
  $effect(() => {
    // Keyed on the label only: a ticking `detail` (a timer) would otherwise speak every second.
    const now = new Map(activities.map((a) => [a.id, a.label]));
    untrack(() => {
      if (seen) for (const a of activities) if (seen.get(a.id) !== a.label) announcement = [a.label, a.detail].filter(Boolean).join(", ");
      seen = now;
    });
  });

  // Only a measured size is set: on the server and before measuring, the pill sizes itself.
  const sized = $derived(innerW > 0 && innerH > 0);
</script>

{#if current}
  <div
    {...rest}
    class={cn("ta-island", className)}
    role="group"
    aria-label={label ?? L.liveActivity}
    data-expanded={expanded || undefined}
    style:--ta-island-w={sized ? `${innerW}px` : undefined}
    style:--ta-island-h={sized ? `${innerH}px` : undefined}
    {onkeydown}
    onpointerenter={() => (paused = true)}
    onpointerleave={() => (paused = false)}
    onfocusin={() => (paused = true)}
    onfocusout={() => (paused = false)}
  >
    <div class="ta-island-inner" bind:offsetWidth={innerW} bind:offsetHeight={innerH}>
      <button
        bind:this={pill}
        type="button"
        class="ta-island-pill"
        aria-expanded={expanded}
        aria-controls={`${id}-panel`}
        onclick={() => setExpanded(!expanded)}
      >
        <span class={cn("ta-island-dot", `ta-island-dot--${current.tone ?? "accent"}`)} aria-hidden="true"></span>
        {#key current.id}
          <span class="ta-island-compact">
            {#if compact}{@render compact(current)}{:else}
              <span class="ta-island-label">{current.label}</span>
              {#if current.detail}<span class="ta-island-detail">{current.detail}</span>{/if}
            {/if}
          </span>
        {/key}
      </button>
      <div class="ta-island-panel" id={`${id}-panel`} hidden={!expanded}>
        {#if children}{@render children(current)}{:else}
          <p class="ta-island-title">{current.label}{#if current.detail}<span class="ta-island-detail"> {current.detail}</span>{/if}</p>
          {#if percent != null}
            <div class="ta-island-bar" role="progressbar" aria-label={current.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
              <span style:width={`${percent}%`}></span>
            </div>
          {/if}
        {/if}
        {#if actions}<div class="ta-island-actions">{@render actions(current)}</div>{/if}
        {#if count > 1}
          <div class="ta-island-queue">
            <span>{L.activityOf.replace("{n}", String(Math.min(index, count - 1) + 1)).replace("{total}", String(count))}</span>
            <button type="button" class="ta-island-next" onclick={next}>{nextLabel ?? L.nextActivity}</button>
          </div>
        {/if}
      </div>
    </div>
    <span class="ta-island-live" aria-live="polite">{announcement}</span>
  </div>
{/if}

<style>
  .ta-island {
    position: relative;
    display: inline-block;
    box-sizing: border-box;
    max-width: 100%;
    width: var(--ta-island-w, auto);
    height: var(--ta-island-h, auto);
    overflow: hidden;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-float, var(--ta-surface)) / var(--ta-float-alpha, 0.92));
    backdrop-filter: blur(var(--ta-float-blur, 12px));
    border: 1px solid rgb(var(--ta-border));
    border-radius: 1.5rem;
    box-shadow: 0 0 0 1px rgb(var(--ta-accent) / 0.08), 0 8px 28px rgb(0 0 0 / 0.28);
    transition:
      width calc(var(--ta-duration-slow, 240ms) * 2) var(--ta-ease-spring, ease-out),
      height calc(var(--ta-duration-slow, 240ms) * 2) var(--ta-ease-spring, ease-out),
      border-radius var(--ta-duration-slow, 240ms) var(--ta-ease-out, ease-out);
  }
  .ta-island[data-expanded] {
    border-radius: 1.25rem;
  }

  .ta-island-inner {
    width: max-content;
    max-width: min(28rem, calc(100vw - 2rem));
  }

  .ta-island-pill {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.25rem;
    padding: 0.375rem 0.875rem 0.375rem 0.75rem;
    font: inherit;
    font-size: 0.875rem;
    color: inherit;
    background: none;
    border: 0;
    border-radius: inherit;
    cursor: pointer;
  }
  .ta-island-pill:focus-visible,
  .ta-island-next:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: -2px;
  }

  .ta-island-dot {
    --tone: var(--ta-accent);
    flex: none;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: rgb(var(--tone));
    box-shadow: 0 0 8px rgb(var(--tone) / 0.8);
    animation: ta-island-pulse 1.8s var(--ta-ease-in-out, ease-in-out) infinite;
  }
  .ta-island-dot--accent-2 { --tone: var(--ta-accent-2); }
  .ta-island-dot--success { --tone: var(--ta-success); }
  .ta-island-dot--warning { --tone: var(--ta-warning); }
  .ta-island-dot--danger { --tone: var(--ta-danger); }
  .ta-island-dot--info { --tone: var(--ta-info); }
  @keyframes ta-island-pulse {
    50% { opacity: 0.45; }
  }

  .ta-island-compact {
    display: inline-flex;
    align-items: baseline;
    gap: 0.5rem;
    white-space: nowrap;
    animation: ta-island-swap var(--ta-duration-slow, 240ms) var(--ta-ease-out, ease-out);
  }
  @keyframes ta-island-swap {
    from { opacity: 0; transform: translateY(4px); }
  }
  .ta-island-label { font-weight: var(--ta-weight-strong, 600); }
  .ta-island-detail {
    font-variant-numeric: tabular-nums;
    color: rgb(var(--ta-text-dim));
  }

  .ta-island-panel {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    padding: 0.25rem 1rem 0.875rem;
    min-width: 16rem;
  }
  .ta-island-panel[hidden] { display: none; }
  .ta-island-title { margin: 0; font-weight: var(--ta-weight-strong, 600); }

  .ta-island-bar {
    height: 0.375rem;
    overflow: hidden;
    background: rgb(var(--ta-text) / 0.12);
    border-radius: 999px;
  }
  .ta-island-bar > span {
    display: block;
    height: 100%;
    background: linear-gradient(90deg, rgb(var(--ta-accent)), rgb(var(--ta-accent-2)));
    border-radius: inherit;
    transition: width var(--ta-duration-slow, 240ms) var(--ta-ease-out, ease-out);
  }

  .ta-island-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }

  .ta-island-queue {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: var(--ta-text-xs, 0.75rem);
    color: rgb(var(--ta-text-dim));
  }
  .ta-island-next {
    padding: 0.25rem 0.625rem;
    font: inherit;
    font-size: var(--ta-text-xs, 0.75rem);
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-text) / 0.08);
    border: 1px solid rgb(var(--ta-border));
    border-radius: 999px;
    cursor: pointer;
  }

  .ta-island-live {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (pointer: coarse) {
    .ta-island-pill,
    .ta-island-next {
      min-height: 2.75rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-island,
    .ta-island-bar > span { transition: none; }
    .ta-island-compact,
    .ta-island-dot { animation: none; }
  }
  :global([data-tallao-motion="reduce"]) .ta-island,
  :global([data-tallao-motion="reduce"]) .ta-island-bar > span { transition: none; }
  :global([data-tallao-motion="reduce"]) .ta-island-compact { animation: none; }
  /* Ambient loop: the dot's pulse stands still at the "calm" and "reduce" levels. */
  :global([data-tallao-motion="calm"]) .ta-island-dot,
  :global([data-tallao-motion="reduce"]) .ta-island-dot { animation: none; }
</style>
