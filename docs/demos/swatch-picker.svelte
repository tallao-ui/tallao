<!-- layout: stack -->
<script lang="ts">
  import { SwatchPicker } from "tallao";

  let color = $state("graphite");
</script>

<SwatchPicker
  legend="Color"
  bind:value={color}
  options={[
    { value: "graphite", label: "Graphite", color: "#2c2c30" },
    { value: "sage", label: "Sage", color: "#73877a" },
    { value: "sky", label: "Sky", color: "#5c779c", soldOut: true },
    { value: "duo", label: "Black and orange", color: "linear-gradient(135deg, #2c2c30 50%, #f26a21 50%)" },
  ]}
/>
