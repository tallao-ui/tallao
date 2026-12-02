<!--
  tallao — WorldClock
  The local time in several places at once (where the team, the players or the servers are), with
  whether it is day or night there and how far each is from the viewer's own time.

    <WorldClock zones={[
      { timeZone: "America/Panama", label: "Panama" },
      { timeZone: "Europe/Madrid", label: "Madrid" },
      { timeZone: "Asia/Tokyo", label: "Tokyo" },
    ]} analog />

  - Each zone is an IANA time zone and a label; the time comes from `Intl.DateTimeFormat` in
    `locale` (`hour12` forces a 12- or 24-hour clock). An unknown zone shows a dash.
  - Day is 06:00 to 18:00 in that zone: a sun or a moon and the word, so it never rests on the icon.
  - The offset from the viewer ("+7 h", "Your time") depends on the viewer's own zone, which the
    server cannot know: it appears after mount.
  - A list (`<ul>`) named by `label`; each item reads as "Tokyo, 21:40, Night, 7 h ahead". The
    analogue faces (`analog`) are SVG and `aria-hidden`: the time is also in text.
  - Updates on the minute while it is on screen and the tab is visible.
  - Server: renders one time, to the minute, from `now` (default: the current time); pass the same
    `now` to the server and the browser to hydrate the same HTML.
  - Nothing moves but the hands jumping on the minute, so there is nothing to reduce; the hands do
    not animate under reduced motion.
-->
<script lang="ts" module>
  export interface WorldClockZone {
    /** IANA time zone ("Europe/Madrid"). */
    timeZone: string;
    label: string;
  }
</script>

<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  import Icon from "./icon.svelte";

  const L = useLabels();

  interface Props {
    zones: WorldClockZone[];
    /** The time of the first render (server and hydration); afterwards the browser's clock. */
    now?: Date | number | string;
    locale?: string;
    /** Forces a 12-hour (true) or 24-hour (false) clock; by default the locale's. */
    hour12?: boolean;
    /** Draws an analogue face beside each time. */
    analog?: boolean;
    layout?: "row" | "list";
    /** Name of the list; defaults to the kit's "World clock". */
    label?: string;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const { zones, now, locale, hour12, analog = false, layout = "row", label, class: className = "", ...rest }: Props = $props();

  const MINUTE = 60_000;
  const toMs = (v: Date | number | string) => (v instanceof Date ? v.getTime() : typeof v === "number" ? v : Date.parse(v));
  const floorMinute = (ms: number) => Math.floor(ms / MINUTE) * MINUTE;

  // svelte-ignore state_referenced_locally
  let clock = $state(floorMinute(now != null ? toMs(now) : Date.now()));
  let mounted = $state(false);

  /** The wall-clock parts in a zone, or null for an unknown zone. */
  function partsIn(timeZone: string, ms: number) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
      }).formatToParts(ms);
      const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
      return { y: get("year"), mo: get("month"), d: get("day"), h: get("hour") % 24, m: get("minute") };
    } catch {
      return null;
    }
  }

  const hours = (n: number) => String(Math.round(Math.abs(n) * 100) / 100);

  const rows = $derived(
    zones.map((zone) => {
      const p = partsIn(zone.timeZone, clock);
      if (!p) return { zone, ok: false as const };
      let time: string;
      try {
        time = new Intl.DateTimeFormat(locale, { timeZone: zone.timeZone, hour: "numeric", minute: "2-digit", hour12 }).format(clock);
      } catch {
        time = `${p.h}:${String(p.m).padStart(2, "0")}`;
      }
      // The zone's offset from UTC, in minutes: its wall clock read as UTC, minus the instant.
      const zoneOffset = Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.m) - clock) / MINUTE);
      const day = p.h >= 6 && p.h < 18;
      return { zone, ok: true as const, time, day, h: p.h, m: p.m, zoneOffset };
    })
  );

  function offsetText(zoneOffset: number) {
    const diff = (zoneOffset + new Date(clock).getTimezoneOffset()) / 60;
    if (diff === 0) return L.offsetSame;
    return (diff > 0 ? L.offsetAhead : L.offsetBehind).replace("{n}", hours(diff));
  }

  // Updates on the minute, while on screen and in a visible tab.
  let root = $state<HTMLElement>();
  let onScreen = $state(true);
  let tabVisible = $state(true);
  $effect(() => {
    mounted = true;
    const update = () => (tabVisible = !document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  });
  $effect(() => {
    if (!root || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => (onScreen = entries.some((e) => e.isIntersecting)));
    io.observe(root);
    return () => io.disconnect();
  });
  $effect(() => {
    if (!onScreen || !tabVisible) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now();
      clock = floorMinute(t);
      timer = setTimeout(tick, MINUTE - (t % MINUTE) + 20);
    };
    tick();
    return () => clearTimeout(timer);
  });
</script>

<ul {...rest} bind:this={root} class={cn("ta-world-clock", `ta-world-clock--${layout}`, className)} aria-label={label ?? L.worldClock}>
  {#each rows as row (row.zone.timeZone + row.zone.label)}
    <li class="ta-world-clock-zone" data-period={row.ok ? (row.day ? "day" : "night") : undefined}>
      {#if analog && row.ok}
        <svg class="ta-world-clock-face" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
          <circle class="ta-world-clock-dial" cx="20" cy="20" r="18" />
          {#each { length: 12 } as _, i (i)}
            <line class="ta-world-clock-tick" x1="20" y1="4" x2="20" y2={i % 3 ? 5.5 : 7} transform={`rotate(${i * 30} 20 20)`} />
          {/each}
          <line class="ta-world-clock-hour" x1="20" y1="20" x2="20" y2="11" transform={`rotate(${((row.h % 12) + row.m / 60) * 30} 20 20)`} />
          <line class="ta-world-clock-minute" x1="20" y1="20" x2="20" y2="6.5" transform={`rotate(${row.m * 6} 20 20)`} />
          <circle class="ta-world-clock-pin" cx="20" cy="20" r="1.6" />
        </svg>
      {/if}
      <span class="ta-world-clock-text">
        <span class="ta-world-clock-label">{row.zone.label}</span>
        <time class="ta-world-clock-time" datetime={new Date(clock).toISOString()}>{row.ok ? row.time : "—"}</time>
        {#if row.ok}
          <span class="ta-world-clock-meta">
            <span class="ta-world-clock-period"><Icon name={row.day ? "sun" : "moon"} size={14} />{row.day ? L.clockDay : L.clockNight}</span>
            {#if mounted}<span class="ta-world-clock-offset">{offsetText(row.zoneOffset)}</span>{/if}
          </span>
        {/if}
      </span>
    </li>
  {/each}
</ul>

<style>
  .ta-world-clock {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
    color: rgb(var(--ta-text));
  }
  .ta-world-clock--list {
    flex-direction: column;
    gap: 0.5rem;
  }

  .ta-world-clock-zone {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 9.5rem;
    padding: 0.625rem 0.875rem;
    background: rgb(var(--ta-surface));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-lg, 0.75rem);
  }
  .ta-world-clock--list .ta-world-clock-zone { min-width: 0; }
  .ta-world-clock-zone[data-period="day"] { --period: var(--ta-warning); }
  .ta-world-clock-zone[data-period="night"] { --period: var(--ta-accent-2); }

  .ta-world-clock-face {
    flex: none;
    width: 2.75rem;
    height: 2.75rem;
  }
  .ta-world-clock-dial {
    fill: rgb(var(--ta-text) / 0.04);
    stroke: rgb(var(--period, var(--ta-accent)) / 0.5);
    stroke-width: 1;
  }
  .ta-world-clock-tick {
    stroke: rgb(var(--ta-text-dim) / 0.7);
    stroke-width: 1;
    stroke-linecap: round;
  }
  .ta-world-clock-hour,
  .ta-world-clock-minute {
    stroke: rgb(var(--ta-text));
    stroke-linecap: round;
  }
  .ta-world-clock-hour { stroke-width: 2.4; }
  .ta-world-clock-minute { stroke-width: 1.4; stroke: rgb(var(--ta-accent-hover)); }
  .ta-world-clock-pin { fill: rgb(var(--ta-accent-hover)); }

  .ta-world-clock-text {
    display: grid;
    gap: 0.125rem;
    min-width: 0;
  }
  .ta-world-clock--list .ta-world-clock-text {
    flex: 1;
    grid-template-columns: 1fr auto;
    align-items: baseline;
    column-gap: 0.75rem;
  }
  .ta-world-clock-label {
    font-size: var(--ta-text-xs, 0.75rem);
    font-weight: var(--ta-weight-strong, 600);
    letter-spacing: var(--ta-label-tracking, 0.04em);
    text-transform: var(--ta-label-case, uppercase);
    color: rgb(var(--ta-text-dim));
  }
  .ta-world-clock-time {
    font-size: 1.375rem;
    font-weight: var(--ta-weight-bold, 700);
    font-variant-numeric: tabular-nums;
    line-height: 1.15;
  }
  .ta-world-clock-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.625rem;
    font-size: var(--ta-text-xs, 0.75rem);
    color: rgb(var(--ta-text-dim));
  }
  .ta-world-clock--list .ta-world-clock-meta { grid-column: 1 / -1; }
  .ta-world-clock-period {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }
  .ta-world-clock-period :global(svg) { color: rgb(var(--period, var(--ta-accent))); }
</style>
