<!--
  tallao — HubDiagram
  A central hub with spokes to the services it talks to (a bot and its gateway, database, queue,
  webhooks), and packets of light travelling along the spokes as traffic goes in and out.

    <HubDiagram bind:this={hub} hubLabel="Bot" hubIcon="bot" nodes={[
      { id: "db", label: "Database", icon: "database", status: "ok" },
      { id: "api", label: "Gateway", icon: "globe", status: "warn" },
    ]} onselect={(node) => open(node.id)} ambient />
    hub.pulse("db", "in");   // a packet from the database to the hub

  - Packets: call `pulse(nodeId, direction)` through `bind:this` ("out" runs hub → node, "in" node
    → hub), or pass `packets` (each `{ id, node, direction }`; a new `id` sends one, an id already
    sent is ignored). `ambient` adds a slow round of packets of its own, for a hero or an idle
    screen; it runs only at the "full" motion level, while the diagram is on screen and the tab is
    visible. Pushed packets always show: under reduced motion as a dot at the destination for the
    packet's time, without travelling.
  - Hovering or focusing a node lights its spoke. With `onselect` each node is a button named by
    its label and status word; without it, plain text.
  - The nodes are an HTML list laid over the SVG (the SVG of spokes and packets is `aria-hidden`):
    the list is what a screen reader reads, in order, with each status in words. Each status also
    has a glyph of its own shape, so colour is never the only cue.
  - Sizing: square, as wide as its container up to `size` (any CSS length). Up to about 10 nodes
    stay legible.
  - Server: renders the hub, the spokes and the nodes; no packets.
  - Tokens: the beam's look (`--ta-accent-hover` pulse, `rgb(var(--ta-text) / 0.16)` line) and
    FlowNode's surfaces; `--ta-hub-diagram-tone` changes the packets' colour.
-->
<script lang="ts" module>
  import type { IconName } from "./icon.svelte";

  export type HubNodeStatus = "ok" | "warn" | "down" | "unknown";
  export interface HubNode {
    id: string;
    label: string;
    icon?: IconName;
    status?: HubNodeStatus;
  }
  export type HubPacketDirection = "in" | "out";
  export interface HubPacket {
    id: string | number;
    node: string;
    direction?: HubPacketDirection;
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { untrack } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { motion } from "$lib/motion";
  import { cn } from "$lib/utils";

  import Icon from "./icon.svelte";

  const L = useLabels();

  interface Props {
    nodes: HubNode[];
    /** What the hub is ("Bot"). */
    hubLabel: string;
    hubIcon?: IconName;
    /** Replaces the hub's icon and text. */
    hub?: Snippet;
    /** Packets to send: a new `id` sends one. */
    packets?: HubPacket[];
    /** A slow round of packets of its own (only at the "full" motion level). */
    ambient?: boolean;
    /** Milliseconds a packet takes along a spoke. */
    packetDuration?: number;
    /** Makes each node a button. */
    onselect?: (node: HubNode) => void;
    /** Name of the diagram; defaults to the kit's "Connections". */
    label?: string;
    /** Largest width, any CSS length. */
    size?: string;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const {
    nodes,
    hubLabel,
    hubIcon,
    hub,
    packets = [],
    ambient = false,
    packetDuration = 900,
    onselect,
    label,
    size = "28rem",
    class: className = "",
    ...rest
  }: Props = $props();

  const HUB_R = 12;
  const ORBIT = 37;
  const NODE_R = 8;
  const r = (n: number) => Math.round(n * 100) / 100;

  const placed = $derived(
    nodes.map((node, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, nodes.length);
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      return {
        node,
        x: r(50 + ux * ORBIT),
        y: r(50 + uy * ORBIT),
        // The spoke: from the hub's edge to the node's.
        sx: r(50 + ux * (HUB_R + 1)),
        sy: r(50 + uy * (HUB_R + 1)),
        ex: r(50 + ux * (ORBIT - NODE_R)),
        ey: r(50 + uy * (ORBIT - NODE_R)),
      };
    })
  );

  const words: Record<HubNodeStatus, string> = $derived({ ok: L.statusOk, warn: L.statusWarn, down: L.statusDown, unknown: L.statusUnknown });

  let hot = $state<string | null>(null);
  let flying = $state<{ key: number; node: string; direction: HubPacketDirection; ambient: boolean }[]>([]);
  let serial = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();

  function send(nodeId: string, direction: HubPacketDirection, fromAmbient: boolean) {
    if (typeof window === "undefined" || !nodes.some((n) => n.id === nodeId)) return;
    const key = ++serial;
    flying = [...flying, { key, node: nodeId, direction, ambient: fromAmbient }];
    const timer = setTimeout(() => {
      timers.delete(timer);
      flying = flying.filter((p) => p.key !== key);
    }, Math.max(100, packetDuration));
    timers.add(timer);
  }

  /** Sends a packet along a node's spoke: "out" from the hub to the node, "in" back. */
  export function pulse(nodeId: string, direction: HubPacketDirection = "out") {
    send(nodeId, direction, false);
  }

  $effect(() => () => {
    for (const t of timers) clearTimeout(t);
    timers.clear();
  });

  // Packets from the prop: each new id sends one.
  const sent = new Set<string | number>();
  $effect(() => {
    for (const p of packets) {
      if (sent.has(p.id)) continue;
      sent.add(p.id);
      untrack(() => send(p.node, p.direction ?? "out", false));
    }
  });

  // Ambient round: at the "full" level, on screen and in a visible tab only.
  let root = $state<HTMLElement>();
  let onScreen = $state(true);
  let tabVisible = $state(true);
  $effect(() => {
    if (!root || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => (onScreen = entries.some((e) => e.isIntersecting)));
    io.observe(root);
    return () => io.disconnect();
  });
  $effect(() => {
    const update = () => (tabVisible = !document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  });
  $effect(() => {
    if (!ambient || !motion.ambient || !onScreen || !tabVisible) return;
    let turn = 0;
    const timer = setInterval(() => {
      const live = nodes.filter((n) => n.status !== "down");
      if (!live.length) return;
      const node = live[turn % live.length];
      send(node.id, Math.floor(turn / live.length) % 2 ? "in" : "out", true);
      turn++;
    }, Math.max(600, packetDuration + 400));
    return () => clearInterval(timer);
  });

  const lit = $derived(new Set([...(hot ? [hot] : []), ...flying.map((p) => p.node)]));
</script>

{#snippet glyph(status: HubNodeStatus)}
  <svg class="ta-hub-glyph" viewBox="0 0 12 12" aria-hidden="true" data-glyph={status}>
    {#if status === "ok"}<circle cx="6" cy="6" r="4" />{:else if status === "warn"}<path d="M6 1.5l4.8 8.5H1.2z" />{:else if status === "down"}<path d="M2.5 2.5l7 7M9.5 2.5l-7 7" class="ta-hub-glyph-stroke" />{:else}<path d="M4.2 4.5a1.9 1.9 0 1 1 2.6 1.7c-.5.3-.8.7-.8 1.3M6 9.6v.1" class="ta-hub-glyph-stroke" />{/if}
  </svg>
{/snippet}

<div
  {...rest}
  bind:this={root}
  class={cn("ta-hub", className)}
  role="group"
  aria-label={label ?? L.connections}
  style:--ta-hub-size={size}
  style:--ta-hub-duration={`${Math.max(100, packetDuration)}ms`}
>
  <svg class="ta-hub-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    {#each placed as p (p.node.id)}
      <line
        class={cn("ta-hub-spoke", lit.has(p.node.id) && "ta-hub-spoke--hot", p.node.status === "down" && "ta-hub-spoke--down")}
        x1={p.sx}
        y1={p.sy}
        x2={p.ex}
        y2={p.ey}
        data-node={p.node.id}
      />
    {/each}
    <circle class="ta-hub-ring" cx="50" cy="50" r={HUB_R} />
    {#each flying as packet (packet.key)}
      {@const p = placed.find((q) => q.node.id === packet.node)}
      {#if p}
        {@const from = packet.direction === "out" ? [p.sx, p.sy] : [p.ex, p.ey]}
        {@const to = packet.direction === "out" ? [p.ex, p.ey] : [p.sx, p.sy]}
        <circle
          class={cn("ta-hub-packet", packet.ambient && "ta-hub-packet--ambient")}
          r="1.3"
          cx="0"
          cy="0"
          data-node={packet.node}
          data-direction={packet.direction}
          style:--x0={`${from[0]}px`}
          style:--y0={`${from[1]}px`}
          style:--x1={`${to[0]}px`}
          style:--y1={`${to[1]}px`}
        />
      {/if}
    {/each}
  </svg>

  <div class="ta-hub-center">
    {#if hub}{@render hub()}{:else}
      {#if hubIcon}<Icon name={hubIcon} size={22} />{/if}
      <span class="ta-hub-center-label">{hubLabel}</span>
    {/if}
  </div>

  <ul class="ta-hub-nodes">
    {#each placed as p (p.node.id)}
      <li class="ta-hub-node" data-status={p.node.status} data-hot={lit.has(p.node.id) || undefined} style:left={`${p.x}%`} style:top={`${p.y}%`}>
        {#snippet inner()}
          <span class="ta-hub-tile" aria-hidden="true">
            {#if p.node.icon}<Icon name={p.node.icon} size={18} />{/if}
            {#if p.node.status}{@render glyph(p.node.status)}{/if}
          </span>
          <span class="ta-hub-node-label">{p.node.label}</span>
          {#if p.node.status}<span class="ta-hub-sr">{words[p.node.status]}</span>{/if}
        {/snippet}
        {#if onselect}
          <button
            type="button"
            class="ta-hub-node-body"
            onclick={() => onselect(p.node)}
            onpointerenter={() => (hot = p.node.id)}
            onpointerleave={() => (hot = hot === p.node.id ? null : hot)}
            onfocus={() => (hot = p.node.id)}
            onblur={() => (hot = hot === p.node.id ? null : hot)}
          >{@render inner()}</button>
        {:else}
          <!-- Hover only lights the spoke: decoration, the list already says everything. -->
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="ta-hub-node-body" onpointerenter={() => (hot = p.node.id)} onpointerleave={() => (hot = hot === p.node.id ? null : hot)}>{@render inner()}</div>
        {/if}
      </li>
    {/each}
  </ul>
</div>

<style>
  .ta-hub {
    position: relative;
    width: 100%;
    max-width: var(--ta-hub-size, 28rem);
    aspect-ratio: 1;
    margin-inline: auto;
    color: rgb(var(--ta-text));
    --ta-hub-tone: var(--ta-hub-diagram-tone, rgb(var(--ta-accent-hover)));
  }

  .ta-hub-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }

  .ta-hub-spoke {
    stroke: rgb(var(--ta-text) / 0.16);
    stroke-width: 0.6;
    stroke-linecap: round;
    transition: stroke var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out);
  }
  .ta-hub-spoke--hot {
    stroke: var(--ta-hub-tone);
    filter: drop-shadow(0 0 1.2px var(--ta-hub-tone));
  }
  .ta-hub-spoke--down {
    stroke: rgb(var(--ta-danger) / 0.6);
    stroke-dasharray: 1.5 1.5;
  }

  .ta-hub-ring {
    fill: rgb(var(--ta-accent) / 0.08);
    stroke: rgb(var(--ta-accent) / 0.55);
    stroke-width: 0.5;
    filter: drop-shadow(0 0 2px rgb(var(--ta-accent) / 0.6));
  }

  .ta-hub-packet {
    fill: var(--ta-hub-tone);
    filter: drop-shadow(0 0 1.5px var(--ta-hub-tone));
    transform: translate(var(--x1), var(--y1));
    animation: ta-hub-travel var(--ta-hub-duration, 900ms) var(--ta-ease-in-out, ease-in-out) both;
  }
  @keyframes ta-hub-travel {
    from { transform: translate(var(--x0), var(--y0)); opacity: 0.2; }
    15% { opacity: 1; }
    to { transform: translate(var(--x1), var(--y1)); opacity: 1; }
  }

  .ta-hub-center {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 22%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.125rem;
    text-align: center;
    color: rgb(var(--ta-accent-hover));
  }
  .ta-hub-center-label {
    font-size: var(--ta-text-xs, 0.75rem);
    font-weight: var(--ta-weight-bold, 700);
    color: rgb(var(--ta-text));
    overflow-wrap: anywhere;
  }

  .ta-hub-nodes {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .ta-hub-node {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 6.5rem;
    max-width: 26%;
  }

  .ta-hub-node-body {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    width: 100%;
    padding: 0;
    font: inherit;
    color: inherit;
    text-align: center;
    background: none;
    border: 0;
    border-radius: var(--ta-radius-md, 0.5rem);
  }
  button.ta-hub-node-body { cursor: pointer; }
  button.ta-hub-node-body:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }

  .ta-hub-tile {
    position: relative;
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    color: rgb(var(--ta-text-dim));
    background: rgb(var(--ta-surface));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-lg, 0.75rem);
    transition:
      border-color var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out),
      box-shadow var(--ta-duration-slow, 240ms) var(--ta-ease-out, ease-out),
      color var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out);
  }
  .ta-hub-node[data-hot] .ta-hub-tile {
    color: rgb(var(--ta-text));
    border-color: rgb(var(--ta-accent));
    box-shadow: var(--ta-flow-node-glow, 0 0 0 3px rgb(var(--ta-accent) / 0.2));
  }
  .ta-hub-node[data-status="down"] .ta-hub-tile { border-color: rgb(var(--ta-danger)); }

  .ta-hub-glyph {
    position: absolute;
    right: -0.3rem;
    bottom: -0.3rem;
    width: 0.875rem;
    height: 0.875rem;
    padding: 0.0625rem;
    fill: currentColor;
    background: rgb(var(--ta-bg, var(--ta-surface)));
    border-radius: 50%;
  }
  .ta-hub-glyph-stroke {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }
  .ta-hub-glyph[data-glyph="ok"] { color: rgb(var(--ta-success)); }
  .ta-hub-glyph[data-glyph="warn"] { color: rgb(var(--ta-warning)); }
  .ta-hub-glyph[data-glyph="down"] { color: rgb(var(--ta-danger)); }
  .ta-hub-glyph[data-glyph="unknown"] { color: rgb(var(--ta-text-dim)); }

  .ta-hub-node-label {
    max-width: 100%;
    font-size: var(--ta-text-xs, 0.75rem);
    font-weight: var(--ta-weight-strong, 600);
    line-height: 1.25;
    overflow-wrap: anywhere;
  }

  .ta-hub-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (pointer: coarse) {
    button.ta-hub-node-body {
      min-height: 2.75rem;
      min-width: 2.75rem;
    }
  }

  /* Reduced motion: a packet does not travel; it shows at its destination for its time. */
  @media (prefers-reduced-motion: reduce) {
    .ta-hub-packet { animation: none; }
    .ta-hub-spoke,
    .ta-hub-tile { transition: none; }
  }
  :global([data-tallao-motion="reduce"]) .ta-hub-packet { animation: none; }
  :global([data-tallao-motion="reduce"]) .ta-hub-spoke,
  :global([data-tallao-motion="reduce"]) .ta-hub-tile { transition: none; }
  /* Ambient packets stand still (are not drawn) at the "calm" level; pushed ones still run. */
  :global([data-tallao-motion="calm"]) .ta-hub-packet--ambient { animation: none; display: none; }
</style>
