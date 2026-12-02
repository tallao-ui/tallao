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
  - `scrub` (optional) makes it readable column by column: a pointer over it, or the arrow keys
    (Home / End) once focused, move a column cursor with a tooltip of that column's name
    (`columns`, or "Column 3") and value (`format`), and fire `onscrub(index, value)` (null, null
    when the cursor leaves). It is then a WAI-ARIA slider named by `label`, whose value text is the
    column under the cursor; the dots are `aria-hidden`. Without `scrub` nothing changes.
-->
<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  const L = useLabels();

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
    /** A column cursor driven by the pointer and the arrow keys, with a tooltip. */
    scrub?: boolean;
    /** The columns' names for the tooltip ("Mon", "12:00"), one per value. */
    columns?: string[];
    /** Formats a value for the tooltip. */
    format?: (value: number) => string;
    /** The column under the cursor, and its value; both null when the cursor leaves. */
    onscrub?: (index: number | null, value: number | null) => void;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const { data, label, rows = 6, floor = 0.85, color, scrub = false, columns, format, onscrub, class: className = "", ...rest }: Props = $props();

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

  // Scrub: the column under the cursor.
  let cursor = $state<number | null>(null);
  const columnName = (i: number) => columns?.[i] ?? L.dotMatrixColumn.replace("{n}", String(i + 1));
  const valueText = (i: number) => {
    const v = Number.isFinite(data[i]) ? data[i] : 0;
    return format ? format(v) : String(v);
  };
  const tip = $derived(cursor == null || cursor >= data.length ? "" : `${columnName(cursor)}: ${valueText(cursor)}`);

  function moveTo(next: number | null) {
    const n = data.length;
    const clamped = next == null || !n ? null : Math.min(n - 1, Math.max(0, next));
    if (clamped === cursor) return;
    cursor = clamped;
    onscrub?.(clamped, clamped == null ? null : Number.isFinite(data[clamped]) ? data[clamped] : 0);
  }

  function onpointermove(event: PointerEvent) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!box.width || !data.length) return;
    moveTo(Math.floor(((event.clientX - box.left) / box.width) * data.length));
  }

  function onkeydown(event: KeyboardEvent) {
    const last = data.length - 1;
    const at = cursor ?? last;
    const to =
      event.key === "ArrowRight" || event.key === "ArrowUp" ? at + 1
      : event.key === "ArrowLeft" || event.key === "ArrowDown" ? at - 1
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (to == null) return;
    event.preventDefault();
    moveTo(to);
  }
</script>

{#snippet dots(hidden: boolean)}
  <svg
    {...hidden ? {} : rest}
    class={cn("ta-dot-matrix", !hidden && className)}
    viewBox={`0 0 ${Math.max(1, values.length) * STEP} ${rows * STEP}`}
    preserveAspectRatio="xMinYMid meet"
    role={hidden ? undefined : "img"}
    aria-label={hidden ? undefined : label}
    aria-hidden={hidden ? "true" : undefined}
    style:--ta-dot-matrix-color={color}
  >
    {#if hidden && cursor != null}
      <rect class="ta-dot-matrix-cursor" x={cursor * STEP + 0.5} y="0" width={STEP - 1} height={rows * STEP} rx="2" />
    {/if}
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
{/snippet}

{#if scrub}
  <div
    {...rest}
    class={cn("ta-dot-matrix-scrub", className)}
    role="slider"
    tabindex="0"
    aria-label={label}
    aria-valuemin={1}
    aria-valuemax={Math.max(1, data.length)}
    aria-valuenow={(cursor ?? data.length - 1) + 1}
    aria-valuetext={tip || (data.length ? `${columnName(data.length - 1)}: ${valueText(data.length - 1)}` : "")}
    style:--ta-dot-matrix-color={color}
    {onpointermove}
    onpointerleave={(e) => {
      if (document.activeElement !== e.currentTarget) moveTo(null);
    }}
    {onkeydown}
    onblur={() => moveTo(null)}
  >
    {@render dots(true)}
    {#if tip && cursor != null}
      <span class="ta-dot-matrix-tip" aria-hidden="true" style:left={`${((cursor + 0.5) / Math.max(1, data.length)) * 100}%`}>{tip}</span>
    {/if}
  </div>
{:else}
  {@render dots(false)}
{/if}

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

  .ta-dot-matrix-scrub {
    position: relative;
    display: block;
    width: 100%;
    touch-action: pan-y;
    cursor: crosshair;
    border-radius: var(--ta-radius-sm, 0.375rem);
  }
  .ta-dot-matrix-scrub:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 3px;
  }
  .ta-dot-matrix-cursor {
    fill: rgb(var(--ta-text) / 0.1);
    stroke: var(--ta-dot-matrix-color, rgb(var(--ta-accent)));
    stroke-width: 0.5;
  }
  .ta-dot-matrix-tip {
    position: absolute;
    bottom: calc(100% + 0.375rem);
    transform: translateX(-50%);
    padding: 0.25rem 0.5rem;
    font-size: var(--ta-text-xs, 0.75rem);
    font-weight: var(--ta-weight-strong, 600);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    pointer-events: none;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-float, var(--ta-surface)) / var(--ta-float-alpha, 1));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-sm, 0.375rem);
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.25);
  }

  @media (pointer: coarse) {
    .ta-dot-matrix-scrub {
      min-height: 2.75rem;
    }
  }
</style>
