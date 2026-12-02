<!-- Harness for tests/dom/ktg-status.test.ts: DynamicIsland with snippets, HubDiagram with bind:this. -->
<script lang="ts">
  import { DynamicIsland, HubDiagram, setLabels, type HubNode, type IslandActivity } from "$lib";
  import { es } from "$lib/i18n";

  let { spanish = false, onselect = (_node: HubNode) => {}, onstop = (_id: string) => {} }: { spanish?: boolean; onselect?: (node: HubNode) => void; onstop?: (id: string) => void } = $props();

  // svelte-ignore state_referenced_locally
  if (spanish) setLabels(es);

  let activities = $state<IslandActivity[]>([
    { id: "deploy", label: "Deploying", detail: "02:14", progress: 0.4, tone: "success" },
  ]);
  let expanded = $state(false);
  let hub = $state<ReturnType<typeof HubDiagram>>();
</script>

<DynamicIsland {activities} bind:expanded>
  {#snippet actions(activity)}<button type="button" onclick={() => onstop(activity.id)}>Stop</button>{/snippet}
</DynamicIsland>
<p data-testid="expanded">{expanded}</p>
<button type="button" onclick={() => (activities = [...activities, { id: "sync", label: "Syncing roles" }])}>Add</button>
<button type="button" onclick={() => (activities = activities.map((a) => ({ ...a, detail: "02:15" })))}>Tick</button>

<HubDiagram
  bind:this={hub}
  hubLabel="Bot"
  hubIcon="bot"
  nodes={[
    { id: "db", label: "Database", icon: "database", status: "ok" },
    { id: "api", label: "Gateway", icon: "globe", status: "warn" },
    { id: "q", label: "Queue", status: "down" },
  ]}
  {onselect}
  packetDuration={500}
/>
<button type="button" onclick={() => hub?.pulse("db", "in")}>Pulse</button>
