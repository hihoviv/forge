# FORGE Roadmap

Status key: ✅ done · 🟡 partial · ⬜ not started

## Phase 1 — Vertical slice ✅
- ✅ Procedural 256×256 iso world (seeded): terraces, rivers/lakes, beaches, forests, 9 resource types, guaranteed starter deposits; generated in a Web Worker
- ✅ Smooth camera: zoom to cursor, pan (drag / WASD / edge-free), minimap navigation, HQ jump
- ✅ Chunked terrain rendering (16×16 chunks, LRU eviction), animated water, cliffs, fog of war / survey radius
- ✅ Placement with ghost preview, rotation, belt drag (L-shaped), demolish rectangle, pipette, undo/redo
- ✅ Terrain preparation: placing on uneven ground levels the footprint for ¢25/tile; trees cleared for ¢15
- ✅ Animated Excavator Drill (3×3) mining real deposits that deplete
- ✅ Conveyor belts: 7.5 items/s, compression, curves, side-loading, seam-correct spacing
- ✅ Robotic Arm (inserter), Blast Furnace (burner fuel, auto recipe), Hydraulic Press, Storage Silo, Freight Terminal
- ✅ 21 items, 13 recipes, all data-driven (`src/data`)
- ✅ Economy: credits, construction cost, full refund on demolish, fixed sale prices at the terminal
- ✅ Live statistics: per-item made/used/net per minute, 10-min history, revenue, credits, machine utilisation, bottleneck list
- ✅ HUD: top bar, toolbar with costs/hotkeys, inspector with status explanations, objectives, notifications, help, settings (UI scale), perf overlay (F3)
- ✅ Day/night cycle with building lights
- ✅ Save/load to IndexedDB (diff-based, deterministic regeneration)
- ✅ Tests: belt throughput & compression, production ratios, fuel/power, depletion, inventory conservation, save/load lockstep, placement/undo

Known Phase 1 simplifications (honest):
- Drills, furnaces and presses stay burner/fuel-free of the grid; only Assembly Plants are electric so far
- Belts are single-lane

## Phase 2 — Logistics & power 🟡
- ✅ Belt Splitter (3-way round-robin, skips blocked exits, optional item filter = sorter)
- ✅ Underground Belts (auto-pairing entrance/exit, 5-tile gap, full throughput, ghost shows range/pairing)
- ✅ Belt tiers: Conveyor 7.5/s, Fast 15/s, Express 22.5/s (research-gated), drag-to-upgrade in place with cost difference, undoable; sub-tick belt entry so single-point feeds reach full rate
- ⬜ Two-lane belts
- ✅ Electric grid: Coal Generator (900 kW, burns fuel only for power drawn), Power Poles (wire reach 9, 7×7 supply), union-find networks, proportional brownouts, power overlay (G), wire rendering
- ✅ Assembly Plant (electric, 150 kW, 4 input ports) and the component tier: circuit board, electric motor, reinforced frame, display panel (25 items, 17 recipes)
- ✅ Fluids: pipes (drag to lay), offshore pumps, oil pumpjacks on seeps, storage tanks and an electric Refinery (plastic, solid fuel, concrete) + alternate plastic-circuit and concrete-frame recipes. Pooled network model (no pressure); mixing two fluids is refused at placement; whole-unit accounting keeps conservation exact

## Phase 3 — Economy & research 🟡
- ✅ Research tree (10 projects, 5 tiers): credits + sample items delivered to R&D Labs; unlocks buildings, recipes, +25% mining, +20% crafting; locked cards in the toolbar open the tree
- ✅ Dynamic market: each unit sold depresses that item's price (0.04%/unit, floor 35%), recovery τ = 150 s; Market tab; realised price per product
- ✅ Contracts: 3 rotating offers sized to the factory, ≤2 active, terminal deliveries count first, premium reward or 50% partial pay on expiry
- ✅ Running costs: drills, furnaces, presses, assemblers and generators charge ¢/min in proportion to measured utilisation (idle = free); shown in Finance, inspector and tooltips (~8% of a basic cell's revenue)

## Onboarding & saves ✅
- ✅ Guided 10-step tutorial (title screen, or ▶ in Help): each step completes from real game state; glows the right buttons, marks target tiles on the map with "Show me"; docks above open windows; progress is kept in saves
- ✅ Saves: save-as panel, autosave every 2/5/10 min into a separate "(autosave)" slot, export/import `.forge.json` files, Continue on the title screen, save & exit, unsaved marker and leave-page warning

## Phase 4 — Automation & management 🟡
- ✅ Blueprints: copy a rectangle of buildings with recipes, filters, arm limits, sensor conditions and on/off state; paste with live ghost preview and cost, rotate in 90° steps, one undo step; tests cover every rotation producing correctly
- ✅ Machine on/off switch (undoable, saved; switched-off machines draw no fuel or power)
- ✅ Smart Robotic Arms: item filter + stock limit (keeps a target topped up to N)
- ✅ Logic Sensor (unlocked by Process Control): reads an item count behind it; holds every machine within 4 tiles while `item < N` / `item > N` is false
- ⬜ Full PLC / wired logic networks
- ⬜ Workers, shifts, management layer

## Phase 5 — Analytics & polish ⬜
- ✅ Scenario personal bests on the menu (fastest win), with a "New personal best!" result
- ✅ Blueprint library: save copied layouts by name and reuse them in any game (stored in the browser)
- ✅ Autosaves start after a minute of play and only the 5 newest are kept
- ✅ Production planner (Statistics → Planner): machines, raw ores, drills, coal and power for any target rate, with per-step recipe choice
- ✅ End game: the Grand Observatory megaproject (unlocked by Robotics) — four delivery stages with payouts, per-stage art, progress in the inspector and objectives, victory screen
- ✅ Market events (career): timed booms on items you make and gluts on items you flood the market with; top-bar countdown chip; saved; deterministic per seed
- ✅ Rising income figures over terminals
- ✅ Utilisation heatmap overlay (▦ Heat): machines by measured utilisation, belts by throughput ÷ capacity, with legend
- ✅ Material-flow Sankey (Stats → Flow): every band is a measured edge (mine → ore → product → market/contracts/fuel/power/research), last 60 s
- ✅ Audio: fully procedural WebAudio — construction/demolition/sale/milestone/research/warning SFX, ambient machine hum, belt rattle, generator rumble, wind and night insects driven by what is on screen; volume setting

## Phase 6 — Modes & scale 🟡
- ✅ Challenge scenarios: 4 data-driven scenarios (fixed seed, budget, head-start research, measured goal, time limit), HUD with live progress + clock, win/lose dialog, saved with the game
- ✅ Large-factory benchmark: 4,160 entities at ~0.3 ms/tick (tests/perf.test.ts, dev #bench route)
- 🟡 Content: 38 items, 30 recipes, 20 research projects across 7 tiers — precision parts, rare earths, photonics and robotics chains ending in the ¢1,000 Robotic Unit; integrity tests guarantee every item has a source, every recipe adds value, and research samples are craftable when required
- ⬜ 150+ recipes
