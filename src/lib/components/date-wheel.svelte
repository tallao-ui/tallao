<!--
  tallao — DateWheel
  A date picked on three WheelPickers: day, month and year. For a birthday or a date far from
  today on a phone, where a month grid (Calendar, DatePicker) means many taps.

    <Field label="Birthday"><DateWheel bind:value name="birthday" locale="es" /></Field>

  - `value` is an ISO date "YYYY-MM-DD" (bindable); `onchange` gets it. Without a value it starts
    on today's date. Month names come from `locale` (Intl). The day wheel has as many days as the
    month: going from 31 March to February lands on its last day.
  - Years from `minYear` to `maxYear` (100 years back and 10 ahead of the current one by default).
  - It is a group named by the enclosing Field's label (or `label`); each wheel is an APG
    spinbutton named Day, Month and Year (`dayLabel`, `monthLabel`, `yearLabel`, or the kit's
    texts). Tab moves from wheel to wheel; the keys are WheelPicker's.
  - With `name` the date submits in one hidden input. Server, touch and reduced motion: as
    WheelPicker.
-->
<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { useFieldLabel } from "$lib/internal/field";
  import { cn } from "$lib/utils";

  import WheelPicker from "./wheel-picker.svelte";

  interface Props {
    /** ISO date "YYYY-MM-DD" (bindable). */
    value?: string;
    /** Submits the date in a hidden input with this name. */
    name?: string;
    /** Language of the month names (Intl). */
    locale?: string;
    minYear?: number;
    maxYear?: number;
    /** Accessible name of the group, when it is not inside a Field. */
    label?: string;
    dayLabel?: string;
    monthLabel?: string;
    yearLabel?: string;
    /** Rows on show in each wheel. */
    rows?: number;
    class?: string;
    onchange?: (value: string) => void;
    /** Any other attribute goes to the group element. */
    [key: string]: unknown;
  }

  const L = useLabels();
  const today = new Date();
  let {
    value = $bindable(),
    name,
    locale,
    minYear = today.getFullYear() - 100,
    maxYear = today.getFullYear() + 10,
    label,
    dayLabel = L.wheelDay,
    monthLabel = L.wheelMonth,
    yearLabel = L.wheelYear,
    rows = 5,
    class: className = "",
    onchange,
    ...rest
  }: Props = $props();

  const fieldLabel = useFieldLabel();
  const pad = (n: number, size = 2) => String(n).padStart(size, "0");
  const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

  const parsed = $derived.by(() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
    const y = match ? Number(match[1]) : today.getFullYear();
    const m = match ? Math.min(12, Math.max(1, Number(match[2]))) : today.getMonth() + 1;
    const d = match ? Number(match[3]) : today.getDate();
    return { y, m, d: Math.min(Math.max(1, d), daysIn(y, m)) };
  });

  const years = $derived(Array.from({ length: Math.max(1, maxYear - minYear + 1) }, (_, i) => minYear + i));
  const months = $derived.by(() => {
    const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, i) => {
      const text = format.format(new Date(Date.UTC(2000, i, 1)));
      return { value: i + 1, label: text.charAt(0).toLocaleUpperCase(locale) + text.slice(1) };
    });
  });
  const days = $derived(Array.from({ length: daysIn(parsed.y, parsed.m) }, (_, i) => ({ value: i + 1, label: String(i + 1) })));

  function set(y: number, m: number, d: number) {
    const next = `${pad(y, 4)}-${pad(m)}-${pad(Math.min(d, daysIn(y, m)))}`;
    if (next === value) return;
    value = next;
    onchange?.(next);
  }

  const groupLabel = $derived(label ?? (fieldLabel ? undefined : L.wheelDate));
  const iso = $derived(`${pad(parsed.y, 4)}-${pad(parsed.m)}-${pad(parsed.d)}`);
</script>

<div {...rest} class={cn("ta-datewheel", className)} role="group" aria-label={groupLabel} aria-labelledby={label ? undefined : fieldLabel}>
  <WheelPicker options={days} value={parsed.d} ariaLabel={dayLabel} {rows} onchange={(v) => set(parsed.y, parsed.m, Number(v))} />
  <WheelPicker class="ta-datewheel-month" options={months} value={parsed.m} ariaLabel={monthLabel} {rows} onchange={(v) => set(parsed.y, Number(v), parsed.d)} />
  <WheelPicker options={years} value={parsed.y} ariaLabel={yearLabel} {rows} onchange={(v) => set(Number(v), parsed.m, parsed.d)} />
  {#if name}<input type="hidden" {name} value={iso} />{/if}
</div>

<style>
  .ta-datewheel { display: inline-flex; align-items: center; gap: 0.375rem; }
  .ta-datewheel :global(.ta-datewheel-month) { min-width: 8.5rem; }
</style>
