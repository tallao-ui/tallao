<!-- The canvas 3D family under setLabels(es). -->
<script lang="ts">
  import { DotGlobe, Metaballs, ThinkingOrb } from "$lib/components";
  import { es, setLabels } from "$lib/i18n";

  setLabels(es);
</script>

<DotGlobe label="Miembros" hub={{ lat: 40.4, lon: -3.7, label: "Madrid" }} arcs={[{ from: { lat: 19.4, lon: -99.1, label: "Ciudad de México" } }]} />
<ThinkingOrb state="listening" announce />
<Metaballs loading />
