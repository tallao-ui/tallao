<!-- StatusLight, DotMatrix, the segmented BarList and the frame utilities, for the instrument tests. -->
<script lang="ts">
  import { BarList, DotMatrix, StatusLight } from "$lib/components";

  interface Props {
    data?: number[];
    floor?: number;
  }
  const { data = [100, 200, 0, 150, 300], floor }: Props = $props();
</script>

<p data-testid="ok"><StatusLight status="ok" /></p>
<p data-testid="warn"><StatusLight status="warn" /></p>
<p data-testid="down"><StatusLight status="down" /></p>
<p data-testid="unknown"><StatusLight status="unknown" /></p>
<p data-testid="live"><StatusLight status="live" /></p>
<p data-testid="custom"><StatusLight status="warn" role="status" size="sm">2 modules to check</StatusLight></p>

<div data-testid="dots"><DotMatrix {data} {floor} rows={4} label="Messages per day: busiest 300, today 300" color="tomato" /></div>

<BarList data-testid="segmented" title="Voice minutes" segmented data={[{ label: "Lobby", value: 240 }]} locale="en" />
<BarList data-testid="plain" title="Picks" data={[{ label: "Kaela", value: 18 }]} locale="en" />

<a href="/modules/welcome" class="ta-cut ta-lock" data-testid="frame">Welcome</a>
