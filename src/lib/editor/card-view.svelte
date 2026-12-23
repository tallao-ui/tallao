<!--
  tallao — BlockEditor's card shell (internal)
  The frame BlockEditor draws around each card in the document: the card's name, a Remove
  button, and the app's `card` snippet as its body. A card whose kind the editor was not given
  (or a block kept from a format it does not know) shows a notice instead and is kept as it is.
  Mounted by the editor's node view, outside the editor's own component tree, so its texts come
  in as props.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  import type { CardSnippetProps } from "./types";

  interface Props {
    kind: string;
    /** The kind's label, or `null` when the editor was not given this kind. */
    label: string | null;
    data: unknown;
    id: string | null;
    selected: boolean;
    editable: boolean;
    /** Move focus into the card's body once it is drawn (a card just inserted from the menu). */
    focusOnMount: boolean;
    render?: Snippet<[CardSnippetProps]>;
    removeLabel: string;
    unknownText: string;
    onremove: () => void;
    onupdate: (data: unknown) => void;
    onselect: () => void;
  }

  const p: Props = $props();

  let body: HTMLElement | undefined = $state();

  $effect(() => {
    if (!p.focusOnMount || !body) return;
    const first = body.querySelector<HTMLElement>(
      "input:not([type=hidden]), textarea, select, button, [href], [tabindex]:not([tabindex='-1'])"
    );
    first?.focus();
  });

  const snippetProps = $derived<CardSnippetProps>({
    kind: p.kind,
    data: p.data,
    id: p.id,
    selected: p.selected,
    editable: p.editable,
    update: p.onupdate,
    remove: p.onremove,
  });
</script>

<div class="ta-editor-card" class:ta-editor-card--selected={p.selected} class:ta-editor-card--unknown={p.label === null}>
  <!-- The header selects the card with the pointer; the keyboard reaches it with the arrow keys. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="ta-editor-card-head"
    onmousedown={(e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      e.preventDefault();
      p.onselect();
    }}
  >
    <span class="ta-editor-card-name">{p.label ?? p.kind}</span>
    {#if p.editable}
      <button type="button" class="ta-editor-card-remove" onclick={p.onremove}>{p.removeLabel}</button>
    {/if}
  </div>
  <div class="ta-editor-card-body" bind:this={body}>
    {#if p.label !== null && p.render}
      {@render p.render(snippetProps)}
    {:else}
      <p class="ta-editor-card-notice">{p.unknownText}</p>
    {/if}
  </div>
</div>

<style>
  .ta-editor-card {
    margin: 0;
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-lg, var(--ta-radius));
    background: rgb(var(--ta-surface));
    overflow: hidden;
    user-select: none;
    transition: border-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out),
      box-shadow var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-editor-card:hover { border-color: rgb(var(--ta-accent) / 0.45); }
  .ta-editor-card--selected {
    border-color: rgb(var(--ta-accent));
    box-shadow: 0 0 0 2px rgb(var(--ta-accent) / 0.3);
  }
  .ta-editor-card--unknown {
    border-color: rgb(var(--ta-warning) / 0.6);
    background: rgb(var(--ta-warning) / 0.08);
  }

  .ta-editor-card-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.375rem 0.5rem 0.375rem 0.75rem;
    border-bottom: 1px solid rgb(var(--ta-border));
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
    cursor: default;
  }
  .ta-editor-card-name { font-weight: 600; color: rgb(var(--ta-text)); }
  .ta-editor-card-remove {
    margin-left: auto;
    min-height: 1.75rem;
    padding: 0 0.625rem;
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-sm, 6px);
    background: transparent;
    color: rgb(var(--ta-text-dim));
    font: inherit;
    cursor: pointer;
    opacity: 0;
    transition: opacity var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-editor-card:hover .ta-editor-card-remove,
  .ta-editor-card--selected .ta-editor-card-remove,
  .ta-editor-card-remove:focus-visible { opacity: 1; }
  .ta-editor-card-remove:hover { color: rgb(var(--ta-text)); background: rgb(var(--ta-elevated)); }
  .ta-editor-card-remove:focus-visible { outline: 2px solid rgb(var(--ta-accent)); outline-offset: 1px; }

  .ta-editor-card-body { user-select: text; }
  .ta-editor-card-notice {
    margin: 0;
    padding: 0.625rem 0.75rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-text));
  }

  @media (pointer: coarse) {
    /* Always visible on touch: there is no hover to reveal it. */
    .ta-editor-card-remove { min-height: 2.75rem; min-width: 2.75rem; opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ta-editor-card,
    .ta-editor-card-remove { transition: none; }
  }
</style>
