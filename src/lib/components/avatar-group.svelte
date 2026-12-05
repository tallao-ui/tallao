<!--
  tallao — AvatarGroup
  A row of overlapping Avatars (who is in a channel, who reviewed, who is online) that shows at
  most `max` faces and a "+N" chip for the rest.
  - A list (role="list", one listitem per face) named "{total} people" by default (`ariaLabel`
    replaces it); each Avatar is named by its person.
  - The "+N" chip is read out with the full count ("3 more, 8 in total"); `total` gives the real
    count when `avatars` holds only the first few of a larger set.
  - `tooltip` shows each name in a Tooltip on hover and on keyboard focus (each face then joins
    the tab order).
  - `size` is Avatar's (sm, md, lg); `shape` too.
  - `proximity`: the faces near the pointer lift toward it, the nearest most, fading with
    distance (nothing under reduced motion or on touch).
  - Static markup: it renders the same on the server.

    <AvatarGroup max={3} avatars={[{ name: "Ana Ruiz" }, { name: "Bo Chen", src: "/bo.png" }]} />
-->
<script lang="ts" module>
  export interface AvatarGroupPerson {
    name: string;
    src?: string | null;
    /** Corner badge, as Avatar's. */
    badge?: string;
  }
</script>

<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { prefersReducedMotion } from "$lib/motion";
  import { cn } from "$lib/utils";

  import Avatar from "./avatar.svelte";
  import Tooltip from "./tooltip.svelte";

  interface Props {
    avatars: AvatarGroupPerson[];
    /** How many faces to show before the "+N" chip. */
    max?: number;
    /** The real count, when `avatars` is only the first part of it. */
    total?: number;
    size?: "sm" | "md" | "lg";
    shape?: "circle" | "square";
    /** Each name in a Tooltip, on hover and on focus. */
    tooltip?: boolean;
    /** Accessible name of the list; "{total} people" by default. */
    ariaLabel?: string;
    /** Text the "+N" chip is read as: "{n}" and "{total}" are replaced. */
    moreLabel?: string;
    /** Faces near the pointer lift toward it, more the nearer they are. */
    proximity?: boolean;
    class?: string;
  }

  const {
    avatars,
    max = 4,
    total,
    size = "md",
    shape = "circle",
    tooltip = false,
    ariaLabel,
    moreLabel,
    proximity = false,
    class: className = "",
  }: Props = $props();

  const L = useLabels();

  const shown = $derived(avatars.slice(0, Math.max(0, max)));
  const count = $derived(Math.max(total ?? 0, avatars.length));
  const extra = $derived(count - shown.length);
  const fill = (text: string) => text.replaceAll("{n}", String(extra)).replaceAll("{total}", String(count));

  /**
   * Sets --ta-lift (0 to 1) on each face from how far its centre is from the pointer: 1 under
   * it, falling to 0 a face and a half away. One read and one write per frame.
   */
  function lift(list: HTMLElement) {
    let frame = 0;
    let x = 0;
    const items = () => Array.from(list.querySelectorAll<HTMLElement>(".ta-avatar-group-item"));
    const apply = () => {
      frame = 0;
      for (const item of items()) {
        const r = item.getBoundingClientRect();
        const reach = Math.max(r.width, 1) * 1.5;
        const near = Math.max(0, 1 - Math.abs(x - (r.left + r.width / 2)) / reach);
        item.style.setProperty("--ta-lift", near.toFixed(3));
      }
    };
    const move = (e: PointerEvent) => {
      if (!proximity || e.pointerType === "touch" || prefersReducedMotion()) return;
      x = e.clientX;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const rest = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      for (const item of items()) item.style.removeProperty("--ta-lift");
    };
    list.addEventListener("pointermove", move);
    list.addEventListener("pointerleave", rest);
    return () => {
      list.removeEventListener("pointermove", move);
      list.removeEventListener("pointerleave", rest);
      rest();
    };
  }
</script>

<div
  role="list"
  class={cn("ta-avatar-group", `ta-avatar-group--${size}`, `ta-avatar-group--${shape}`, proximity && "ta-avatar-group--proximity", className)}
  {@attach lift}
  aria-label={ariaLabel ?? L.avatarGroup.replaceAll("{total}", String(count))}
>
  {#each shown as person, i (i)}
    <div role="listitem" class="ta-avatar-group-item">
      {#if tooltip}
        <Tooltip text={person.name}>
          {#snippet trigger(props)}
            <!-- The APG tooltip pattern: the trigger takes focus so keyboard users can read the name. -->
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <span {...props} class="ta-avatar-group-focus" tabindex="0">
              <Avatar name={person.name} src={person.src} badge={person.badge} {size} {shape} />
            </span>
          {/snippet}
        </Tooltip>
      {:else}
        <Avatar name={person.name} src={person.src} badge={person.badge} {size} {shape} />
      {/if}
    </div>
  {/each}
  {#if extra > 0}
    <div role="listitem" class="ta-avatar-group-item">
      <span class={cn("ta-avatar-group-more", `ta-avatar-group-more--${shape}`)} role="img" aria-label={fill(moreLabel ?? L.avatarGroupMore)}>
        <span aria-hidden="true">+{extra}</span>
      </span>
    </div>
  {/if}
</div>

<style>
  .ta-avatar-group {
    --ta-avatar-group-size: 2.25rem;
    --ta-avatar-group-overlap: -0.6rem;
    display: inline-flex;
    align-items: center;
    padding-inline-start: calc(-1 * var(--ta-avatar-group-overlap));
  }
  .ta-avatar-group--sm { --ta-avatar-group-size: 1.5rem; --ta-avatar-group-overlap: -0.4rem; }
  .ta-avatar-group--lg { --ta-avatar-group-size: 3rem; --ta-avatar-group-overlap: -0.8rem; }

  .ta-avatar-group-item {
    position: relative;
    display: inline-flex;
    margin-inline-start: var(--ta-avatar-group-overlap);
    /* A ring in the page colour separates each face from the one it overlaps. */
    border-radius: 9999px;
    box-shadow: 0 0 0 2px rgb(var(--ta-bg));
  }
  .ta-avatar-group--square .ta-avatar-group-item { border-radius: var(--ta-radius); }
  .ta-avatar-group--proximity .ta-avatar-group-item {
    transform: translateY(calc(var(--ta-lift, 0) * -0.375rem)) scale(calc(1 + var(--ta-lift, 0) * 0.08));
    transition: transform var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-avatar-group-item:hover,
  .ta-avatar-group-item:focus-within { z-index: 1; }

  .ta-avatar-group-focus {
    position: relative;
    display: inline-flex;
    border-radius: 9999px;
    outline: none;
  }
  .ta-avatar-group-focus:focus-visible { box-shadow: 0 0 0 2px rgb(var(--ta-bg)), 0 0 0 4px rgb(var(--ta-accent) / 0.7); }

  .ta-avatar-group-more {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--ta-avatar-group-size);
    height: var(--ta-avatar-group-size);
    padding-inline: 0.25rem;
    box-sizing: border-box;
    font-size: var(--ta-text-xs, 0.75rem);
    font-weight: var(--ta-weight-strong, 600);
    font-variant-numeric: tabular-nums;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-elevated));
    border: 1px solid rgb(var(--ta-border));
    border-radius: 9999px;
  }
  .ta-avatar-group-more--square { border-radius: var(--ta-radius); }
  .ta-avatar-group--lg .ta-avatar-group-more { font-size: 0.875rem; }

  /* A face that shows a tooltip is a 44px target under a finger, without changing its look. */
  @media (pointer: coarse) {
    .ta-avatar-group-focus::after {
      content: "";
      position: absolute;
      left: 50%;
      top: 50%;
      width: 2.75rem;
      height: 2.75rem;
      transform: translate(-50%, -50%);
    }
  }
</style>
