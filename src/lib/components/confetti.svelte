<!--
  tallao — Confetti
  A declarative wrapper for `confetti()` from `tallao/motion`: the burst leaves from the centre of
  what it wraps (or from `from`) each time `fire` changes to a new truthy value.

    <Confetti fire={paid}><Button>Pay</Button></Confetti>          fires when `paid` turns true
    <Confetti fire={wins} count={140} colors={["accent", "warning"]}>…</Confetti>   a counter: every change fires

  - The wrapper is an inline-block `<span>` with no role; its content is untouched. Without
    children it is an empty point (place it where the burst should start).
  - Nothing fires on mount, only on a change after it, so a page that loads with `fire` already
    true does not burst. Reduced motion fires nothing; "calm" still fires (it answers the person).
  - Nothing is drawn on the server; the canvas exists only for the length of a burst.
-->
<script lang="ts">
  import { untrack, type Snippet } from "svelte";

  import { confetti, type ConfettiOptions } from "$lib/motion";
  import { cn } from "$lib/utils";

  interface Props {
    /** The trigger: every change to a truthy value fires a burst (a boolean, a counter, a timestamp). */
    fire?: unknown;
    /** Where the burst starts; default the centre of the wrapper. */
    from?: ConfettiOptions["from"];
    /** How many pieces. */
    count?: number;
    /** Token names, rgb triplets or CSS colours. */
    colors?: string[];
    /** Width of the cone, in degrees. */
    spread?: number;
    /** Direction of the cone, in degrees (-90 is up). */
    angle?: number;
    /** Starting speed. */
    velocity?: number;
    /** Length of the burst, in ms. */
    duration?: number;
    /** Called when a burst has finished. */
    ondone?: () => void;
    class?: string;
    children?: Snippet;
    /** Any other attribute goes to the wrapper. */
    [key: string]: unknown;
  }

  let { fire, from, count, colors, spread, angle, velocity, duration, ondone, class: className = "", children, ...rest }: Props = $props();

  let el = $state<HTMLElement>();
  let first = true;
  let stops: (() => void)[] = [];

  $effect(() => {
    const value = fire;
    if (first) {
      first = false;
      return;
    }
    if (!value) return;
    untrack(() => burst());
  });

  function burst() {
    if (!el) return;
    let stop: (() => void) | undefined;
    let finished = false;
    stop = confetti({
      from: from ?? el,
      count,
      colors,
      spread,
      angle,
      velocity,
      duration,
      ondone: () => {
        finished = true;
        stops = stops.filter((s) => s !== stop);
        ondone?.();
      },
    });
    if (!finished) stops.push(stop);
  }

  $effect(() => () => {
    for (const stop of [...stops]) stop();
  });
</script>

<span bind:this={el} {...rest} class={cn("ta-confetti", className)}>{@render children?.()}</span>

<style>
  .ta-confetti {
    display: inline-block;
  }
</style>
