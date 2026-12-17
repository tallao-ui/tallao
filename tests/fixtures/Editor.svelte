<!-- BlockEditor with two cards the page draws: used by the editor's DOM tests. -->
<script lang="ts">
  import { setContext } from "svelte";

  import { BlockEditor, type CardKind, type EditorDoc, type LinkSuggestion } from "$lib/editor";
  import CardContext from "./CardContext.svelte";

  let {
    value = $bindable<EditorDoc>({ type: "doc", content: [{ type: "paragraph" }] }),
    readonly = false,
    linkSearch,
  }: { value?: EditorDoc; readonly?: boolean; linkSearch?: (q: string) => LinkSuggestion[] } = $props();

  const cards: CardKind[] = [
    { kind: "tier-list", label: "Tier list", description: "A ranked list", keywords: ["ranking"] },
    { kind: "clip", label: "Clip", description: "A video" },
    { kind: "hint", label: "Template hint", menu: false },
  ];
  setContext("app", "the page's context");
  let editor: ReturnType<typeof BlockEditor> | undefined = $state();
</script>

<BlockEditor bind:this={editor} bind:value {cards} {readonly} {linkSearch} name="body">
  {#snippet card(c)}
    <div data-testid="card-{c.kind}">
      {#if c.data}<span>Picked {(c.data as { id: string }).id}</span>{/if}
      <button type="button" disabled={!c.editable} onclick={() => c.update({ id: "meta" })}>Pick meta</button>
      {#if c.kind === "tier-list"}<CardContext />{/if}
    </div>
  {/snippet}
</BlockEditor>
<button type="button" onclick={() => editor?.insertCard("clip", { id: "x" })}>Add clip</button>
<output data-testid="json">{JSON.stringify(value)}</output>
