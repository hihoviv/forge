import { DX, DY, opposite, type Dir, type Entity } from '../../core/types';
import { BELT_SPACING, DT } from '../constants';
import { entersStart, pushToTile } from '../transfer';
import type { World } from '../world';

/** Recompute curve shapes and the downstream-first processing order. */
export function rebuildBeltTopology(w: World): void {
  const preds = new Map<Entity, Entity[]>();
  const next = new Map<Entity, Entity>();
  for (const [e, b] of w.belts.entries()) {
    const t = w.tf.get(e)!;
    const D = b.dir;
    const behind = w.belts.get(w.entityAt(t.x - DX[D], t.y - DY[D]));
    const straightFeed = behind !== undefined && behind.dir === D;
    let sideFeeds = 0;
    let sideDir: Dir = D;
    for (const f of [((D + 1) & 3) as Dir, ((D + 3) & 3) as Dir]) {
      const sb = w.belts.get(w.entityAt(t.x - DX[f], t.y - DY[f]));
      if (sb && sb.dir === f) {
        sideFeeds++;
        sideDir = f;
      }
    }
    b.shape = !straightFeed && sideFeeds === 1 ? (sideDir === ((D + 1) & 3) ? 'left' : 'right') : 'straight';
    const ne = w.entityAt(t.x + DX[D], t.y + DY[D]);
    const nb = w.belts.get(ne);
    if (nb && nb.dir !== opposite(D)) {
      next.set(e, ne);
      let p = preds.get(ne);
      if (!p) preds.set(ne, (p = []));
      p.push(e);
    }
  }
  const order: Entity[] = [];
  const seen = new Set<Entity>();
  const visitFrom = (start: Entity) => {
    const q = [start];
    seen.add(start);
    for (let i = 0; i < q.length; i++) {
      order.push(q[i]);
      for (const p of preds.get(q[i]) ?? []) if (!seen.has(p)) { seen.add(p); q.push(p); }
    }
  };
  for (const e of w.belts.keys()) if (!next.has(e)) visitFrom(e);
  // remaining belts form loops: start anywhere on the loop
  for (const e of w.belts.keys()) if (!seen.has(e)) visitFrom(e);
  w.beltOrder = order;
  w.topologyDirty = false;
}

export function beltSystem(w: World): void {
  if (w.topologyDirty) rebuildBeltTopology(w);
  for (const e of w.beltOrder) {
    const b = w.belts.get(e)!;
    const n = b.items.length;
    if (n === 0) continue;
    const v = b.speed * DT;
    const pos = b.pos;
    let prev: number;
    let start: number;
    const t = w.tf.get(e)!;
    // the next belt (if we feed its start) was already advanced this tick: keep spacing across the seam
    const nb = w.belts.get(w.entityAt(t.x + DX[b.dir], t.y + DY[b.dir]));
    const seam = nb !== undefined && entersStart(nb, b.dir);
    const frontLimit = seam && nb!.pos.length ? 1 + nb!.pos[nb!.pos.length - 1] - BELT_SPACING : Infinity;
    const p0 = Math.min(pos[0] + v, frontLimit);
    if (p0 >= 1 && pushToTile(w, b.items[0], t.x, t.y, b.dir, p0 - 1, false)) {
      b.items.shift();
      pos.shift();
      b.movedAcc++;
      prev = seam ? 1 + nb!.pos[nb!.pos.length - 1] : 1 + BELT_SPACING;
      start = 0;
    } else {
      const np = Math.min(p0, 1);
      if (np > pos[0]) pos[0] = np;
      if (p0 >= 1 || frontLimit <= pos[0] + 1e-9) b.blockedAcc++;
      prev = pos[0];
      start = 1;
    }
    for (let i = start; i < pos.length; i++) {
      const np = Math.min(pos[i] + v, prev - BELT_SPACING);
      if (np > pos[i]) pos[i] = np;
      prev = pos[i];
    }
  }
}

/** Once per second: publish throughput counters used by overlays and the inspector. */
export function beltSecond(w: World): void {
  for (const b of w.belts.values()) {
    b.moved = b.movedAcc;
    b.blocked = b.blockedAcc;
    b.movedAcc = 0;
    b.blockedAcc = 0;
  }
}
