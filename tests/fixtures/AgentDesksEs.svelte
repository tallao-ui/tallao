<!-- AgentDesk under setLabels(es). -->
<script lang="ts">
  import { AgentDesk } from "$lib/components";
  import { es, setLabels } from "$lib/i18n";

  setLabels(es);
</script>

<div data-testid="waiting"><AgentDesk name="Quill" state="waiting" /></div>
<div data-testid="blocked"><AgentDesk name="Iris" state="blocked" /></div>
