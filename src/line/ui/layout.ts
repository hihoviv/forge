import { maker, type Plan } from '../model/plan';

export const NODE_H = 112;
const GAP_Y = 28, PAD = 20;

export interface Placed { id: string; x: number; y: number }
export interface Edge { from: string; to: string; material: string; path: string; lx: number; ly: number; flat: boolean }

/** Columns by distance from the raw materials, sized to fit `avail` pixels when they can. Copes with loops. */
export function layout(p: Plan, avail: number): { nodes: Placed[]; edges: Edge[]; width: number; height: number; nodeW: number; gap: number } {
  const depth = new Map<string, number>();
  const walk = (id: string, seen: Set<string>): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const s = p.steps.find((x) => x.id === id)!;
    const d = Math.max(0, ...s.inputs.map((i) => { const m = maker(p, i.material); return m ? walk(m.id, seen) + 1 : 0; }));
    depth.set(id, d);
    return d;
  };
  p.steps.forEach((s) => walk(s.id, new Set()));
  const last = Math.max(0, ...depth.values());
  // pull each step next to the first step that uses it, so side branches do not drift to the far left
  for (let pass = 0; pass <= last; pass++)
    for (const s of p.steps) {
      const users = p.steps.filter((u) => u.id !== s.id && u.inputs.some((i) => i.material === s.output.material));
      if (users.length) depth.set(s.id, Math.max(depth.get(s.id)!, Math.min(...users.map((u) => depth.get(u.id)!)) - 1));
    }

  const cols: string[][] = Array.from({ length: last + 1 }, () => []);
  for (const s of p.steps) cols[depth.get(s.id)!].push(s.id);
  const n = cols.length;
  const GAP_X = Math.min(92, Math.max(56, avail / n / 4));
  const NODE_W = Math.floor(Math.min(230, Math.max(avail < 700 ? 180 : 150, (avail - 2 * PAD - (n - 1) * GAP_X) / n)));
  const rows = Math.max(1, ...cols.map((c) => c.length));
  const height = PAD * 2 + rows * NODE_H + (rows - 1) * GAP_Y;
  const pos = new Map<string, Placed>();
  cols.forEach((ids, c) => {
    const y0 = (height - ids.length * NODE_H - (ids.length - 1) * GAP_Y) / 2;
    ids.forEach((id, r) => pos.set(id, { id, x: PAD + c * (NODE_W + GAP_X), y: y0 + r * (NODE_H + GAP_Y) }));
  });

  const edges: Edge[] = [];
  for (const s of p.steps)
    for (const i of s.inputs) {
      const m = maker(p, i.material);
      if (!m || m.id === s.id) continue;
      const a = pos.get(m.id)!, b = pos.get(s.id)!;
      const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2, x2 = b.x, y2 = b.y + NODE_H / 2;
      const mid = x1 + GAP_X / 2;
      edges.push({ from: m.id, to: s.id, material: i.material, path: `M${x1} ${y1}H${mid}V${y2}H${x2 - 5}`, lx: mid, ly: y1 === y2 ? y1 - 4 : (y1 + y2) / 2, flat: y1 === y2 });
    }
  return { nodes: [...pos.values()], edges, width: PAD * 2 + n * NODE_W + (n - 1) * GAP_X, height, nodeW: NODE_W, gap: GAP_X };
}
