<!--
  BlockEditor from tallao/editor: prerendered as HTML (its renderHTML), then ProseMirror loads in
  the browser and takes over the same text, with a card the page draws.
-->
<script lang="ts">
  import { BlockEditor, type EditorDoc } from "tallao/editor";

  let value: EditorDoc = $state({
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Patch 2.1" }] },
      { type: "paragraph", content: [{ type: "text", text: "Break damage goes up." }] },
      { type: "card", attrs: { kind: "tier-list", data: { name: "Meta" }, id: "c1" } },
    ],
  });
</script>

<h1>Editor</h1>
<BlockEditor bind:value name="body" cards={[{ kind: "tier-list", label: "Tier list" }]}>
  {#snippet card(c)}<p data-testid="card">{(c.data as { name: string }).name}</p>{/snippet}
</BlockEditor>
