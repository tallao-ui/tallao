<!--
  tallao — DotMatrix
  A trend drawn as columns of dots, like the LED columns of an instrument: one column per value
  (a day, an hour), lit from the bottom up to where it falls between the period's quietest and
  busiest value. The last column carries a brighter cap: where things stand now.
  - It is a picture of a trend, not a table: put the figure itself in text beside it. `label` is
    what a screen reader hears (`role="img"`), so make it a sentence with the period, the
    busiest value and the latest one ("Messages per day, last 30 days: busiest 812, today 640").
  - The columns span the period's own range, from a little under its quietest non-zero value
    (`floor`, 0.85 of it by default), so a steady series still shows its rhythm instead of a full
    block. A zero lights nothing. `floor={0}` measures from zero.
  - Colour: `color`, or `--ta-dot-matrix-color` (the accent by default). Unlit dots read
    `--ta-dot-matrix-off`. On a light page the cap loses its glow.
  - No text inside and nothing to operate: the same markup on the server.
-->
<script lang="ts">
  import { cn } from "$lib/utils";

  interface Props {
    /** One value per column, oldest first. */
    data: number[];
    /** The sentence a screen reader hears. */
    label: string;
    /** Dots per column. */
    rows?: number;
    /** Where the columns start, as a share of the quietest non-zero value (0 = from zero). */
    floor?: number;
    /** Any CSS colour for the lit dots. */
    color?: string;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const { data, label, rows = 6, floor = 0.85, color, class: className = "", ...rest }: Props = $props();

  const STEP = 7;
  const values = $derived(data.map((v) => (Number.isFinite(v) && v > 0 ? v : 0)));
  const max = $derived(Math.max(0, ...values));
  const base = $derived.by(() => {
    const lit = values.filter((v) => v > 0);
    return lit.length ? Math.min(...lit) * Math.min(Math.max(floor, 0), 1) : 0;
  });
  /** How many dots each column lights: at least one for any value above zero. */
  const lit = $derived(
    values.map((v) => (v > 0 ? Math.max(1, Math.round(((v - base) / Math.max(max - base, Number.EPSILON)) * rows)) : 0))
  );
</script>

<svg
  {...rest}
  class={cn("ta-dot-matrix", className)}
  viewBox={`0 0 ${Math.max(1, values.length) * STEP} ${rows * STEP}`}
  preserveAspectRatio="xMinYMid meet"
  role="img"
  aria-label={label}
  style:--ta-dot-matrix-color={color}
>
  {#each lit as n, c (c)}
    {#each { length: rows } as _, r (r)}
      {@const on = rows - r <= n}
      <circle
        cx={c * STEP + STEP / 2}
        cy={r * STEP + STEP / 2}
        r={on ? 2.2 : 1.1}
        class={cn("ta-dot-matrix-dot", on && "ta-dot-matrix-dot--on", on && rows - r === n && c === lit.length - 1 && "ta-dot-matrix-dot--cap")}
      />
    {/each}
  {/each}
</svg>

<style>
  .ta-dot-matrix {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .ta-dot-matrix-dot {
    fill: var(--ta-dot-matrix-off, rgb(var(--ta-text-dim) / 0.22));
  }
  .ta-dot-matrix-dot--on {
    fill: var(--ta-dot-matrix-color, rgb(var(--ta-accent)));
  }
  .ta-dot-matrix-dot--cap {
    fill: rgb(var(--ta-text));
    filter: drop-shadow(0 0 3px var(--ta-dot-matrix-color, rgb(var(--ta-accent))));
  }
  :global([data-tallao-theme="light"]) .ta-dot-matrix-dot--cap {
    fill: var(--ta-dot-matrix-color, rgb(var(--ta-accent)));
    filter: none;
  }
</style>
