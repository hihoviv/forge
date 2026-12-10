import { DX, DY, type Entity } from '../../core/types';
import { BUILDING } from '../../data/buildings';
import { DT } from '../constants';
import { acceptItem, beltInsertAt } from '../transfer';
import type { World } from '../world';

/** Items an entity can give up to a robotic arm, in priority order. */
function available(w: World, e: Entity): string[] {
  const c = w.crafters.get(e);
  if (c) return Object.keys(c.outputs).filter((k) => c.outputs[k] > 0);
  const d = w.drills.get(e);
  if (d) return d.out.length ? [d.out[0]] : [];
  const s = w.storages.get(e);
  if (s) return Object.keys(s.items).filter((k) => s.items[k] > 0);
  const b = w.belts.get(e);
  if (b) return [...new Set(b.items)];
  return [];
}

function take(w: World, e: Entity, item: string): boolean {
  const c = w.crafters.get(e);
  if (c) {
    if (!(c.outputs[item] > 0)) return false;
    c.outputs[item]--;
    if (c.outputs[item] === 0) delete c.outputs[item];
    return true;
  }
  const d = w.drills.get(e);
  if (d) {
    if (d.out[0] !== item) return false;
    d.out.shift();
    return true;
  }
  const s = w.storages.get(e);
  if (s) {
    if (!(s.items[item] > 0)) return false;
    s.items[item]--;
    if (s.items[item] === 0) delete s.items[item];
    return true;
  }
  const b = w.belts.get(e);
  if (b) {
    const i = b.items.indexOf(item);
    if (i < 0) return false;
    b.items.splice(i, 1);
    b.pos.splice(i, 1);
    return true;
  }
  return false;
}

function drop(w: World, e: Entity, item: string, simulate: boolean): boolean {
  if (!e || w.inserters.has(e)) return false;
  const b = w.belts.get(e);
  if (b) return beltInsertAt(b, item, 0.5, simulate);
  return acceptItem(w, e, item, simulate);
}

export function inserterSystem(w: World): void {
  for (const [e, ins] of w.inserters.entries()) {
    const t = w.tf.get(e)!;
    const step = DT / BUILDING[t.kind].inserter!.swingTime;
    const src = w.entityAt(t.x - DX[ins.dir], t.y - DY[ins.dir]);
    const dst = w.entityAt(t.x + DX[ins.dir], t.y + DY[ins.dir]);
    if (ins.held === null) {
      ins.state = 'to_pick';
      if (ins.arm > 0) {
        ins.arm = Math.max(0, ins.arm - step);
        ins.status = 'working';
        continue;
      }
      const cands = src ? available(w, src) : [];
      if (!cands.length) {
        ins.status = 'no_source';
        continue;
      }
      const item = cands.find((it) => drop(w, dst, it, true));
      if (!item) {
        ins.status = 'no_target';
        continue;
      }
      if (take(w, src, item)) {
        ins.held = item;
        ins.state = 'to_drop';
        ins.status = 'working';
      }
    } else {
      ins.state = 'to_drop';
      if (ins.arm < 1) {
        ins.arm = Math.min(1, ins.arm + step);
        ins.status = 'working';
        continue;
      }
      if (drop(w, dst, ins.held, false)) {
        ins.held = null;
        ins.moved++;
        ins.status = 'working';
      } else ins.status = 'no_target';
    }
  }
}
