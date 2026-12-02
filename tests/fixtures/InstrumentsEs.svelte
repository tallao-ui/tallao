<!-- StatusLight under setLabels(es). -->
<script lang="ts">
  import { StatusLight } from "$lib/components";
  import { es, setLabels } from "$lib/i18n";

  setLabels(es);
</script>

<p data-testid="live"><StatusLight status="live" /></p>
<p data-testid="down"><StatusLight status="down" /></p>
