<!-- EdgeLight, TiltCard, GlassBubble, Grain, Confetti and the liquid Switch. -->
<script lang="ts">
  import { Confetti, EdgeLight, GlassBubble, Grain, Switch, TiltCard } from "$lib/components";

  let { onmove = () => {}, ondone = () => {} }: { onmove?: (p: { x: number; y: number }) => void; ondone?: () => void } = $props();
  let fire = $state(0);
  let x = $state(50);
  let y = $state(40);
  let on = $state(false);
</script>

<EdgeLight data-testid="edge" color="accent-2" intensity={0.9} radius={120}><p>Card</p></EdgeLight>
<EdgeLight data-testid="edge-rgb" color="34 211 238"><p>Cyan</p></EdgeLight>

<TiltCard data-testid="tilt" max={10}><h3>Pro plan</h3><a href="#plans">See plans</a></TiltCard>
<TiltCard data-testid="tilt-flat" glare={false}><p>Flat</p></TiltCard>

<GlassBubble data-testid="bubble" size={80} zoom={2} bind:x bind:y {onmove}><p>Under the lens</p></GlassBubble>
<p data-testid="pos">{x},{y}</p>

<div style="position: relative" data-testid="grain-box"><Grain data-testid="grain" opacity={0.2} scale={2} blend="soft-light" animated /></div>
<div style="position: relative"><Grain data-testid="grain-still" /></div>

<Confetti fire={fire} data-testid="confetti" count={12} {ondone}><button type="button" onclick={() => fire++}>Celebrate</button></Confetti>

<Switch variant="liquid" label="Liquid" bind:checked={on} />
<Switch label="Plain" />
