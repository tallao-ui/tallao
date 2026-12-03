<!-- The status-diagrams family under setLabels(es). -->
<script lang="ts">
  import { DotMatrix, DynamicIsland, HubDiagram, SegmentCountdown, setLabels, WorldClock } from "$lib";
  import { es } from "$lib/i18n";

  setLabels(es);
</script>

<DynamicIsland activities={[{ id: "a", label: "Desplegando" }, { id: "b", label: "Sincronizando" }]} expanded />
<HubDiagram hubLabel="Bot" nodes={[{ id: "db", label: "Base de datos", status: "down" }]} />
<SegmentCountdown until="2026-12-03T12:00:00Z" now="2026-12-02T12:00:00Z" locale="es" />
<WorldClock now="2026-12-02T12:00:00Z" locale="es" zones={[{ timeZone: "Asia/Tokyo", label: "Tokio" }]} />
<DotMatrix scrub data={[3, 5]} label="Mensajes por día" />
