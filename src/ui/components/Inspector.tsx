import { Fragment } from 'react';
import type { Game } from '../../game/game';
import { BUILDING } from '../../data/buildings';
import { ITEM, ITEMS, itemName } from '../../data/items';
import { RECIPE, recipesFor } from '../../data/recipes';
import { RESOURCE_BY_INDEX } from '../../data/resources';
import { DIR_NAMES } from '../../core/types';
import { utilisation } from '../../sim/systems/machines';
import { inputCap, storageUsedSlots } from '../../sim/transfer';
import { TICK_RATE } from '../../sim/constants';
import { explain } from '../explain';
import { sensorTargets } from '../../sim/systems/sensors';
import { netFor, oilUnder } from '../../sim/systems/fluids';
import { itemIconUrl } from '../icons';
import { fmtCredits, fmtNum, fmtTime } from '../format';
import { Sparkline } from './Sparkline';
import { MegaProgress } from './MegaProgress';

function ItemSlot({ item, count, cap, dim }: { item: string; count: number; cap?: number; dim?: boolean }) {
  return (
    <div className={'slot ' + (dim ? 'dim' : '')} title={`${itemName(item)}: ${count}${cap ? ` / ${cap}` : ''}`}>
      <img src={itemIconUrl(item)} alt="" />
      <span className="cnt mono">{count}</span>
    </div>
  );
}

function NetworkSection({ w, net }: { w: Game['world']; net: number | undefined }) {
  const n = net === undefined ? undefined : w.power.networks[net];
  if (!n) {
    return (
      <div className="section">
        <div className="label">Power network</div>
        <span className="muted small">Not connected to any pole.</span>
      </div>
    );
  }
  const pct = n.capacityKW > 0 ? Math.min(100, (n.demandKW / n.capacityKW) * 100) : n.demandKW > 0 ? 100 : 0;
  return (
    <div className="section">
      <div className="label">
        Power network #{n.id + 1}
        <span className={'mono small ' + (n.satisfaction < 0.999 ? 'neg' : 'pos')}>{Math.round(n.satisfaction * 100)}% satisfied</span>
      </div>
      <div className="kv small">
        <span className="muted">Demand</span>
        <span className="mono">{fmtNum(n.demandKW)} kW</span>
        <span className="muted">Capacity</span>
        <span className="mono">{fmtNum(n.capacityKW)} kW</span>
        <span className="muted">Generators · machines · poles</span>
        <span className="mono">
          {n.generators.length} · {n.consumers.length} · {n.poles.length}
        </span>
      </div>
      <div className="bar" style={{ marginTop: '0.4rem' }} title="Load: demand / capacity">
        <div style={{ width: `${pct}%`, background: pct >= 100 ? 'var(--red)' : undefined }} />
      </div>
      <div className="label">Delivered kW · last {n.hist.length}s</div>
      <Sparkline values={n.hist.map((h) => h.delivered)} max={Math.max(1, ...n.hist.map((h) => Math.max(h.capacity, h.demand)))} height={34} color="var(--yellow)" />
    </div>
  );
}

export function Inspector({ game }: { game: Game }) {
  const w = game.world;
  const e = game.selected;
  const t = w.tf.get(e);
  if (!t) return null;
  const def = BUILDING[t.kind];
  const ex = explain(w, e);
  const c = w.crafters.get(e);
  const d = w.drills.get(e);
  const s = w.storages.get(e);
  const b = w.belts.get(e);
  const ins = w.inserters.get(e);
  const sel = w.sellers.get(e);
  const gen = w.generators.get(e);
  const sn = w.sensors.get(e);
  const fl = w.fluids.get(e);
  const isPole = w.poles.has(e);
  const electric = !!def.crafter?.electric;
  const switchable = !!(c || d || ins || gen || w.splitters.has(e));
  const recipe = c?.recipe ? RECIPE[c.recipe] : null;
  const util = c ? utilisation(c.util) : d ? utilisation(d.util) : null;
  const utilHist = c?.util.hist ?? d?.util.hist;

  return (
    <div className="inspector panel">
      <div className="panel-head">
        <div>
          <div className="title">{def.name}</div>
          <div className="muted small">
            #{e} · ({t.x}, {t.y}) · facing {DIR_NAMES[t.rot]}
          </div>
        </div>
        <button className="x" onClick={() => game.select(0)} title="Close (Esc)">✕</button>
      </div>
      {ex.label && (
        <div className={'status ' + ex.tone}>
          <span className="dot" />
          <div>
            <b>{ex.label}</b>
            {ex.detail && <p>{ex.detail}</p>}
            {def.lab && (
              <button className="btn small" onClick={() => game.togglePanel('research')}>
                ⚗ Open Research
              </button>
            )}
          </div>
        </div>
      )}

      {c && (
        <>
          <div className="section">
            <div className="label">Recipe</div>
            <select
              className="input"
              value={c.recipe ?? ''}
              onChange={(ev) => game.history.setRecipe(e, ev.target.value || null)}
            >
              <option value="">{c.auto ? 'Automatic (from input)' : '— choose —'}</option>
              {recipesFor(def.crafter!.categories).map((r) => (
                <option key={r.id} value={r.id} disabled={!w.isRecipeUnlocked(r.id)}>
                  {w.isRecipeUnlocked(r.id) ? '' : '🔒 '}
                  {r.name} · {r.inputs.map((x) => `${x.amount} ${itemName(x.item)}`).join(' + ')} → {r.outputs.map((x) => `${x.amount} ${itemName(x.item)}`).join(' + ')} ({r.time}s)
                </option>
              ))}
            </select>
            {recipe && (
              <div className="recipe-line">
                {recipe.inputs.map((x) => (
                  <span key={x.item} className="chip">
                    <img src={itemIconUrl(x.item)} alt="" />
                    {x.amount}
                  </span>
                ))}
                <span className="arrow">→</span>
                {recipe.outputs.map((x) => (
                  <span key={x.item} className="chip">
                    <img src={itemIconUrl(x.item)} alt="" />
                    {x.amount}
                  </span>
                ))}
                <span className="muted small mono">
                  {recipe.time}s · {(60 / recipe.time) * recipe.outputs[0].amount}/min
                </span>
              </div>
            )}
          </div>
          <div className="section">
            <div className="label">
              Progress <span className="mono muted">{recipe && c.working ? `${Math.round((c.progress / recipe.time) * 100)}%` : '—'}</span>
            </div>
            <div className="bar">
              <div style={{ width: `${recipe && c.working ? (c.progress / recipe.time) * 100 : 0}%` }} />
            </div>
          </div>
          <div className="section grid2">
            <div>
              <div className="label">Inputs</div>
              <div className="slots">
                {recipe?.inputs.map((x) => <ItemSlot key={x.item} item={x.item} count={c.inputs[x.item] ?? 0} cap={inputCap(x.amount)} dim={!(c.inputs[x.item] > 0)} />)}
                {!recipe && <span className="muted small">—</span>}
              </div>
            </div>
            <div>
              <div className="label">Output</div>
              <div className="slots">
                {Object.entries(c.outputs).filter(([, n]) => n > 0).map(([k, n]) => <ItemSlot key={k} item={k} count={n} cap={def.crafter!.outCap} />)}
                {!Object.values(c.outputs).some((n) => n > 0) && <span className="muted small">empty</span>}
              </div>
            </div>
          </div>
          {electric && (
            <>
              <div className="section">
                <div className="label">
                  Power <span className="muted small">{def.crafter!.powerKW} kW draw while crafting</span>
                </div>
                <div className="bar thin">
                  <div style={{ width: `${c.power * 100}%`, background: 'var(--yellow)' }} />
                </div>
                <span className="muted small mono">{c.working ? `receiving ${Math.round(c.power * 100)}% → ${fmtNum(def.crafter!.powerKW * c.power)} kW` : 'idle — not drawing power'}</span>
              </div>
              <NetworkSection w={w} net={w.power.netOf.get(e)} />
            </>
          )}
          {!electric && (<div className="section">
            <div className="label">
              Firebox <span className="muted small">{def.crafter!.powerKW} kW draw</span>
            </div>
            <div className="row">
              {c.fuelItem ? <ItemSlot item={c.fuelItem} count={c.fuelCount} cap={def.crafter!.fuelSlots} /> : <ItemSlot item="coal" count={0} cap={def.crafter!.fuelSlots} dim />}
              <div className="fuel-meta">
                <div className="bar thin heat">
                  <div style={{ width: `${Math.min(100, (c.energy / ITEM.coal.fuel!) * 100)}%` }} />
                </div>
                <span className="muted small mono">
                  {fmtTime((c.energy + (c.fuelItem ? c.fuelCount * ITEM[c.fuelItem].fuel! : 0)) / (def.crafter!.powerKW * 1000))} of burn time while working
                </span>
              </div>
            </div>
          </div>)}
        </>
      )}

      {fl && <FluidSection game={game} />}
      {def.mega && <MegaProgress game={game} />}

      {gen && (
        <>
          <div className="section">
            <div className="label">
              Output <span className="mono small">{fmtNum(gen.loadKW)} / {def.generator!.maxKW} kW</span>
            </div>
            <div className="bar">
              <div style={{ width: `${(gen.loadKW / def.generator!.maxKW) * 100}%`, background: 'var(--yellow)' }} />
            </div>
          </div>
          <div className="section">
            <div className="label">Fuel</div>
            <div className="row">
              {gen.fuelItem ? <ItemSlot item={gen.fuelItem} count={gen.fuelCount} cap={def.generator!.fuelSlots} /> : <ItemSlot item="coal" count={0} cap={def.generator!.fuelSlots} dim />}
              <div className="fuel-meta">
                <div className="bar thin heat">
                  <div style={{ width: `${Math.min(100, (gen.energy / ITEM.coal.fuel!) * 100)}%` }} />
                </div>
                <span className="muted small mono">
                  {gen.loadKW > 0
                    ? `${fmtTime((gen.energy + (gen.fuelItem ? gen.fuelCount * ITEM[gen.fuelItem].fuel! : 0)) / (gen.loadKW * 1000))} at current load`
                    : 'no load — fuel is not being burned'}
                </span>
              </div>
            </div>
            <div className="muted small" style={{ marginTop: '0.3rem' }}>
              Lifetime supply <span className="mono">{(gen.supplied / 1e6).toFixed(1)} MJ</span>
            </div>
          </div>
          <NetworkSection w={w} net={w.power.netOf.get(e)} />
        </>
      )}
      {w.splitters.has(e) && (
        <div className="section">
          <div className="label">Filter</div>
          <select
            className="input"
            value={w.splitters.get(e)!.filter ?? ''}
            onChange={(ev) => {
              w.setFilter(e, ev.target.value || null);
              game.bump();
            }}
          >
            <option value="">None — split evenly three ways</option>
            {ITEMS.map((it) => (
              <option key={it.id} value={it.id}>
                {it.name} → straight ahead
              </option>
            ))}
          </select>
        </div>
      )}
      {isPole && <NetworkSection w={w} net={w.power.netOf.get(e)} />}

      {d && (
        <div className="section">
          <DrillInfo game={game} />
        </div>
      )}

      {util !== null && (
        <div className="section">
          <div className="label">
            Utilisation (last {utilHist!.length}s) <span className="mono accent">{Math.round(util * 100)}%</span>
          </div>
          <Sparkline values={utilHist!.map((v) => v * 100)} max={100} height={34} color="var(--teal)" />
          <div className="muted small mono">{c ? `${fmtNum(c.crafted)} crafts completed` : `${fmtNum(d!.mined)} ore mined`}</div>
        </div>
      )}

      {s && (
        <div className="section">
          <div className="label">
            Contents <span className="mono muted">{storageUsedSlots(s)} / {def.storage!.slots} slots</span>
          </div>
          <div className="slots wrap">
            {Object.entries(s.items).filter(([, n]) => n > 0).map(([k, n]) => <ItemSlot key={k} item={k} count={n} />)}
            {!Object.values(s.items).some((n) => n > 0) && <span className="muted small">empty</span>}
          </div>
        </div>
      )}

      {sel && (
        <div className="section">
          <div className="label">
            Shipped <span className="mono accent">{fmtCredits(sel.revenue)}</span>
          </div>
          <table className="tbl">
            <tbody>
              {Object.entries(sel.sold)
                .sort((a, b) => b[1] * (ITEM[b[0]]?.price ?? 0) - a[1] * (ITEM[a[0]]?.price ?? 0))
                .slice(0, 8)
                .map(([k, n]) => (
                  <tr key={k}>
                    <td>
                      <img className="ico16" src={itemIconUrl(k)} alt="" /> {itemName(k)}
                    </td>
                    <td className="mono r">{fmtNum(n)}</td>
                    <td className="mono r muted">@{fmtCredits(ITEM[k].price)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!Object.keys(sel.sold).length && <div className="muted small">Nothing shipped yet. Run a belt into any side.</div>}
        </div>
      )}

      {b && (
        <div className="section">
          <div className="label">Belt</div>
          <div className="kv">
            <span>Throughput</span>
            <span className="mono">{b.moved} / 7.5 items/s</span>
            <span>On tile</span>
            <span className="mono">{b.items.length} items</span>
            <span>Shape</span>
            <span className="mono">{b.shape}</span>
          </div>
          <div className="slots">
            {b.items.map((it, i) => <ItemSlot key={i} item={it} count={1} />)}
          </div>
        </div>
      )}

      {sn && (
        <div className="section">
          <div className="label">Watch item (in the building behind)</div>
          <select
            className="input"
            value={sn.item ?? ''}
            onChange={(ev) => {
              sn.item = ev.target.value || null;
              game.bump();
            }}
          >
            <option value="">— choose an item —</option>
            {ITEMS.map((it) => (
              <option key={it.id} value={it.id}>
                {it.name}
              </option>
            ))}
          </select>
          <div className="label">Run machines in range while</div>
          <div className="row">
            <span className="mono" style={{ whiteSpace: 'nowrap' }}>{sn.item ? itemName(sn.item) : 'count'}</span>
            <select className="input" style={{ width: '3.6rem' }} value={sn.op} onChange={(ev) => { sn.op = ev.target.value as '<' | '>'; game.bump(); }}>
              <option value="<">&lt;</option>
              <option value=">">&gt;</option>
            </select>
            <input
              className="input mono"
              type="number"
              min={0}
              max={9999}
              value={sn.threshold}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                sn.threshold = Number.isFinite(v) ? Math.max(0, Math.min(9999, v)) : 0;
                game.bump();
              }}
            />
          </div>
          <div className="kv">
            <span>Reading</span>
            <span className="mono">{sn.item ? fmtNum(sn.value) : '—'}</span>
            <span>Output</span>
            <span className={sn.out ? 'pos' : 'neg'}>{sn.out ? 'RUN' : 'HOLD'}</span>
            <span>Machines in range</span>
            <span className="mono">{sensorTargets(w, e).length}</span>
          </div>
        </div>
      )}

      {ins && (
        <div className="section">
          <div className="kv">
            <span>Holding</span>
            <span>{ins.held ? itemName(ins.held) : '—'}</span>
            <span>Items moved</span>
            <span className="mono">{fmtNum(ins.moved)}</span>
            <span>Cycle</span>
            <span className="mono">{(def.inserter!.swingTime * 2).toFixed(1)} s</span>
          </div>
          <div className="label">Item filter</div>
          <select
            className="input"
            value={ins.filter ?? ''}
            onChange={(ev) => {
              ins.filter = ev.target.value || null;
              game.bump();
            }}
          >
            <option value="">Any item</option>
            {ITEMS.map((it) => (
              <option key={it.id} value={it.id}>
                Only {it.name}
              </option>
            ))}
          </select>
          <div className="label">
            Stock limit <span className="muted small">stop when the target holds this many</span>
          </div>
          <div className="row">
            <input
              className="input mono"
              type="number"
              min={1}
              max={999}
              placeholder="no limit"
              value={ins.limit ?? ''}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                ins.limit = Number.isFinite(v) && v > 0 ? Math.min(999, v) : null;
                game.bump();
              }}
            />
            {ins.limit !== null && (
              <button className="btn" onClick={() => { ins.limit = null; game.bump(); }}>
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {w.mode === 'career' && def.upkeep ? (
        <div className="muted small pad-x">
          Running cost ¢{def.upkeep}/min at full load
          {(() => {
            const u = c?.util ?? d?.util ?? gen?.util;
            return u ? ` · now ≈ ¢${(def.upkeep * utilisation(u)).toFixed(1)}/min` : '';
          })()}
        </div>
      ) : null}

      <div className="actions">
        {switchable && (
          <button
            className={'btn ' + (w.disabled.has(e) ? 'primary' : '')}
            onClick={() => { game.history.setEnabled(e, w.disabled.has(e)); game.bump(); }}
            title="Switch this machine off or on (keeps its contents)"
          >
            {w.disabled.has(e) ? '▶ Turn on' : '⏸ Turn off'}
          </button>
        )}
        <button className="btn" onClick={() => game.rotate(1)} title="Rotate (R)">⟳ Rotate</button>
        <button className="btn" onClick={() => game.focusTile(t.x + t.w / 2, t.y + t.h / 2)}>◎ Focus</button>
        <button className="btn danger" onClick={() => game.demolishSelected()} title="Demolish (Del) — refunds the build cost; contents are lost">
          ⛏ Demolish {w.mode === 'career' ? `(+${fmtCredits(def.cost)})` : ''}
        </button>
      </div>
    </div>
  );
}

function DrillInfo({ game }: { game: Game }) {
  const w = game.world;
  const e = game.selected;
  const t = w.tf.get(e)!;
  const d = w.drills.get(e)!;
  const byRes: Record<string, number> = {};
  let total = 0;
  for (let dy = 0; dy < t.h; dy++)
    for (let dx = 0; dx < t.w; dx++) {
      const i = w.idx(t.x + dx, t.y + dy);
      const r = RESOURCE_BY_INDEX[w.terrain.resource[i]];
      if (r?.item && w.terrain.amount[i] > 0) {
        byRes[r.name] = (byRes[r.name] ?? 0) + w.terrain.amount[i];
        total += w.terrain.amount[i];
      }
    }
  const rate = 1 / BUILDING.drill.drill!.miningTime;
  return (
    <>
      <div className="label">Deposit beneath</div>
      <div className="kv">
        {Object.entries(byRes).map(([k, n]) => (
          <Fragment key={k}>
            <span>{k}</span>
            <span className="mono">{fmtNum(n)}</span>
          </Fragment>
        ))}
        <span>Rate</span>
        <span className="mono">{(rate * 60).toFixed(0)} ore/min</span>
        <span>Exhausted in</span>
        <span className="mono">{fmtTime(total / rate)}</span>
        <span>Output buffer</span>
        <span className="mono">
          {d.out.length} / {BUILDING.drill.drill!.outCap}
        </span>
      </div>
      <div className="muted small">Progress {Math.round((d.progress / BUILDING.drill.drill!.miningTime) * 100)}% · {TICK_RATE} ticks/s simulation</div>
    </>
  );
}

function FluidSection({ game }: { game: Game }) {
  const w = game.world;
  const e = game.selected;
  const t = w.tf.get(e)!;
  const def = BUILDING[t.kind];
  const f = w.fluids.get(e)!;
  const net = netFor(w, e);
  if (!net) return null;
  const n = net.hist.length;
  const prod = n ? (net.hist.reduce((a, h) => a + h.prod, 0) * 60) / n : 0;
  const cons = n ? (net.hist.reduce((a, h) => a + h.cons, 0) * 60) / n : 0;
  const frac = net.cap ? net.amount / net.cap : 0;
  return (
    <div className="section">
      <div className="label">Pipe network</div>
      <div className="row between small">
        <span>{net.fluid ? itemName(net.fluid) : 'Empty'}</span>
        <span className="mono">
          {fmtNum(net.amount)} / {fmtNum(net.cap)}
        </span>
      </div>
      <div className="fluidbar">
        <div style={{ width: `${frac * 100}%`, background: net.fluid ? ITEM[net.fluid].color2 : 'transparent' }} />
      </div>
      <div className="kv">
        <span>Buildings joined</span>
        <span className="mono">{net.members.length}</span>
        <span>Inflow</span>
        <span className="mono">{fmtNum(prod)}/min</span>
        <span>Outflow</span>
        <span className="mono">{fmtNum(cons)}/min</span>
        {def.fluid?.rate !== undefined && (
          <>
            <span>Rated output</span>
            <span className="mono">{fmtNum(def.fluid.rate * 60)}/min</span>
            <span>Pumped (lifetime)</span>
            <span className="mono">{fmtNum(f.produced)}</span>
          </>
        )}
        {def.fluid?.role === 'pumpjack' && (
          <>
            <span>Oil remaining</span>
            <span className="mono">{fmtNum(oilUnder(w, t.x, t.y, t.w, t.h))}</span>
          </>
        )}
      </div>
      <div className="muted small">Pooled network: every building joined by pipe shares this tank of fluid.</div>
    </div>
  );
}
