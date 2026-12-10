import { useMemo, useState } from 'react';
import type { Game } from '../../game/game';
import { BUILDING } from '../../data/buildings';
import { ITEM, ITEMS, itemName } from '../../data/items';
import { RECIPE } from '../../data/recipes';
import { makePlan, planEconomics, recipesMaking } from '../../sim/planner';
import { itemIconUrl } from '../icons';
import { fmtCredits, fmtNum } from '../format';

const craftable = ITEMS.filter((i) => !i.fluid && i.price > 0);

/** Production planner: machines, raw materials, fuel and power for a target output rate. */
export function Planner({ game }: { game: Game }) {
  const w = game.world;
  const [item, setItem] = useState(() => (recipesMaking(w, 'circuit').some((r) => w.isRecipeUnlocked(r.id)) ? 'circuit' : 'iron_plate'));
  const [rate, setRate] = useState(30);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const plan = useMemo(() => makePlan(w, item, rate, choice), [w, item, rate, choice, w.research.done.size]);
  const eco = planEconomics(w, plan, item, rate);
  return (
    <div className="pad planner">
      <div className="row gap">
        <select className="input" value={item} onChange={(e) => setItem(e.target.value)}>
          {craftable.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        <input className="input mono rate" type="number" min={1} max={10000} value={rate} onChange={(e) => setRate(Math.max(0, Math.min(10000, Number(e.target.value) || 0)))} />
        <span className="muted small">per minute</span>
      </div>
      {plan.steps.length === 0 && <div className="muted small">{itemName(item)} is mined, not crafted: about {fmtNum(plan.drills[item] ?? 0)} drills.</div>}
      {plan.steps.length > 0 && (
        <table className="tbl">
          <thead>
            <tr>
              <th>Step</th>
              <th>Machine</th>
              <th className="num">Count</th>
              <th className="num">/min</th>
            </tr>
          </thead>
          <tbody>
            {plan.steps.map((s) => {
              const opts = recipesMaking(w, s.item);
              const locked = !w.isRecipeUnlocked(s.recipe);
              return (
                <tr key={s.item + s.recipe} className={locked ? 'locked' : ''}>
                  <td>
                    <img className="ico16" src={itemIconUrl(s.item)} alt="" /> {itemName(s.item)}
                    {opts.length > 1 && (
                      <select className="input tiny" value={s.recipe} onChange={(e) => setChoice({ ...choice, [s.item]: e.target.value })} title="Choose the recipe for this step">
                        {opts.map((o) => (
                          <option key={o.id} value={o.id}>
                            {RECIPE[o.id].name}
                            {w.isRecipeUnlocked(o.id) ? '' : ' (locked)'}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td>{BUILDING[s.machine].name}</td>
                  <td className="num mono" title={`${s.machines.toFixed(2)} at full speed`}>
                    {Math.ceil(s.machines - 1e-9)}
                    <span className="muted small"> ({fmtNum(s.machines)})</span>
                  </td>
                  <td className="num mono">{fmtNum(s.rate)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="label">Raw materials</div>
      <div className="planner-raw">
        {Object.entries(plan.raw).map(([it, r]) => (
          <span key={it} className="chip">
            <img className="ico16" src={itemIconUrl(it)} alt="" /> {ITEM[it].name} <b className="mono">{fmtNum(r)}/min</b>
            {plan.drills[it] !== undefined && <span className="muted"> · {plural(Math.ceil(plan.drills[it] - 1e-9), 'drill')}</span>}
            {ITEM[it].fluid && <span className="muted"> · pumped</span>}
          </span>
        ))}
      </div>
      <div className="kv">
        <span>Coal burned by furnaces &amp; presses</span>
        <span className="mono">
          {plan.fuel > 0 ? `${fmtNum(plan.fuel)}/min · ${plural(Math.ceil(plan.fuel / plan.drillRate - 1e-9), 'more coal drill')}` : 'none'}
        </span>
        <span>Electricity at full load</span>
        <span className="mono">
          {plan.powerKW > 0 ? `${fmtNum(plan.powerKW)} kW · ${plural(Math.ceil(plan.generators - 1e-9), 'Coal Generator')}` : 'none'}
        </span>
      </div>
      {plan.steps.length > 0 && (
        <div className="kv">
          <span>Build cost (machines, drills, generators)</span>
          <span className="mono">{fmtCredits(eco.buildCost)}</span>
          <span>Profit from selling it</span>
          <span className="mono" title={`${fmtCredits(eco.revenue)}/min sales − ${fmtCredits(eco.upkeep)}/min running costs`}>
            {fmtCredits(eco.revenue - eco.upkeep)}/min
          </span>
          <span>Pays for itself in</span>
          <span className={'mono ' + (isFinite(eco.payback) ? 'pos' : 'neg')}>{isFinite(eco.payback) ? `${fmtNum(eco.payback)} min` : 'never at current prices'}</span>
        </div>
      )}
      <div className="muted small">Counts assume machines run flat out with current research bonuses. Prices are today's market prices; belts, arms and poles are not included. Locked recipes are shown dimmed.</div>
    </div>
  );
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
