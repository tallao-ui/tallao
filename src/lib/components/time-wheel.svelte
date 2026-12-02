<!--
  tallao — TimeWheel
  A time picked on WheelPickers side by side: hours, minutes and, with `hour12`, AM / PM.

    <Field label="Daily reset"><TimeWheel bind:value name="reset" hour12 /></Field>

  - `value` is "HH:MM" in 24 hours whatever the wheels show (bindable); `onchange` gets it.
    Without a value it starts at "00:00". `minuteStep` (5, 15…) thins the minutes wheel; a minute
    between steps shows on the step below it.
  - It is a group named by the enclosing Field's label (or `label`); each wheel is an APG
    spinbutton named Hours, Minutes and AM or PM (the `hoursLabel`, `minutesLabel`, `periodLabel`
    props, or the kit's texts). Tab moves from wheel to wheel; the keys are WheelPicker's.
  - With `name` the time submits in one hidden input. Server, touch and reduced motion: as
    WheelPicker.
-->
<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { useFieldLabel } from "$lib/internal/field";
  import { cn } from "$lib/utils";

  import WheelPicker from "./wheel-picker.svelte";

  interface Props {
    /** "HH:MM", 24 hours (bindable). */
    value?: string;
    /** Submits the time in a hidden input with this name. */
    name?: string;
    /** Shows 1–12 and an AM / PM wheel; the value stays in 24 hours. */
    hour12?: boolean;
    /** Minutes between rows of the minutes wheel (1 by default). */
    minuteStep?: number;
    /** Accessible name of the group, when it is not inside a Field. */
    label?: string;
    hoursLabel?: string;
    minutesLabel?: string;
    periodLabel?: string;
    amLabel?: string;
    pmLabel?: string;
    /** Rows on show in each wheel. */
    rows?: number;
    class?: string;
    onchange?: (value: string) => void;
    /** Any other attribute goes to the group element. */
    [key: string]: unknown;
  }

  const L = useLabels();
  let {
    value = $bindable(),
    name,
    hour12 = false,
    minuteStep = 1,
    label,
    hoursLabel = L.wheelHours,
    minutesLabel = L.wheelMinutes,
    periodLabel = L.wheelPeriod,
    amLabel = L.wheelAm,
    pmLabel = L.wheelPm,
    rows = 5,
    class: className = "",
    onchange,
    ...rest
  }: Props = $props();

  const fieldLabel = useFieldLabel();
  const pad = (n: number) => String(n).padStart(2, "0");

  const parsed = $derived.by(() => {
    const m = /^(\d{1,2}):(\d{2})/.exec(value ?? "");
    const h = m ? Math.min(23, Number(m[1])) : 0;
    const min = m ? Math.min(59, Number(m[2])) : 0;
    return { h, min };
  });
  const step = $derived(Math.max(1, Math.floor(minuteStep)));
  const hours = $derived(hour12 ? Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: String(i + 1) })) : Array.from({ length: 24 }, (_, i) => ({ value: i, label: pad(i) })));
  const minutes = $derived(Array.from({ length: Math.ceil(60 / step) }, (_, i) => ({ value: i * step, label: pad(i * step) })));
  const periods = $derived([
    { value: "am", label: amLabel },
    { value: "pm", label: pmLabel },
  ]);

  const hourShown = $derived(hour12 ? parsed.h % 12 || 12 : parsed.h);
  const minuteShown = $derived(Math.floor(parsed.min / step) * step);
  const period = $derived(parsed.h >= 12 ? "pm" : "am");

  function set(h: number, min: number) {
    const next = `${pad(h)}:${pad(min)}`;
    if (next === value) return;
    value = next;
    onchange?.(next);
  }
  const to24 = (h12: number, p: string) => (h12 % 12) + (p === "pm" ? 12 : 0);

  const groupLabel = $derived(label ?? (fieldLabel ? undefined : L.wheelTime));
</script>

<div {...rest} class={cn("ta-timewheel", className)} role="group" aria-label={groupLabel} aria-labelledby={label ? undefined : fieldLabel}>
  <WheelPicker options={hours} value={hourShown} ariaLabel={hoursLabel} {rows} onchange={(v) => set(hour12 ? to24(Number(v), period) : Number(v), parsed.min)} />
  <span class="ta-timewheel-sep" aria-hidden="true">:</span>
  <WheelPicker options={minutes} value={minuteShown} ariaLabel={minutesLabel} {rows} onchange={(v) => set(parsed.h, Number(v))} />
  {#if hour12}
    <WheelPicker options={periods} value={period} ariaLabel={periodLabel} {rows} onchange={(v) => set(to24(hourShown, String(v)), parsed.min)} />
  {/if}
  {#if name}<input type="hidden" {name} value={value ?? `${pad(parsed.h)}:${pad(parsed.min)}`} />{/if}
</div>

<style>
  .ta-timewheel { display: inline-flex; align-items: center; gap: 0.375rem; }
  .ta-timewheel-sep { font-size: 1.25rem; font-weight: var(--ta-weight-strong, 600); color: rgb(var(--ta-text-dim)); }
</style>
