<!--
  tallao — ContextMenu
  Right-click menu over an area. It opens where the click happened; with the keyboard,
  with the Menu key or Shift+F10 on the focused area, next to it. Inside, the same
  keyboard as DropdownMenu and the same parts (MenuItem, MenuSeparator, MenuLabel).
  The area takes focus with Tab so the menu is reachable.

    <ContextMenu label="Row actions">
      {#snippet target(props)}<tr {...props}>…</tr>{/snippet}
      <MenuItem onSelect={openRow}>Open</MenuItem>
    </ContextMenu>
-->
<script lang="ts">
  import { tick } from "svelte";
  import { createAttachmentKey } from "svelte/attachments";

  import { scaleIn } from "$lib/motion";
  import { cn } from "$lib/utils";
  import { restoreFocus } from "$lib/internal/focus";
  import { pushLayer } from "$lib/internal/layers";
  import { focusItem, menuKeyboard, provideMenu } from "$lib/internal/menu";
  import { anchor, pointAnchor, type VirtualElement } from "$lib/internal/position";

  import type { TriggerProps } from "./popover.svelte";

  const {
    label,
    class: className = "",
    target,
    children,
  }: {
    /** Accessible name of the menu. */
    label: string;
    class?: string;
    /** The area it opens over; receives the props to spread on its element. */
    target: import("svelte").Snippet<[TriggerProps]>;
    children?: import("svelte").Snippet;
  } = $props();

  const id = $props.id();
  let area: HTMLElement | null = $state(null);
  let menuEl: HTMLElement | undefined = $state();
  let open = $state(false);
  let point: VirtualElement | null = null;

  async function openAt(x: number, y: number) {
    point = pointAnchor(x, y, area ?? undefined);
    open = true;
    await tick();
    focusItem(menuEl, 0);
  }

  function close() {
    open = false;
    restoreFocus(area);
  }

  provideMenu({ close });
  const keyboard = menuKeyboard(() => (open = false));

  const targetProps = $derived({
    tabindex: 0,
    "aria-haspopup": "menu",
    oncontextmenu: (e: MouseEvent) => {
      e.preventDefault();
      openAt(e.clientX, e.clientY);
    },
    onkeydown: (e: KeyboardEvent) => {
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        openAt(r.left + 8, r.bottom);
      }
    },
    [createAttachmentKey()]: (node: HTMLElement) => {
      area = node;
      return () => {
        if (area === node) area = null;
      };
    },
  });

  $effect(() => {
    const l = menuEl;
    if (!open || !l || !point) return;
    const release = anchor(point, l, { placement: "bottom-start", gap: 2 });
    const remove = pushLayer({
      inside: () => [l],
      dismiss: (reason) => (reason === "escape" ? close() : (open = false)),
    });
    return () => {
      remove();
      release();
    };
  });
</script>

{@render target(targetProps)}

{#if open}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div
    bind:this={menuEl}
    id={`${id}-menu`}
    role="menu"
    aria-label={label}
    popover="manual"
    class={cn("ta-menu", className)}
    onkeydown={(e) => keyboard(e, menuEl)}
    out:scaleIn={{ from: 0.98 }}
  >
    {@render children?.()}
  </div>
{/if}

<style>
  .ta-menu {
    position: fixed;
    inset: auto;
    margin: 0;
    z-index: 50;
    min-width: 10rem;
    max-width: min(20rem, calc(100vw - 1rem));
    max-height: min(24rem, calc(100vh - 2rem));
    max-height: min(24rem, var(--ta-available-height, calc(100dvh - 2rem)));
    overflow-y: auto;
    padding: 0.25rem;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-float, var(--ta-surface)) / var(--ta-float-alpha, 1));
    -webkit-backdrop-filter: blur(var(--ta-float-blur, 0px));
    backdrop-filter: blur(var(--ta-float-blur, 0px));
    border: 1px solid rgb(var(--ta-float-edge, var(--ta-border)) / var(--ta-float-edge-alpha, 1));
    border-radius: var(--ta-radius);
    box-shadow: var(--ta-float-ring, 0 0 #0000), 0 12px 32px -8px rgb(0 0 0 / 0.45);
    font: inherit;
  }

  /* Enter and exit. It fades in from @starting-style when it opens; when it closes, the browser
     keeps it painted in the top layer (display and overlay, allow-discrete) while it fades out.
     Reduced motion: no movement, and the duration tokens drop to nothing. */
  .ta-menu {
    transform-origin: var(--ta-anchor-origin, center);
    transition:
      opacity var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out),
      transform var(--ta-duration-enter, 200ms) var(--ta-ease-enter, ease-out),
      display var(--ta-duration-exit, 150ms) allow-discrete,
      overlay var(--ta-duration-exit, 150ms) allow-discrete;
  }
  .ta-menu:not(:popover-open) {
    opacity: 0;
    transform: scale(var(--ta-motion-scale, 0.96));
    transition-duration: var(--ta-duration-exit, 150ms);
    transition-timing-function: var(--ta-ease-exit, ease-in);
  }
  @starting-style {
    .ta-menu:popover-open { opacity: 0; transform: scale(var(--ta-motion-scale, 0.96)); }
  }
  @media (prefers-reduced-motion: reduce) {
    .ta-menu:not(:popover-open) { transform: none; }
    @starting-style {
      .ta-menu:popover-open { transform: none; }
    }
  }
</style>
