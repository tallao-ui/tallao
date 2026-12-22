<!-- The BlockEditor demo: an article with two kinds of card the page draws, and a page search for links. -->
<script lang="ts">
  import { Badge, Button } from "$lib/components";
  import { BlockEditor, plainText, renderHTML, splitBlocks, type CardKind, type EditorDoc, type LinkSuggestion } from "$lib/editor";

  const cards: CardKind[] = [
    { kind: "tier-list", label: "Tier list", description: "A ranked list the team keeps", keywords: ["ranking"] },
    { kind: "clip", label: "Clip", description: "YouTube or Twitch", keywords: ["video"] },
  ];

  const lists = [
    { id: "meta-21", name: "Meta 2.1", rows: { S: ["Ice", "Rota", "Ruan"], A: ["Phoenix", "Kaze", "Luma", "Nox"], B: ["Maple", "Breeze"] } },
    { id: "supports", name: "Supports", rows: { S: ["Luma", "Ruan"], A: ["Breeze"], B: ["Nox"] } },
  ];

  let value: EditorDoc = $state({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Patch 2.1 changes two things that move the meta: break damage goes up 15% and shields no longer stack." }] },
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "What changed" }] },
      {
        type: "bullet_list",
        content: [
          { type: "list_item", content: [{ type: "paragraph", content: [{ type: "text", text: "Ice break: " }, { type: "text", text: "+15%", marks: [{ type: "strong" }] }, { type: "text", text: " damage." }] }] },
          { type: "list_item", content: [{ type: "paragraph", content: [{ type: "text", text: "Shields from several sources no longer add up." }] }] },
        ],
      },
      { type: "card", attrs: { kind: "tier-list", data: { id: "meta-21" }, id: "demo-1" } },
      { type: "paragraph", content: [{ type: "text", text: "Read the " }, { type: "text", text: "full patch notes", marks: [{ type: "link", attrs: { href: "/blog/patch-2-1" } }] }, { type: "text", text: " before you pull." }] },
      { type: "bracket", attrs: { event: "community-cup" } },
      { type: "paragraph" },
    ],
  });

  const pages: LinkSuggestion[] = [
    { label: "Patch 2.1 notes", href: "/blog/patch-2-1", description: "Article" },
    { label: "Best ice team", href: "/blog/best-ice-team", description: "Guide" },
    { label: "Ruan", href: "/star-rail/wiki/ruan", description: "Wiki page" },
  ];
  const linkSearch = (q: string) => pages.filter((p) => p.label.toLowerCase().includes(q.toLowerCase()));

  let readonly = $state(false);
  const words = $derived((plainText(value).match(/\S+/g) ?? []).length);
  const runs = $derived(splitBlocks(value).length);
  let showHtml = $state(false);
</script>

<div class="editor-demo">
  <div class="editor-demo-bar">
    <Badge>{words} words</Badge>
    <Badge>{runs} stored blocks</Badge>
    <Button size="sm" variant="ghost" onclick={() => (readonly = !readonly)}>{readonly ? "Edit" : "Read only"}</Button>
    <Button size="sm" variant="ghost" onclick={() => (showHtml = !showHtml)}>{showHtml ? "Hide HTML" : "Show HTML"}</Button>
  </div>
  <div class="editor-demo-page">
    <BlockEditor bind:value {cards} {linkSearch} {readonly} name="body">
      {#snippet card(c)}
        {#if c.kind === "tier-list"}
          {@const list = lists.find((l) => l.id === (c.data as { id?: string } | null)?.id)}
          {#if list}
            <div class="tier">
              {#each Object.entries(list.rows) as [tier, names] (tier)}
                <div class="tier-row"><b class="tier-{tier}">{tier}</b><span>{names.join(" · ")}</span></div>
              {/each}
            </div>
          {:else}
            <div class="pick">
              {#each lists as l (l.id)}
                <Button size="sm" variant="outline" disabled={!c.editable} onclick={() => c.update({ id: l.id })}>{l.name}</Button>
              {/each}
            </div>
          {/if}
        {:else if c.kind === "clip"}
          <div class="clip">{c.data ? "Clip: " + (c.data as { title: string }).title : ""}
            {#if !c.data}
              <Button size="sm" variant="outline" disabled={!c.editable} onclick={() => c.update({ title: "Ice team rotation" })}>Use “Ice team rotation”</Button>
            {/if}
          </div>
        {/if}
      {/snippet}
    </BlockEditor>
  </div>
  {#if showHtml}
    <pre class="editor-demo-html">{renderHTML(value)}</pre>
  {/if}
</div>

<style>
  .editor-demo { display: grid; gap: 0.75rem; }
  .editor-demo-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  .editor-demo-page { max-width: 44rem; padding: 1.5rem 1.5rem 1.5rem 4.5rem; border: 1px solid rgb(var(--ta-border)); border-radius: var(--ta-radius-lg); background: rgb(var(--ta-bg)); }
  .editor-demo-html { max-height: 14rem; overflow: auto; white-space: pre-wrap; font-size: 0.75rem; }
  .tier { display: grid; }
  .tier-row { display: grid; grid-template-columns: 3rem 1fr; align-items: center; border-top: 1px solid rgb(var(--ta-border)); }
  .tier-row:first-child { border-top: 0; }
  .tier-row b { display: grid; place-items: center; height: 2.5rem; color: rgb(var(--ta-on-accent)); background: rgb(var(--ta-accent)); }
  .tier-row b.tier-A { background: rgb(var(--ta-accent-2)); color: rgb(var(--ta-on-accent-2)); }
  .tier-row b.tier-B { background: rgb(var(--ta-info)); color: rgb(var(--ta-on-info)); }
  .tier-row span { padding: 0 0.75rem; }
  .pick, .clip { display: flex; flex-wrap: wrap; gap: 0.5rem; padding: 0.75rem; align-items: center; }
  @media (max-width: 640px) { .editor-demo-page { padding: 1rem; } }
</style>
