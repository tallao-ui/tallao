<!--
  tallao — SegmentCountdown
  A countdown to a moment (a launch, the end of a giveaway, a server restart) shown as segments of
  days, hours, minutes and seconds whose digits roll to the next value.

    <SegmentCountdown until="2026-12-24T18:00:00Z" onend={() => (open = true)} />

  - `until` is a Date, a timestamp or an ISO string. The segments are days, hours, minutes and
    seconds; `units` picks which ones show (the largest one shown carries everything above it:
    without days, hours can pass 24).
  - Each digit is a wheel of 0–9 moved with a transform, as RollingCounter does; under reduced
    motion the digits jump.
  - Screen readers: the root is a `role="timer"` (not a live region, so the seconds stay quiet)
    holding a sentence that changes at most once a minute ("2 days, 3 hours, 14 minutes left").
    When the time is up a polite live region says so once (`endedLabel`).
  - `onend` fires once, when the remaining time reaches zero in the browser; also right after
    mount if `until` has already passed.
  - Server: renders the remaining time once, from `now` (default: the current time); in the
    browser it ticks every second while the tab is visible. Pass the same `now` to the server and
    the first browser render to hydrate the same HTML.
  - `locale` formats the units of the sentence (Intl.NumberFormat); the segment captions come from
    the labels.
-->
<script lang="ts">
  import { untrack } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  const L = useLabels();

  type Unit = "days" | "hours" | "minutes" | "seconds";

  interface Props {
    /** The moment it counts down to. */
    until: Date | number | string;
    /** The time of the first render (server and hydration); afterwards the browser's clock. */
    now?: Date | number | string;
    /** Which segments show, largest first. */
    units?: Unit[];
    /** What the countdown is for, read before the time ("Launch"). */
    label?: string;
    /** Said once when the time is up; defaults to the kit's "Time is up". */
    endedLabel?: string;
    locale?: string;
    size?: "sm" | "md" | "lg";
    onend?: () => void;
    class?: string;
    /** Any other attribute goes to the root element. */
    [key: string]: unknown;
  }

  const {
    until,
    now,
    units = ["days", "hours", "minutes", "seconds"],
    label,
    endedLabel,
    locale,
    size = "md",
    onend,
    class: className = "",
    ...rest
  }: Props = $props();

  const toMs = (v: Date | number | string) => (v instanceof Date ? v.getTime() : typeof v === "number" ? v : Date.parse(v));

  // svelte-ignore state_referenced_locally
  let clock = $state(now != null ? toMs(now) : Date.now());
  const target = $derived(toMs(until));
  const left = $derived(Number.isFinite(target) ? Math.max(0, Math.ceil((target - clock) / 1000)) : 0);
  const ended = $derived(left === 0);

  const SIZES: Record<Unit, number> = { days: 86400, hours: 3600, minutes: 60, seconds: 1 };
  const ORDER: Unit[] = ["days", "hours", "minutes", "seconds"];
  const shown = $derived(ORDER.filter((u) => units.includes(u)));

  /** Each shown unit's value; the largest one shown takes everything above it. */
  const parts = $derived.by(() => {
    let rest = left;
    const out = {} as Record<Unit, number>;
    for (const u of shown) {
      out[u] = Math.floor(rest / SIZES[u]);
      rest -= out[u] * SIZES[u];
    }
    return out;
  });

  const captions = $derived({ days: L.countdownDays, hours: L.countdownHours, minutes: L.countdownMinutes, seconds: L.countdownSeconds });

  /** The spoken sentence: whole minutes (rounded up), so it changes at most once a minute. */
  const sentence = $derived.by(() => {
    if (ended) return endedLabel ?? L.countdownEnded;
    const mins = Math.ceil(left / 60);
    const d = Math.floor(mins / 1440);
    const h = Math.floor((mins % 1440) / 60);
    const m = mins % 60;
    const unit = (n: number, u: "day" | "hour" | "minute") => new Intl.NumberFormat(locale, { style: "unit", unit: u, unitDisplay: "long" }).format(n);
    const bits = [d && unit(d, "day"), h && unit(h, "hour"), (m || (!d && !h)) && unit(m, "minute")].filter(Boolean) as string[];
    const time = typeof Intl.ListFormat === "function" ? new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(bits) : bits.join(", ");
    return L.countdownLeft.replace("{time}", time);
  });

  const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const digitsOf = (n: number, unit: Unit) => String(n).padStart(unit === "days" ? 1 : 2, "0").split("").map(Number);

  // Ticks every second while the tab is visible; reads the clock each time, so it never drifts.
  let announced = $state("");
  let fired = false;
  $effect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      // A local copy: reading `clock` here would make the effect depend on what it writes.
      const t = Date.now();
      clock = t;
      if (document.hidden) return;
      timer = setTimeout(tick, 1000 - (t % 1000) + 5);
    };
    const onVisible = () => {
      clearTimeout(timer);
      if (!document.hidden) tick();
    };
    tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  });
  $effect(() => {
    if (!ended || fired) return;
    fired = true;
    announced = endedLabel ?? L.countdownEnded;
    untrack(() => onend?.());
  });
  // A new `until` in the future arms it again.
  $effect(() => {
    if (!ended) {
      fired = false;
      announced = "";
    }
  });
</script>

<div {...rest} class={cn("ta-countdown", `ta-countdown--${size}`, className)} role="timer" data-ended={ended || undefined}>
  <span class="ta-countdown-sr">{label ? `${label}: ` : ""}{sentence}</span>
  <span class="ta-countdown-segments" aria-hidden="true">
    {#each shown as unit, i (unit)}
      {#if i > 0}<span class="ta-countdown-colon">:</span>{/if}
      <span class="ta-countdown-segment" data-unit={unit}>
        <span class="ta-countdown-digits">
          {#each digitsOf(parts[unit], unit) as digit, k (digitsOf(parts[unit], unit).length - k)}
            <span class="ta-countdown-digit">
              <span class="ta-countdown-strip" style:transform={`translateY(${-digit * 10}%)`}>
                {#each DIGITS as d (d)}<span>{d}</span>{/each}
              </span>
            </span>
          {/each}
        </span>
        <span class="ta-countdown-caption">{captions[unit]}</span>
      </span>
    {/each}
  </span>
  <span class="ta-countdown-live" aria-live="polite">{announced}</span>
</div>

<style>
  .ta-countdown {
    display: inline-flex;
    color: rgb(var(--ta-text));
    font-variant-numeric: tabular-nums;
  }
  .ta-countdown-segments {
    display: inline-flex;
    align-items: flex-start;
    gap: 0.375rem;
  }
  .ta-countdown-segment {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 0.375rem;
  }
  .ta-countdown-digits {
    display: inline-flex;
    gap: 0.125rem;
  }
  .ta-countdown-digit {
    display: inline-block;
    height: 1.15em;
    padding-inline: 0.12em;
    overflow: hidden;
    font-weight: var(--ta-weight-bold, 700);
    line-height: 1.15;
    background: linear-gradient(rgb(var(--ta-surface)), rgb(var(--ta-text) / 0.06));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-sm, 0.375rem);
    box-shadow: inset 0 -1px 0 rgb(var(--ta-accent) / 0.25);
  }
  .ta-countdown-strip {
    display: flex;
    flex-direction: column;
    transition: transform calc(var(--ta-duration-slow, 240ms) * 2) var(--ta-ease-spring, cubic-bezier(0.16, 1, 0.3, 1));
    will-change: transform;
  }
  .ta-countdown-strip > span {
    display: block;
    height: 1.15em;
    text-align: center;
  }
  .ta-countdown-colon {
    font-weight: var(--ta-weight-bold, 700);
    line-height: 1.3;
    color: rgb(var(--ta-text-dim));
  }
  .ta-countdown-caption {
    font-size: var(--ta-text-xs, 0.75rem);
    font-weight: var(--ta-weight-strong, 600);
    letter-spacing: var(--ta-label-tracking, 0.04em);
    text-transform: var(--ta-label-case, uppercase);
    color: rgb(var(--ta-text-dim));
  }
  .ta-countdown[data-ended] .ta-countdown-digit {
    color: rgb(var(--ta-accent-hover));
    border-color: rgb(var(--ta-accent) / 0.6);
  }

  .ta-countdown--sm { font-size: 1.125rem; }
  .ta-countdown--md { font-size: 2rem; }
  .ta-countdown--lg { font-size: 3rem; }
  .ta-countdown--sm .ta-countdown-colon,
  .ta-countdown--md .ta-countdown-colon,
  .ta-countdown--lg .ta-countdown-colon { font-size: 1em; }

  .ta-countdown-sr,
  .ta-countdown-live {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-countdown-strip { transition: none; }
  }
  :global([data-tallao-motion="reduce"]) .ta-countdown-strip { transition: none; }
</style>
