# FORGE Architecture

```
src/
  core/        engine-agnostic utilities: RNG, noise, ECS registry, shared types
  data/        all game content as plain data (items, resources, recipes, buildings, milestones)
  sim/         deterministic simulation — no DOM, no Pixi
    world.ts         World: terrain, entity stores, occupancy grid, economy, events
    systems/         belts, machines (drills/crafters/outputs), inserters
    simulation.ts    fixed 60 Hz stepper (tick order: drills → crafters → outputs → inserters → belts)
    commands.ts      undo/redo history
    serialize.ts     versioned save format (seed + diffs)
    worldgen*.ts     terrain generation (runs in a Web Worker)
  persistence/ IndexedDB save slots
  render/      PixiJS v8 renderer
    art/             procedural Canvas2D painters → texture atlas (no external assets)
    terrainLayer.ts  chunked ground, water animation, fog
    views.ts         per-building animated views
    renderer.ts      layers, depth sorting, belts/items, shadows, lights, overlays
  input/       pointer/keyboard → game commands
  game/        Game: owns World + Simulation + Renderer + Input; external store for React
  ui/          React HUD (reads Game via useSyncExternalStore, sends commands back)
tests/         vitest: simulation correctness
```

## Principles
- **Simulation is authoritative and headless.** Everything in `sim/` runs in Node tests. The renderer only reads world state and subscribes to world events (`built`, `removed`, `terrain`, …).
- **Fixed timestep.** 60 ticks/s, speed multipliers run more ticks per frame (capped; `lagging` flag when capped).
- **Data-driven content.** Buildings declare footprint, ports, components; adding a recipe or item needs no code.
- **Determinism.** Seeded worldgen; saves store only diffs from the regenerated base map. Save→load→continue is tested to stay in lockstep.
- **Real numbers only.** Every statistic shown comes from the `Stats` counters; conservation tests ensure items are never created or lost.

## Coordinates
Tile (x, y) → screen: `isoX = (x − y)·32`, `isoY = (x + y)·16 − level·12`. Directions 0=E, 1=S, 2=W, 3=N.

## Performance
Measured (Apple Silicon, Chrome) with the 200-cell benchmark factory — 4,160 entities, 3,120 belts, ~5,400 items in motion:

| | 1× speed | 10× speed |
|---|---|---|
| simulation per frame | 0.19 ms | 1.6 ms |
| renderer CPU (zoomed out 0.4×) | 2.2 ms | 2.2 ms |
| Pixi submit (zoomed out 0.4×) | 4.0 ms | 4.0 ms |

Worst case ≈ 8 ms of a 16.7 ms frame. `tests/perf.test.ts` guards the simulation (< 1.5 ms/tick, currently ~0.32 ms in Node).
In a dev build, open `http://localhost:5173/#bench` to load the benchmark factory in the real renderer.

Rendering uses a shared atlas, pooled item sprites and particles, chunk culling and LRU eviction.

## Fluids
`sim/systems/fluids.ts`. Pipes and fluid buildings that touch form a network (rebuilt on change, like power).
A network is one pooled tank: `amount`/`cap` in whole units, one fluid type. Members keep a share only between
rebuilds and in saves (`syncFluidShares` before serialising), so splits/merges conserve every unit; a
demolished member's proportional share is vented and recorded in `stats.destroyed`. Recipes may declare
`fluidIn`, drawn from the crafter's network when a craft starts. Placement refuses anything that would join
two networks holding different fluids.

## Render performance notes

- Terrain chunks, and the ground, belt, object and fog layers, are Pixi render groups. Adding, hiding or showing a chunk then rebuilds only that group's draw list, not the whole scene. Steady frames went from about 3 ms to under 0.1 ms of CPU, and panning across new ground has far fewer dropped frames.
- New chunks are built within a ~4 ms per-frame budget (at least one, at most two per frame) instead of a fixed count.
