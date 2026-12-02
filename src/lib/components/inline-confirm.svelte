<!--
  tallao — InlineConfirm
  A button that asks before it acts, in place: pressed once, it turns into
  "Are you sure? [Confirm] [Cancel]" where it stood, so a row or a toolbar needs no dialog.
  - The question and its two buttons form a group named by the question; focus lands on Cancel
    (the safe choice), so Enter right after the first press does not confirm by accident.
  - Confirm runs `onconfirm`; Cancel, Escape, or focus leaving the group put the button back
    (`oncancel`). After Confirm, Cancel or Escape focus returns to the button.
  - `tone="danger"` paints the button and Confirm in the danger tone.
  - On the server it renders the first button.

    <InlineConfirm tone="danger" onconfirm={remove}>Delete</InlineConfirm>
-->
<script lang="ts">
  import { tick } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { rise } from "$lib/motion";
  import { cn } from "$lib/utils";

  import Button from "./button.svelte";

  interface Props {
    /** The question asked in place. */
    question?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: "default" | "danger";
    size?: "sm" | "md";
    disabled?: boolean;
    class?: string;
    onconfirm?: () => void;
    oncancel?: () => void;
    /** The first button's text. */
    children: import("svelte").Snippet;
  }

  const {
    question,
    confirmLabel,
    cancelLabel,
    tone = "default",
    size = "md",
    disabled = false,
    class: className = "",
    onconfirm,
    oncancel,
    children,
  }: Props = $props();

  const L = useLabels();
  const id = $props.id();

  let asking = $state(false);
  let root: HTMLElement | undefined = $state();

  const focusIn = (selector: string) => root?.querySelector<HTMLElement>(selector)?.focus();

  async function ask() {
    asking = true;
    await tick();
    focusIn("[data-ta-inline-cancel]");
  }

  async function settle(confirmed: boolean, returnFocus = true) {
    if (!asking) return;
    asking = false;
    if (confirmed) onconfirm?.();
    else oncancel?.();
    if (!returnFocus) return;
    await tick();
    focusIn("[data-ta-inline-start]");
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== "Escape" || !asking) return;
    e.preventDefault();
    e.stopPropagation();
    settle(false);
  }

  // Focus moving out of the question (Tab past it, a click elsewhere) is a "no".
  function onfocusout(e: FocusEvent) {
    if (!asking) return;
    // Only focus leaving the question counts (not the first button as it is replaced).
    if (!(e.target as Element | null)?.closest?.(".ta-inline-confirm-ask")) return;
    const next = e.relatedTarget as Node | null;
    if (next && root?.contains(next)) return;
    settle(false, false);
  }
</script>

<!-- Escape and focus leaving are handled for the whole question; the buttons inside carry the roles. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<span bind:this={root} class={cn("ta-inline-confirm", className)} {onkeydown} {onfocusout}>
  {#if asking}
    <span class="ta-inline-confirm-ask" role="group" aria-labelledby={`${id}-q`} in:rise={{ y: 2 }}>
      <span class="ta-inline-confirm-q" id={`${id}-q`}>{question ?? L.areYouSure}</span>
      <Button size="sm" variant={tone === "danger" ? "danger" : "primary"} onclick={() => settle(true)}>
        {confirmLabel ?? L.confirm}
      </Button>
      <Button size="sm" variant="ghost" data-ta-inline-cancel="" onclick={() => settle(false)}>
        {cancelLabel ?? L.cancel}
      </Button>
    </span>
  {:else}
    <Button
      size={size === "sm" ? "sm" : "md"}
      variant={tone === "danger" ? "danger-ghost" : "secondary"}
      {disabled}
      data-ta-inline-start=""
      onclick={ask}
    >
      {@render children()}
    </Button>
  {/if}
</span>

<style>
  .ta-inline-confirm { display: inline-flex; align-items: center; }

  .ta-inline-confirm-ask {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .ta-inline-confirm-q {
    padding-inline-end: 0.25rem;
    font-size: 0.8125rem;
    font-weight: 500;
    color: rgb(var(--ta-text));
  }
</style>
