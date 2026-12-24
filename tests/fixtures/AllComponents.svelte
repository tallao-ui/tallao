<!-- Every component with sample content: used by the axe and SSR tests. -->
<script lang="ts">
  import {
    Alert,
    FlowNode,
    CartLine,
    MediaGallery,
    Price,
    ProductCard,
    SwatchPicker,
    CategoryNav,
    GlassPanel,
    ThemeToggle,
    EdgeLight,
    TiltCard,
    GlassBubble,
    Grain,
    Confetti,
    Switch as LiquidSwitch,
    Badge,
    Button,
    Card,
    CardContent,
    CardFooter,
    CardHeader,
    CardTitle,
    Checkbox,
    ConfirmDialog,
    Dialog,
    Field,
    Input,
    PasswordInput,
    ColorPicker,
    EmojiPicker,
    TemplateTextarea,
    PasswordStrength,
    FloatingScene,
    ScenePlayer,
    ChatThread,
    PromptInput,
    Select,
    Stat,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    Tabs,
    DocumentTabs,
    CodeDiff,
    Textarea,
    ThemeScope,
    ToolCallCard,
    Steps,
    TagInput,
    SortableList,
    TreeView,
    Beam,
    ProgressiveBlur,
    ReadingProgress,
    Terminal,
    EventFeed,
    SuggestionChips,
    CodeBlock,
    Sources,
    UsageMeter,
    InputOTP,
    NavMenu,
    BottomNav,
    DataTable,
    BarChart,
    BarList,
    BigNumber,
    ChartCard,
    ChartLegend,
    ComparisonBar,
    SegmentedBar,
    CohortGrid,
    DashboardGrid,
    DashboardItem,
    DonutChart,
    Funnel,
    Gauge,
    Heatmap,
    IconArray,
    KpiCard,
    LineChart,
    ScatterChart,
    Sparkline,
    Timeline,
    AppShell,
    DescriptionList,
    DiffView,
    EmptyState,
    FilterBar,
    FilterChip,
    Kbd,
    ShortcutList,
    SyncStatus,
    PageHeader,
    SaveBar,
    SavedViews,
    Sidebar,
    ApprovalCard,
    ContextCards,
    InsightCard,
    RecommendationCard,
    StreamingText,
    TaskList,
    Thinking,
    ToolChips,
    RadarChart,
    RollingCounter,
    CardStack,
    CalendarHeatmap,
    DateRangePicker,
    SankeyChart,
    StatusLight,
    AgentDesk,
    PixelSprite,
    SpeechBubble,
    Stage,
    DotMatrix,
    SwipeDeck,
    WheelPicker,
    TimeWheel,
    DateWheel,
    DynamicIsland,
    HubDiagram,
    SegmentCountdown,
    WorldClock,
    DotGlobe,
    ThinkingOrb,
    ParticleField,
    AsciiWake,
    Metaballs,
    HoldToConfirm,
    SlideToConfirm,
    InlineConfirm,
    RadialMenu,
    HoverCard,
    AvatarGroup,
    ImageCropper,
  } from "$lib/components";

  let { dialogOpen = false }: { dialogOpen?: boolean } = $props();
  let beamBox = $state<HTMLElement>();
  let beamFrom = $state<HTMLElement>();
  let beamTo = $state<HTMLElement>();
</script>

<ThemeScope source="tallao">
  <main>
    <h1>Demo</h1>
    <Button>Save</Button>
    <Button href="/x" disabled>Link</Button>
    <Badge variant="success">ok</Badge>
    <Alert variant="error" title="Error" onDismiss={() => {}}>Something went wrong</Alert>
    <Field label="Name" required><Input /></Field>
    <Field label="Secret"><PasswordInput name="secret" /></Field>
    <FloatingScene tiles={["IF", "GOTO"]}><p>Over the scene</p></FloatingScene>
    <ChatThread label="Chat"><p>One message</p></ChatThread>
    <ScenePlayer label="Tour" scenes={[{ id: "a", title: "Intro", duration: 3000, caption: "Hello" }, { id: "b", title: "End", duration: 2000 }]}>
      {#snippet scene(s, p)}<p>{s.title} {Math.round(p * 100)}</p>{/snippet}
    </ScenePlayer>
    <Field label="Role"><Select options={[{ value: "a", label: "A" }]} /></Field>
    <Field label="Notes"><Textarea /></Field>
    <Checkbox label="Agent" />
    <Stat label="Cost" value="$1" />
    <Card>
      <CardHeader><CardTitle level={2}>Title</CardTitle></CardHeader>
      <CardContent>Content</CardContent>
      <CardFooter><Button>Accept</Button></CardFooter>
    </Card>
    <Table>
      <TableHeader><TableRow><TableHead>Col</TableHead></TableRow></TableHeader>
      <TableBody><TableRow><TableCell>Value</TableCell></TableRow></TableBody>
    </Table>
    <DocumentTabs items={[{ id: "a", label: "Notes" }, { id: "b", label: "Chat", busy: true }, { id: "c", label: "Draft", dirty: true }]} ariaLabel="Open documents" onclose={() => {}} onadd={() => {}} />
    <Tabs items={[{ id: "a", label: "One" }, { id: "b", label: "Two", count: 2 }]} ariaLabel="Sections">
      {#snippet children(active)}<p>Panel {active}</p>{/snippet}
    </Tabs>
    <ToolCallCard name="publish_post" args={{ title: "Hello" }} onApprove={() => {}} onReject={() => {}} />
    <PromptInput />
    <Steps steps={[
      { title: "Review the draft", status: "done" },
      { title: "Publish the post", status: "running", description: "On Valhalla" },
      { title: "Rebuild the site", status: "pending" },
      { title: "Announce it on Discord", status: "failed" },
    ]} />
    <SuggestionChips suggestions={["Write the recap", "Publish on Cardback"]} onSelect={() => {}} />
    <CodeBlock code={"const x = 1;"} language="ts" fileName="app.ts" />
    <CodeDiff before={"a\nb\nc\nd\ne\nf\ng\nh"} after={"a\nB\nc\nd\ne\nf\ng\nH"} ariaLabel="Edit" context={1} />
    <CodeDiff before={"a\nb"} after={"a\nc"} mode="split" ariaLabel="Split edit" />
    <Sources sources={[
      { url: "https://example.com/guide", title: "Tournament guide", domain: "example.com" },
      { url: "https://other.com/note", title: "Patch notes" },
    ]} />
    <UsageMeter used={8100} max={10000} cost="$0.42" />
    <InputOTP groupSize={3} />
    <NavMenu label="More" groups={[{ label: "Sites", items: [{ label: "Valhalla", href: "/", description: "The hub", icon: "home" }, { label: "Later", soon: true }] }]} />
    <BottomNav ariaLabel="Bottom bar" current="home" items={[{ id: "home", label: "Home", href: "/", icon: "home" }, { id: "me", label: "Me", href: "/me", icon: "user" }]} />
    <DataTable
      caption="Filtered"
      rows={[{ id: "a", name: "Ana", points: 3 }, { id: "b", name: "Bea", points: 7 }]}
      rowKey="id"
      columns={[
        { key: "name", header: "Name", filter: "text" },
        { key: "points", header: "Points", filter: "range" },
      ]}
    />
    <DashboardGrid>
      <KpiCard label="Win rate" value={52.4} unit="%" delta={1.8} deltaLabel="vs last patch" trend={[49, 50, 52.4]} target={55} locale="en" />
      <ChartCard title="Role share" description="By patch" source="Match API" sourceHref="/source" span={2}>
        <BarChart title="Role share by patch" hideTitle data={[{ patch: "1.0", dps: 50, tank: 20 }, { patch: "1.1", dps: 55, tank: 25 }]} x="patch" series={[{ key: "dps", label: "DPS" }, { key: "tank", label: "Tank" }]} stacked orientation="horizontal" locale="en" />
      </ChartCard>
      <DashboardItem span="full"><BigNumber value={1240000} unit="matches" label="analysed this patch" locale="en" /></DashboardItem>
    </DashboardGrid>
    <LineChart title="Stacked roles" data={[{ patch: "1.0", dps: 50, tank: 20 }, { patch: "1.1", dps: 55, tank: 25 }]} x="patch" series={[{ key: "dps", label: "DPS" }, { key: "tank", label: "Tank" }]} stacked locale="en" />
    <DonutChart title="Picks by element" data={[{ label: "Fire", value: 40 }, { label: "Water", value: 30 }]} locale="en" />
    <DonutChart title="Nothing yet" data={[]} />
    <ScatterChart title="Pick rate against win rate" data={[{ x: 18, y: 54, label: "Kaela", group: "Fire" }, { x: 6, y: 47, label: "Moss", group: "Grass" }]} xLabel="Pick rate" yLabel="Win rate" yRef={50} showLabels locale="en" />
    <Heatmap title="Matchups" data={[{ x: "Fire", y: "Water", value: 62 }, { x: "Water", y: "Fire", value: 38 }]} cornerLabel="Attacker" locale="en" />
    <Funnel title="New players" data={[{ label: "Visited", value: 1000 }, { label: "Signed up", value: 400 }]} locale="en" />
    <BarList title="Most picked" ranked data={[{ label: "Kaela", value: 18, href: "/kaela", note: "Fire" }, { label: "Tide", value: 12 }]} locale="en" />
    <p>Trend <Sparkline data={[12, 9, 11, 18]} label="Pick rate" locale="en" /></p>
    <BarList title="Voice minutes" segmented data={[{ label: "Lobby", value: 240 }, { label: "Raid", value: 120 }]} locale="en" />
    <p>Bot <StatusLight status="ok">Online</StatusLight>, stream <StatusLight status="live" size="sm" /></p>
    <AgentDesk name="Scout" state="waiting" look="headphones" tone={2} note="2 waiting" bubble="2" />
    <SpeechBubble tone="warning" pixel>2 waiting</SpeechBubble>
    <Stage width={40} height={20} pixelated zoomable label="Room">
      <PixelSprite frames={[["ab", "ba"]]} palette={{ a: "#000", b: "#fff" }} label="Checker" />
    </Stage>
    <DotMatrix data={[120, 98, 0, 143]} label="Messages per day, last 4 days: busiest 143, today 143" />
    <Gauge value={52.4} label="Win rate" target={55} locale="en" />
    <Gauge value={80} label="Completion" variant="ring" locale="en" />
    <IconArray value={7} total={10} label="players pick a Fire lead" />
    <IconArray value={3} total={5} label="wins" shape="person" showSummary={false} />
    <Timeline ariaLabel="Season" locale="en" items={[{ date: "2026-11-03", title: "Patch 1.2", tag: "Patch", tone: "accent", href: "/patch" }, { date: "Season 3", title: "Ladder reset", current: true }]} />
    <ComparisonBar title="Side win rate" left={{ label: "Blue side", value: 5230 }} right={{ label: "Red side", value: 4770 }} locale="en" />
    <SegmentedBar title="Revenue by channel" locale="en" segments={[{ label: "Online", value: 26800, delta: 21.6 }, { label: "Subscriptions", value: 16400, delta: -6.8 }, { label: "In-store", value: 12200 }]} />
    <CohortGrid title="Retention" periods={["M0", "M1", "M2"]} sizeLabel="Size" locale="en" cohorts={[{ label: "Jul", size: 486, values: [100, 64, 52] }, { label: "Aug", size: 512, values: [100, 61] }]} />
    <ChartLegend items={[{ label: "Fire", value: "40%" }, { label: "Water" }]} aria-label="Elements" />
    <PageHeader title="Posts" level={2} description="Everything published.">
      {#snippet status()}<Badge variant="success" dot>Live</Badge>{/snippet}
      {#snippet meta()}Updated today{/snippet}
      {#snippet actions()}<Button>New post</Button>{/snippet}
    </PageHeader>
    <FilterBar
      value={{ status: "Draft" }}
      filters={[
        { key: "status", label: "Status", type: "select", options: ["Draft", "Published"] },
        { key: "featured", label: "Featured", type: "boolean" },
        { key: "since", label: "Since", type: "date", hidden: true },
      ]}
    >
      {#snippet end()}<SavedViews views={[{ name: "Drafts", query: { status: "Draft" } }]} current="Drafts" onSave={() => {}} />{/snippet}
    </FilterBar>
    <FilterChip label="Author" type="text" value="ana" />
    <EmptyState level={2} title="No posts yet" description="Write the first one." actionLabel="New post" actionHref="/new" />
    <EmptyState level={2} variant="no-results" onClearFilters={() => {}} />
    <EmptyState level={2} variant="error" description="The API answered 500." onRetry={() => {}} />
    <SaveBar dirty onCancel={() => {}} secondaryActions={[{ id: "add", label: "Save and add another" }]} />
    <DiffView changes={[
      { field: "title", label: "Title", before: "Hello", after: "Hello, world" },
      { field: "tags", label: "Tags", before: null, after: ["news"] },
      { field: "excerpt", label: "Excerpt", before: "Old", after: null },
    ]} />
    <DiffView compact ariaLabel="Compact changes" changes={[{ field: "status", label: "Status", before: "Draft", after: "Published" }]} />
    <p>Search with <Kbd keys={["Mod", "K"]} /> or <Kbd>Esc</Kbd></p>
    <SyncStatus status="ready" live onRefresh={() => {}} refreshKey="R" />
    <ShortcutList shortcuts={[{ keys: ["R"], label: "Refresh" }, { keys: ["J", "K"], label: "Next / previous row", alternatives: true, group: "Rows" }]} />
    <DescriptionList ariaLabel="About" items={[{ label: "Created", value: "3 Nov 2026" }, { label: "Author", value: "Ana", href: "/users/ana" }, { label: "API path", value: "/api/posts/42", copy: true }, { label: "Deleted" }]} />
    <DataTable
      caption="Admin list"
      rows={[{ id: "a", title: "Patch notes", status: "Draft" }]}
      rowKey="id"
      columns={[{ key: "title", header: "Title", sortable: true }, { key: "status", header: "Status" }]}
      densityToggle
      columnChooser
      density="compact"
      rowHref={(row) => `/posts/${row.id}`}
    >
      {#snippet rowActions(row)}<Button variant="ghost" size="sm" ariaLabel={`Edit ${row.title}`}>Edit</Button>{/snippet}
    </DataTable>
    <DataTable caption="Failed list" rows={[]} rowKey="id" columns={[{ key: "title", header: "Title" }]} error="Could not load" onRetry={() => {}} />
    <DataTable caption="Loading list" rows={[]} rowKey="id" columns={[{ key: "title", header: "Title" }]} loading />
    <AppShell landmarks={false} height="auto">
      {#snippet sidebar({ mobile })}<Sidebar ariaLabel={mobile ? "Mobile navigation" : "Shell navigation"} groups={[{ items: [{ id: "posts", label: "Posts", href: "/posts" }] }]} />{/snippet}
      {#snippet user()}<Button variant="ghost" size="sm">Ana</Button>{/snippet}
      <p>Shell content</p>
    </AppShell>
    <Thinking running summary="Reading the brief" seconds={4} steps={["Read the brief"]} />
    <Thinking seconds={12}>It weighed two options.</Thinking>
    <StreamingText text="The notes are live. Kaela fell" streaming />
    <ToolChips messages={1} calls={[
      { id: "1", verb: "Read", target: "brief.md", icon: "file" },
      { id: "2", verb: "Write", target: "Schedule.tsx", icon: "edit", added: 74, removed: 41 },
      { id: "3", verb: "Publish", target: "post #42", name: "publish_post", args: { id: 42 }, status: "running" },
    ]} />
    <TaskList tasks={[
      { id: "a", title: "Collect match data", status: "done", meta: "12 s" },
      { id: "b", title: "Recompute tier list", status: "running", done: 3, total: 8, detail: "Three elements done." },
      { id: "c", title: "Write the summary" },
      { id: "d", title: "Post to Discord", status: "failed" },
    ]} />
    <TaskList variant="capsule" label="Run tasks" tasks={[{ id: "a", title: "Collect", status: "done" }, { id: "b", title: "Compute", status: "running" }]} />
    <ApprovalCard
      level={2}
      requester="Publisher agent"
      title="Publish the patch notes"
      description="The post goes live now."
      changes={[{ field: "status", label: "Status", before: "In review", after: "Published" }]}
      tool="publish_post"
      args={{ id: 42 }}
      risk="Visible to every visitor."
      onApprove={() => {}}
      onReject={() => {}}
      onEdit={() => {}}
    />
    <ApprovalCard level={2} title="Delete the draft" status="rejected" />
    <ContextCards items={[{ id: "1", title: "brief.md", type: "file", meta: "4.2 KB" }, { id: "2", title: "Post #42", type: "record", href: "/posts/42" }]} onRemove={() => {}} />
    <RecommendationCard level={2} title="Feature the patch notes" description="Most read this week." reasons={["9,810 views"]} confidence="high" actionLabel="Feature it" onAction={() => {}} onDismiss={() => {}} />
    <InsightCard level={2} title="Kaela's pick rate doubled" label="Pick rate" value={18.4} unit="%" delta={9.1} trend={[9, 14, 18.4]} text="After patch 1.1." actionLabel="Open the table" actionHref="/meta" locale="en" />
    <RadarChart title="Stats" axis="stat" locale="en" data={[{ stat: "Damage", a: 9, b: 5 }, { stat: "Speed", a: 7, b: 4 }, { stat: "Guard", a: 3, b: 9 }]} series={[{ key: "a", label: "Kaela" }, { key: "b", label: "Oskar" }]} />
    <p>Online <RollingCounter value={1249} label="Players online" locale="en" size="sm" /></p>
    <CardStack items={["One", "Two", "Three"]} label="Deck">
      {#snippet card(item)}<p>{item}</p>{/snippet}
    </CardStack>
    <CalendarHeatmap title="Activity" unit="matches" locale="en" data={[{ date: "2026-10-28", value: 3 }, { date: "2026-11-03", value: 7 }, { date: "2026-11-10", value: 0 }]} />
    <DateRangePicker value={{ start: "2026-11-01", end: "2026-11-07" }} name="period" locale="en" />
    <SankeyChart title="Flows" locale="en" links={[{ source: "A", target: "B", value: 5 }, { source: "A", target: "C", value: 3 }, { source: "B", target: "D", value: 4 }, { source: "C", target: "D", value: 3 }]} />
    <Dialog open={dialogOpen} title="Dialog" description="Details"><p>Body</p></Dialog>
    <TagInput values={["123456789012345678"]} ariaLabel="Role ids" name="roles" />
    <SortableList ariaLabel="Steps" items={["Reply", "Give coins"]} key={(s) => s} label={(s) => s} onReorder={() => {}}>
      {#snippet row(s)}{s}{/snippet}
    </SortableList>
    <SortableList ariaLabel="Flow" variant="bare" items={["Cooldown", "Give coins"]} key={(s) => s} label={(s) => s} onReorder={() => {}}>
      {#snippet row(s, i)}<FlowNode index={i + 1} label={s} description="Once a day" status={i === 0 ? "done" : "skipped"} onclick={() => {}} color="rgb(var(--ta-series-3))" />{/snippet}
    </SortableList>
    <ol><li><FlowNode label="Reply" description="Only the member sees it" status="running" invalid>
      <span>embed.title: too long</span>
      {#snippet actions()}<Button variant="ghost" size="icon" ariaLabel="More for Reply">…</Button>{/snippet}
    </FlowNode></li></ol>
    <ThemeToggle storageKey={null} transition="none" />
    <TreeView ariaLabel="Outline" expanded={["a"]} selected="a1" items={[{ id: "a", label: "Commands", badge: "2", children: [{ id: "a1", label: "ping" }, { id: "a2", label: "booth" }] }, { id: "b", label: "Panels" }]} />
    <div bind:this={beamBox} style="position: relative">
      <span bind:this={beamFrom}>Agent</span> <span bind:this={beamTo}>Search</span>
      <Beam container={beamBox} from={beamFrom} to={beamTo} />
    </div>
    <Terminal title="agent · ~/app" autoplay={false} lines={[{ kind: "command", text: "pnpm test" }, { text: "506 passed" }, { kind: "success", text: "All checks passed" }]} />
    <div style="position: relative; height: 6rem">
      <p>Behind the blur</p>
      <ProgressiveBlur size="50%" />
    </div>
    <ReadingProgress />
    <Button variant="aurora">Start</Button>
    <EventFeed events={[{ id: 1, title: "Read post #42", time: "12:03", tone: "info" }, { id: 2, title: "Run started" }]} />
    <ConfirmDialog title="Are you sure?" onConfirm={() => {}} />
    <GlassPanel liquid aria-label="Glass">Glass</GlassPanel>
    <EdgeLight color="accent-2"><p>Edge light</p></EdgeLight>
    <TiltCard><p>Tilt card</p><a href="#tilt">Open</a></TiltCard>
    <GlassBubble size={64}><p>Under the lens</p></GlassBubble>
    <div style="position: relative"><p>Grainy</p><Grain animated /></div>
    <Confetti fire={0}><Button>Celebrate</Button></Confetti>
    <LiquidSwitch variant="liquid" label="Liquid" />
    <CategoryNav ariaLabel="Groups" current="a" items={[{ id: "a", label: "Welcome", href: "?g=a", icon: "user", count: "3/7", lit: true }, { id: "b", label: "Custom", count: 2, onclick: () => {} }]} />
    <SwipeDeck items={["Kaela", "Oskar"]} leftLabel="Reject" rightLabel="Approve" onundo={() => {}}>
      {#snippet card(item)}<p>{item}</p>{/snippet}
    </SwipeDeck>
    <WheelPicker options={["EU", "US", "Asia"]} value="US" ariaLabel="Region" name="region" />
    <Field label="Reset at"><TimeWheel value="18:30" hour12 name="reset" /></Field>
    <DateWheel value="2001-04-12" locale="en" minYear={1990} maxYear={2010} name="birthday" />
    <DynamicIsland activities={[{ id: "deploy", label: "Deploying", detail: "02:14", progress: 0.4 }, { id: "sync", label: "Syncing" }]} />
    <HubDiagram hubLabel="Bot" hubIcon="bot" nodes={[{ id: "db", label: "Database", icon: "database", status: "ok" }, { id: "api", label: "Gateway", icon: "globe", status: "warn" }, { id: "q", label: "Queue", status: "down" }]} onselect={() => {}} />
    <SegmentCountdown label="Launch" until="2026-12-24T18:00:00Z" now="2026-12-02T12:00:00Z" locale="en" size="sm" />
    <WorldClock now="2026-12-02T12:00:00Z" locale="en" analog zones={[{ timeZone: "Europe/Madrid", label: "Madrid" }, { timeZone: "Asia/Tokyo", label: "Tokyo" }]} />
    <DotMatrix scrub data={[120, 98, 0, 143]} columns={["Mon", "Tue", "Wed", "Thu"]} label="Messages per day, last 4 days" />
    <Field label="Accent"><ColorPicker value="#22d3ee" name="accent" alpha swatches={["#ff3366", { value: "#22d3ee", label: "Cyan" }]} /></Field>
    <ColorPicker value="#ff3366" inline={false} ariaLabel="Embed color" />
    <EmojiPicker custom={[{ id: "kit", name: "kit logo", url: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" }]} />
    <Field label="Welcome message"><TemplateTextarea value="Hi {'{user}'}" name="welcome" variables={[{ name: "user", description: "Who joined", example: "Ana" }]} /></Field>
    <PasswordStrength value="hunter22" />
    <DotGlobe label="Members by region" hub={{ lat: 40.4, lon: -3.7, label: "Madrid" }} points={[{ lat: 19.4, lon: -99.1, value: 420, label: "Mexico City" }]} arcs={[{ from: { lat: 19.4, lon: -99.1, label: "Mexico City" } }]} />
    <ThinkingOrb state="thinking" status="Reading the server" />
    <div style="position: relative; height: 8rem"><ParticleField shape="ring" /></div>
    <AsciiWake shape="torus" glyphs="blocks" />
    <Metaballs loading />
    <HoldToConfirm tone="danger" onconfirm={() => {}}>Delete server</HoldToConfirm>
    <SlideToConfirm label="Slide to publish" onconfirm={() => {}} />
    <InlineConfirm onconfirm={() => {}}>Remove role</InlineConfirm>
    <RadialMenu label="Quick actions" items={[{ icon: "plus", label: "New" }, { icon: "copy", label: "Duplicate" }]} />
    <HoverCard ariaLabel="Profile">
      {#snippet trigger(props)}<a {...props} href="#member">@member</a>{/snippet}
      <p>Moderator</p>
    </HoverCard>
    <AvatarGroup max={2} avatars={[{ name: "Ana Ruiz" }, { name: "Bo Chen" }, { name: "Cleo Diaz" }]} />
    <ImageCropper src="data:image/png;base64,iVBORw0KGgo=" round />
    <ImageCropper src={null} />
    <Price value={49.9} currency="USD" compareAt={59.9} from />
    <SwatchPicker legend="Finish" value="sand" options={[{ value: "sand", label: "Sand", color: "#d8cbb3" }, { value: "ink", label: "Ink", color: "#1c1c1e", soldOut: true }]} />
    <MediaGallery label="Photos of Mini X" images={[{ src: "/a.png", alt: "Front" }, { src: "/b.png", alt: "Back" }]} />
    <ProductCard href="#mini-x" title="Mini X" image="/a.png" detail="12 h battery" price={29.99} currency="USD" colors={[{ label: "Black", color: "#1c1c1e" }]} />
    <CartLine title="Mini X" detail="Black" quantity={2} price={29.99} currency="USD" onremove={() => {}} />
  </main>
</ThemeScope>
