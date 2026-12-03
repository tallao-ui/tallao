<!-- SwipeDeck, WheelPicker, TimeWheel, DateWheel and the sound attachment; the state is read from the tests. -->
<script lang="ts">
  import { DateWheel, Field, SwipeDeck, TimeWheel, WheelPicker } from "$lib/components";
  import { setLabels, es } from "$lib/i18n";
  import { sound } from "$lib/sound";

  let {
    items = ["Kaela", "Oskar", "Mira"],
    undo = true,
    spanish = false,
    hour12 = false,
  }: { items?: string[]; undo?: boolean; spanish?: boolean; hour12?: boolean } = $props();

  // svelte-ignore state_referenced_locally
  if (spanish) setLabels(es);

  let index = $state(0);
  let swiped = $state<string[]>([]);
  let undone = $state<string[]>([]);
  let region = $state<string | number | undefined>("US");
  let changes = $state(0);
  let time = $state("18:30");
  let date = $state("2024-03-31");
</script>

<SwipeDeck
  {items}
  bind:index
  leftLabel={spanish ? undefined : "Reject"}
  rightLabel={spanish ? undefined : "Approve"}
  label={spanish ? undefined : "Requests"}
  itemLabel={(i) => i}
  onswipe={(item, side) => swiped.push(`${item}:${side}`)}
  onundo={undo ? (item, side) => undone.push(`${item}:${side}`) : undefined}
>
  {#snippet card(item)}<p>Request from {item}</p>{/snippet}
  {#snippet empty()}<p>All caught up</p>{/snippet}
</SwipeDeck>

<form data-testid="form">
  <Field label="Server region">
    <WheelPicker options={["EU", "US", "Asia", { value: "sa", label: "South America" }, "Africa", "Oceania", "Antarctica"]} bind:value={region} name="region" onchange={() => changes++} />
  </Field>
  <Field label="Daily reset"><TimeWheel bind:value={time} name="reset" {hour12} /></Field>
  <DateWheel bind:value={date} name="birthday" locale="en" minYear={2020} maxYear={2026} />
</form>

<button type="button" {@attach sound("click")}>Ping</button>

<span data-testid="state">{JSON.stringify({ index, swiped, undone, region, changes, time, date })}</span>
