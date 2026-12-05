<!-- tallao starter "dashboard" (from src/DashboardDemo.svelte). Copy it, keep the order of the pieces and who owns which state, change the data.
     Your root layout imports "tallao/tokens.css" and "tallao/base.css" once. Refresh it with: npx tallao starter dashboard <path> --force -->
<!--
  tallao — the Dashboard demo
  One public report built only from the kit: a patch report for an invented hero game (every
  figure is made up). It is a composition to copy, not a component:

    first row   KpiCard ×4 (value, delta against the last period, a trend, a target)
    charts      ChartCard around each chart, `span` per item: ScatterChart, LineChart (with a
                ToggleGroup in the card's toolbar), BarList, DonutChart, BarChart, Heatmap, Funnel
    figures     ComparisonBar, Gauge, BigNumber, IconArray, Timeline

  Every chart takes plain arrays and carries its values in text; pass `locale` and `format`.
-->
<script lang="ts">
  import {
    BarChart,
    BarList,
    BigNumber,
    ChartCard,
    ComparisonBar,
    DashboardGrid,
    DonutChart,
    Funnel,
    Gauge,
    Heatmap,
    IconArray,
    KpiCard,
    LineChart,
    ScatterChart,
    Timeline,
    ToggleGroup,
  } from "tallao";

  const percent = (n: number) => `${n.toLocaleString("en", { maximumFractionDigits: 1 })}%`;
  const signedPoints = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("en", { maximumFractionDigits: 1 })} pp`;

  const roles = [
    { key: "duelist", label: "Duelist" },
    { key: "vanguard", label: "Vanguard" },
    { key: "support", label: "Support" },
    { key: "controller", label: "Controller" },
  ];
  const roleShare = [
    { patch: "0.9", duelist: 38, vanguard: 24, support: 22, controller: 16 },
    { patch: "1.0", duelist: 36, vanguard: 25, support: 22, controller: 17 },
    { patch: "1.1", duelist: 41, vanguard: 21, support: 21, controller: 17 },
    { patch: "1.2", duelist: 34, vanguard: 26, support: 23, controller: 17 },
  ];
  const heroes = [
    { label: "Kaela", group: "Duelist", x: 18.4, y: 53.8 },
    { label: "Brann", group: "Vanguard", x: 14.1, y: 51.2 },
    { label: "Ysolde", group: "Support", x: 12.7, y: 52.6 },
    { label: "Riven", group: "Duelist", x: 11.9, y: 48.3 },
    { label: "Thorne", group: "Controller", x: 9.6, y: 50.4 },
    { label: "Mirel", group: "Support", x: 8.8, y: 49.1 },
    { label: "Oskar", group: "Vanguard", x: 7.2, y: 54.6 },
    { label: "Nyx", group: "Controller", x: 6.4, y: 46.9 },
    { label: "Dara", group: "Duelist", x: 5.1, y: 51.7 },
    { label: "Fenn", group: "Support", x: 3.3, y: 47.5 },
    { label: "Vex", group: "Controller", x: 2.5, y: 55.9 },
  ];
  const topPicks = heroes.slice(0, 8).map((h) => ({ label: h.label, value: h.x, note: h.group, href: `#${h.label.toLowerCase()}` }));
  const tiers = [
    { label: "S tier", value: 4 },
    { label: "A tier", value: 9 },
    { label: "B tier", value: 14 },
    { label: "C tier", value: 8 },
    { label: "D tier", value: 3 },
  ];
  const trends = {
    win: [
      { patch: "0.8", kaela: 49.2, oskar: 51.0, nyx: 50.8 },
      { patch: "0.9", kaela: 50.1, oskar: 51.9, nyx: 49.6 },
      { patch: "1.0", kaela: 51.4, oskar: 52.2, nyx: 49.9 },
      { patch: "1.1", kaela: 55.2, oskar: 53.0, nyx: 48.1 },
      { patch: "1.2", kaela: 53.8, oskar: 54.6, nyx: 46.9 },
    ],
    pick: [
      { patch: "0.8", kaela: 9.4, oskar: 6.1, nyx: 9.8 },
      { patch: "0.9", kaela: 10.8, oskar: 6.0, nyx: 9.1 },
      { patch: "1.0", kaela: 12.9, oskar: 6.6, nyx: 8.2 },
      { patch: "1.1", kaela: 21.3, oskar: 6.9, nyx: 7.0 },
      { patch: "1.2", kaela: 18.4, oskar: 7.2, nyx: 6.4 },
    ],
  };
  let measure = $state<"win" | "pick">("win");
  const trendSeries = [
    { key: "kaela", label: "Kaela" },
    { key: "oskar", label: "Oskar" },
    { key: "nyx", label: "Nyx" },
  ];
  const roleNames = roles.map((r) => r.label);
  const matchupValues = [
    [50, 54.2, 47.1, 51.8],
    [45.8, 50, 53.4, 48.9],
    [52.9, 46.6, 50, 55.3],
    [48.2, 51.1, 44.7, 50],
  ];
  const matchups = roleNames.flatMap((y, r) => roleNames.map((x, c) => ({ x, y, value: matchupValues[r][c] })));
  const ladder = [
    { label: "Finished placements", value: 412000 },
    { label: "Reached Gold", value: 238000 },
    { label: "Reached Platinum", value: 96500 },
    { label: "Reached Diamond", value: 21400 },
    { label: "Reached Master", value: 3100 },
  ];
  const patchEvents = [
    { date: "2026-10-06", title: "Patch 1.1", description: "Kaela's dash resets on takedown. Pick rate doubles in a week.", tag: "Patch", tone: "warning" as const },
    { date: "2026-10-18", title: "Autumn Open finals", description: "Kaela picked or banned in 31 of 34 maps.", tag: "Tournament" },
    { date: "2026-11-03", title: "Patch 1.2", description: "Dash reset removed, Oskar's shield up 10%.", tag: "Patch", tone: "accent" as const, current: true },
    { date: "2026-11-24", title: "Patch 1.3 preview", description: "Controller rework on the test server.", tag: "Upcoming" },
  ];
  const daily = [31, 34, 33, 38, 44, 52, 49, 41, 40, 43, 47, 55, 61, 58];
</script>

<DashboardGrid>
  <KpiCard label="Matches analysed" value={1240000} delta={8.2} deltaFormat={(n) => `${n > 0 ? "+" : ""}${n}%`} deltaLabel="vs patch 1.1" trend={daily} locale="en" />
  <KpiCard label="Top hero win rate" value={55.9} format={percent} delta={0.7} deltaFormat={signedPoints} deltaLabel="Vex, vs patch 1.1" goodWhen="none" trend={[53.1, 54.0, 54.4, 55.2, 55.9]} />
  <KpiCard label="Most banned: Kaela" value={41} format={percent} delta={6} deltaFormat={signedPoints} deltaLabel="vs patch 1.1" goodWhen="down" trend={[22, 25, 28, 35, 41]} />
  <KpiCard label="Heroes within 48–52%" value={61} format={percent} delta={9} deltaFormat={signedPoints} deltaLabel="vs patch 1.1" trend={[48, 50, 49, 52, 61]} target={75} targetLabel="Balance target" />

  <ChartCard title="Pick rate against win rate" description="Top right is strong and popular; bottom right is popular but losing." span={2} source="Ranked matches, Gold and above">
    <ScatterChart title="Pick rate against win rate, per hero" hideTitle data={heroes} xLabel="Pick rate" yLabel="Win rate" yRef={50} showLabels format={percent} height={300} />
  </ChartCard>
  <ChartCard title={measure === "win" ? "Win rate by patch" : "Pick rate by patch"} description="Kaela's 1.1 spike and the 1.2 correction." span={2} source="Ranked matches, Gold and above">
    {#snippet toolbar()}
      <ToggleGroup
        ariaLabel="Measure"
        variant="segmented"
        required
        bind:value={measure}
        options={[{ value: "win", label: "Win rate" }, { value: "pick", label: "Pick rate" }]}
      />
    {/snippet}
    <LineChart
      title={measure === "win" ? "Win rate by patch" : "Pick rate by patch"}
      hideTitle
      data={trends[measure]}
      x="patch"
      xLabel="Patch"
      series={trendSeries}
      domain={measure === "win" ? [44, 58] : undefined}
      format={percent}
      height={300}
    />
  </ChartCard>

  <ChartCard title="Most picked" description="Share of ranked matches.">
    <BarList ariaLabel="Most picked heroes" data={topPicks} ranked limit={6} format={percent} />
  </ChartCard>
  <ChartCard title="Tier list shape" description="Heroes per tier after 1.2.">
    <DonutChart title="Heroes per tier" hideTitle data={tiers} centerLabel="Heroes" legend="bottom" size={170} locale="en" />
  </ChartCard>
  <ChartCard title="Role share by patch" description="Share of all picks, by role." span={2}>
    <BarChart title="Role share by patch" hideTitle data={roleShare} x="patch" xLabel="Patch" series={roles} stacked format={percent} height={260} />
  </ChartCard>

  <ChartCard title="Role matchups" description="Win rate of the row's role against the column's." span={2} note="50% is an even matchup">
    <Heatmap title="Win rate by role matchup" hideTitle data={matchups} cornerLabel="Row vs column" format={percent} />
  </ChartCard>
  <ChartCard title="Ranked ladder" description="How far players climbed this season.">
    <Funnel title="Ranked ladder this season" hideTitle data={ladder} align="left" locale="en" />
  </ChartCard>
  <ChartCard title="Balance" description="Side advantage and the season so far.">
    <div class="stack">
      <ComparisonBar ariaLabel="Win rate by side" left={{ label: "Attack", value: 51.6 }} right={{ label: "Defence", value: 48.4 }} format={percent} showShare={false} />
      <Gauge value={72} label="Season progress" format={percent} size={170} class="center" />
    </div>
  </ChartCard>

  <ChartCard title="The patch in one number" span={2}>
    <div class="infographic">
      <BigNumber value={1240000} unit="matches" label="analysed since patch 1.2 went live" size="xl" locale="en" />
      <IconArray value={7} total={10} label="ranked matches had a Kaela pick or ban" shape="person" />
    </div>
  </ChartCard>
  <ChartCard title="How we got here" span={2}>
    <Timeline items={patchEvents} ariaLabel="Patch history" locale="en" />
  </ChartCard>
</DashboardGrid>

<style>
  .stack { display: flex; flex-direction: column; gap: 1rem; }
  .infographic { display: flex; flex-wrap: wrap; align-items: center; gap: 1.5rem 2.5rem; }
  .stack :global(.center) { align-self: center; }
</style>
