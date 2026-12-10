import type { Game } from '../../game/game';
import { GROUND_NAMES, H_MOUNTAIN, H_WATER } from '../../sim/constants';
import { RESOURCE_BY_INDEX } from '../../data/resources';
import { BUILDING } from '../../data/buildings';
import { fmtCredits, fmtNum } from '../format';

/** keep the readout clear of the ghost and its port arrows (one tile beyond the footprint, at this zoom) */
function tipOffset(game: Game): number {
  if (game.tool.type !== 'build') return 18;
  const d = BUILDING[game.tool.kind];
  if (game.placement && game.placement.count > 1) return 18; // dragging lines: the cursor is at the line's end
  return Math.max(18, ((d.w + d.h) / 2 + 1) * 32 * game.renderer.camera.zoom + 8);
}

/** Cost / validity readout that follows the cursor while placing. */
export function CursorTip({ game, x, y }: { game: Game; x: number; y: number }) {
  const p = game.placement;
  if (!p || game.tool.type !== 'build') return null;
  return (
    <div className={'cursor-tip ' + (p.ok ? '' : 'bad')} style={{ left: x + tipOffset(game), top: y + 14 }}>
      <b>
        {BUILDING[game.tool.kind].name}
        {p.count > 1 ? ` ×${p.count}` : ''}
      </b>
      <span className="mono">{game.world.mode === 'sandbox' ? 'free (sandbox)' : fmtCredits(p.cost)}</span>
      {p.trees > 0 && <span className="small muted">incl. clearing {p.trees} tree{p.trees > 1 ? 's' : ''}</span>}
      {p.leveled > 0 && <span className="small muted">incl. levelling {p.leveled} tile{p.leveled > 1 ? 's' : ''} of terrain</span>}
      <DrillYield game={game} />
      {!p.ok && p.reason && <span className="small reason">{p.reason}</span>}
      {p.warn && <span className="small warnline">⚠ {p.warn}</span>}
    </div>
  );
}

/** What a drill ghost would mine: resources under the footprint, total units, rate. */
function DrillYield({ game }: { game: Game }) {
  if (game.tool.type !== 'build' || !game.hover || (game.placement?.count ?? 1) > 1) return null;
  const def = BUILDING[game.tool.kind];
  if (!def.drill) return null;
  const w = game.world, T = w.terrain;
  const [ox, oy] = game.originFor(def.id, game.hover.x, game.hover.y, game.rot);
  const fw = game.rot & 1 ? def.h : def.w, fh = game.rot & 1 ? def.w : def.h;
  const found = new Map<string, { tiles: number; units: number }>();
  for (let y = oy; y < oy + fh; y++)
    for (let x = ox; x < ox + fw; x++) {
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      const r = RESOURCE_BY_INDEX[T.resource[i]];
      if (!r?.item || T.amount[i] <= 0) continue;
      const f = found.get(r.name) ?? { tiles: 0, units: 0 };
      f.tiles++;
      f.units += T.amount[i];
      found.set(r.name, f);
    }
  if (!found.size) return <span className="small reason">No ore under the drill</span>;
  const rate = (60 / def.drill.miningTime) * w.bonus('miningSpeed');
  return (
    <>
      {[...found].map(([name, f]) => (
        <span key={name} className="small">
          {name}: {f.tiles} tile{f.tiles > 1 ? 's' : ''} · {fmtNum(f.units)} units
        </span>
      ))}
      <span className="small muted">{fmtNum(rate)}/min{found.size > 1 ? ' · mixed output, items alternate' : ''}</span>
    </>
  );
}

/** Terrain inspection for the hovered tile. */
export function TileInfo({ game }: { game: Game }) {
  const h = game.hover;
  if (!h) return null;
  const w = game.world;
  const i = w.idx(h.x, h.y);
  const t = w.terrain;
  if (!w.explored[i])
    return (
      <div className="tileinfo panel">
        <b>Unsurveyed</b>
        <span className="muted small">Build nearby to survey this area.</span>
      </div>
    );
  const r = t.resource[i] ? RESOURCE_BY_INDEX[t.resource[i]] : undefined;
  const lvl = t.height[i];
  const e = w.entityAt(h.x, h.y);
  return (
    <div className="tileinfo panel">
      <b>
        {GROUND_NAMES[t.ground[i]]} <span className="muted mono small">({h.x}, {h.y})</span>
      </b>
      <span className="small muted">
        {lvl === H_WATER ? 'Water — unbuildable' : lvl === H_MOUNTAIN ? 'Mountain — unbuildable' : `Elevation ${lvl}`}
        {t.tree[i] ? ' · Forest (cleared on build)' : ''}
      </span>
      {r && t.amount[i] > 0 && (
        <span className="small">
          <i className="swatch" style={{ background: r.color2 }} /> {r.name}: <b className="mono">{fmtNum(t.amount[i])}</b>
          {!r.item && <span className="muted"> · needs a pumpjack (future era)</span>}
        </span>
      )}
      {e ? <span className="small accent">{BUILDING[w.tf.get(e)!.kind].name}</span> : null}
    </div>
  );
}

export function PerfOverlay({ game }: { game: Game }) {
  const r = game.renderer;
  const w = game.world;
  return (
    <div className="perf mono">
      <div>FPS {r.fps.toFixed(0)} · frame {r.frameMs.toFixed(2)} ms</div>
      <div>
        sim tick {game.sim.tickMs.toFixed(3)} ms · {game.sim.ticksLastFrame} ticks/frame{game.sim.lagging ? ' · LAGGING' : ''}
      </div>
      <div>
        entities {w.tf.size} · belts {w.belts.size} · items on belts {r.renderedItems} drawn
      </div>
      <div>
        chunks visible {r.visibleChunks} / built {r.terrain.built} · particles {r.particles.count}
      </div>
      <div>zoom {r.camera.zoom.toFixed(2)} · atlas pages {r.atlas.pageCount}</div>
    </div>
  );
}
