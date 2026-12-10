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
- Drills run without power/fuel (power grid is Phase 2)
- Sale prices are fixed (dynamic market is Phase 3)
- No audio yet
- Belts are single-lane

## Phase 2 — Logistics & power ⬜
- ⬜ Two-lane belts, splitters, mergers, underground belts, belt tiers
- ⬜ Electric grid: generators, poles, consumption & brownouts
- ⬜ Assemblers and the next recipe tier (circuits, motors, frames)
- ⬜ Fluids: pumps, pipes, tanks; oil extraction

## Phase 3 — Economy & research ⬜
- ⬜ Dynamic market prices & contracts
- ⬜ Research tree unlocking buildings/recipes
- ⬜ Maintenance and running costs

## Phase 4 — Automation & management ⬜
- ⬜ PLC / logic network, sensors, filters
- ⬜ Workers, shifts, management layer

## Phase 5 — Analytics & polish ⬜
- ⬜ Sankey flow view, heatmaps
- ⬜ Audio (procedural SFX + ambient)

## Phase 6 — Modes & scale ⬜
- ⬜ Scenarios, challenge mode, 150+ recipes, large-map performance work
