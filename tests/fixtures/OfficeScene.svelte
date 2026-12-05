<!-- Stage, PixelSprite and SpeechBubble together, as an office scene uses them. -->
<script lang="ts">
  import { PixelSprite, SpeechBubble, Stage } from "$lib/components";

  let { onPress = () => {} }: { onPress?: () => void } = $props();

  const palette = { a: "#111", b: "rgb(var(--ta-accent))" };
  const frames = [["ab.", "bba"], ["ba.", "abb"]];
</script>

<div data-testid="sprites">
  <PixelSprite data-testid="still" frames={[frames[0]]} {palette} scale={3} />
  <PixelSprite data-testid="loop" {frames} {palette} fps={6} />
  <PixelSprite data-testid="meaning" {frames} {palette} ambient={false} flip label="Atlas typing" />
  <PixelSprite data-testid="paused" {frames} {palette} playing={false} />
  <PixelSprite data-testid="unknown-key" frames={[["az"]]} {palette} />
</div>

<div data-testid="bubbles">
  <SpeechBubble data-testid="plain">In the terminal</SpeechBubble>
  <SpeechBubble data-testid="warn" tone="warning" tail="left" pixel size="sm" bob aria-hidden="true">
    {#snippet icon()}<svg viewBox="0 0 8 8"><path d="M4 1v4" /></svg>{/snippet}
    2 waiting
  </SpeechBubble>
</div>

<div data-testid="stage">
  <Stage width={160} height={90} pixelated zoomable tools="bottom" label="The office">
    <button type="button" class="desk" style="position: absolute; left: 10px; top: 10px" onclick={onPress}>Atlas</button>
    {#snippet overlay()}<p class="ticker">Atlas started a run</p>{/snippet}
  </Stage>
</div>

<div data-testid="plain-stage">
  <Stage width={100} height={50}><span>scene</span></Stage>
</div>
