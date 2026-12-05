<!--
  tallao — Skeleton
  A placeholder shaped like the content while it loads. It is decorative (aria-hidden):
  the caller announces the loading once, e.g. with aria-busy on the container.

  With content inside, it is the switch too: the placeholder while `loading`, then the content
  cross-fading in over it, in the same place (the wrapper carries aria-busy while it loads).

    <Skeleton loading={!user} height="2.5rem">
      <UserCard {user} />
    </Skeleton>
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  import { fade } from "$lib/motion";
  import { cn } from "$lib/utils";

  const {
    width = "100%",
    height = "1rem",
    shape = "rect",
    /** Several lines of text, the last one shorter. */
    lines = 1,
    loading = true,
    children,
    class: className = "",
  }: {
    width?: string;
    height?: string;
    shape?: "rect" | "circle" | "text";
    lines?: number;
    /** With content inside: the placeholder while true, the content once false. */
    loading?: boolean;
    /** The content the placeholder stands in for. */
    children?: Snippet;
    class?: string;
  } = $props();
</script>

{#snippet placeholder(extra: string)}
  {#if lines > 1}
    <div class={cn("ta-skeleton-lines", extra)} aria-hidden="true">
      {#each Array.from({ length: lines }) as _, i (i)}
        <div class="ta-skeleton ta-skeleton--text" style:width={i === lines - 1 ? "60%" : "100%"} style:height></div>
      {/each}
    </div>
  {:else}
    <div
      class={cn("ta-skeleton", `ta-skeleton--${shape}`, extra)}
      style:width={shape === "circle" ? height : width}
      style:height
      aria-hidden="true"
    ></div>
  {/if}
{/snippet}

{#if children}
  <div class={cn("ta-skeleton-reveal", className)} aria-busy={loading}>
    {#if loading}
      <div class="ta-skeleton-layer" transition:fade>{@render placeholder("")}</div>
    {:else}
      <div class="ta-skeleton-layer" in:fade>{@render children()}</div>
    {/if}
  </div>
{:else}
  {@render placeholder(className)}
{/if}

<style>
  .ta-skeleton {
    background: linear-gradient(90deg, rgb(var(--ta-elevated)) 25%, rgb(var(--ta-muted) / 0.6) 50%, rgb(var(--ta-elevated)) 75%);
    background-size: 200% 100%;
    animation: ta-skeleton-shimmer 1.4s ease-in-out infinite;
  }

  .ta-skeleton--rect { border-radius: var(--ta-radius); }
  .ta-skeleton--text { border-radius: var(--ta-radius-sm); }
  .ta-skeleton--circle { border-radius: 9999px; flex-shrink: 0; }

  .ta-skeleton-lines { display: flex; flex-direction: column; gap: 0.5rem; }

  /* The placeholder and the content share one cell, so they overlap while they cross. */
  .ta-skeleton-reveal { display: grid; }
  .ta-skeleton-layer { grid-area: 1 / 1; min-width: 0; }

  @keyframes ta-skeleton-shimmer {
    from { background-position: 200% 0; }
    to { background-position: -200% 0; }
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-skeleton { animation: none; }
  }
</style>
