import { ITEM, itemName } from '../../data/items';
import type { Stats } from '../../sim/stats';
import { fmtNum } from '../format';

const SPECIAL: Record<string, { name: string; color: string }> = {
  '@mine': { name: 'Mines', color: '#8a7a66' },
  '@market': { name: 'Market', color: '#46d17d' },
  '@contracts': { name: 'Contracts', color: '#2ec4b6' },
  '@fuel': { name: 'Machine fuel', color: '#e5484d' },
  '@power': { name: 'Power plants', color: '#f2c14e' },
  '@research': { name: 'Research', color: '#b48cff' },
  '@project': { name: 'Observatory', color: '#ffd27a' },
  '@other': { name: 'Other', color: '#6b7280' },
};

const nodeName = (id: string) => SPECIAL[id]?.name ?? itemName(id);
/** item colours, lifted so near-black items (coal) stay visible on the dark panel */
const nodeColor = (id: string) => {
  const c = SPECIAL[id]?.color ?? ITEM[id]?.color ?? '#999999';
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return c;
  const n = parseInt(m[1], 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum < 110) {
    const k = (110 - lum) / (255 - lum);
    r += (255 - r) * k;
    g += (255 - g) * k;
    b += (255 - b) * k;
  }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
};

interface Node {
  id: string;
  depth: number;
  in: number;
  out: number;
  value: number;
  x: number;
  y: number;
  h: number;
}

/**
 * Sankey diagram of the factory's material flow over the last minute: mines → ores → intermediate
 * products → sinks (market, contracts, fuel, research). Every band is a measured flow edge from the
 * simulation (Stats.flow), in units per minute.
 */
export function FlowChart({ stats, width = 820, height = 400 }: { stats: Stats; width?: number; height?: number }) {
  const edges = stats.flowRates().filter((e) => e.perMin >= 0.05);
  if (!edges.length) return <div className="muted small pad">No material has moved in the last minute yet — the flow chart fills in as your factory runs.</div>;

  const nodes = new Map<string, Node>();
  const node = (id: string) => {
    let n = nodes.get(id);
    if (!n) nodes.set(id, (n = { id, depth: 0, in: 0, out: 0, value: 0, x: 0, y: 0, h: 0 }));
    return n;
  };
  for (const e of edges) {
    node(e.from).out += e.perMin;
    node(e.to).in += e.perMin;
  }
  // longest-path depth from the sources (bounded so a recipe loop cannot spin forever)
  for (let pass = 0; pass < nodes.size; pass++) {
    let changed = false;
    for (const e of edges) {
      const a = node(e.from), b = node(e.to);
      if (b.depth < a.depth + 1 && a.depth + 1 < 12) {
        b.depth = a.depth + 1;
        changed = true;
      }
    }
    if (!changed) break;
  }
  // sinks line up in the last column
  let maxDepth = 0;
  for (const n of nodes.values()) if (!n.id.startsWith('@')) maxDepth = Math.max(maxDepth, n.depth);
  for (const n of nodes.values()) {
    if (n.id.startsWith('@') && n.id !== '@mine') n.depth = maxDepth + 1;
    n.value = Math.max(n.in, n.out);
  }
  const cols: Node[][] = [];
  for (const n of nodes.values()) (cols[n.depth] ??= []).push(n);
  const colsList = cols.filter(Boolean);
  const pad = { l: 8, r: 8, t: 10, b: 10 };
  const nodeW = 12, gap = 14;
  const labelRoom = 130;
  const colX = (i: number) => pad.l + (i * (width - pad.l - pad.r - nodeW - labelRoom)) / Math.max(1, colsList.length - 1);
  let scale = Infinity;
  for (const c of colsList) {
    const total = c.reduce((a, n) => a + n.value, 0);
    scale = Math.min(scale, (height - pad.t - pad.b - gap * (c.length - 1)) / total);
  }
  colsList.forEach((c, i) => {
    c.sort((a, b) => b.value - a.value);
    let y = pad.t;
    for (const n of c) {
      n.x = colX(i);
      n.h = Math.max(2, n.value * scale);
      n.y = y;
      y += n.h + gap;
    }
  });
  // band offsets: stack outgoing bands by target position and incoming bands by source position
  const outOff = new Map<string, number>(), inOff = new Map<string, number>();
  const sorted = [...edges].sort((a, b) => node(a.to).y - node(b.to).y || node(a.from).y - node(b.from).y);
  const bands = sorted.map((e) => {
    const a = node(e.from), b = node(e.to);
    const w = e.perMin * scale;
    const y0 = a.y + (outOff.get(a.id) ?? 0);
    outOff.set(a.id, (outOff.get(a.id) ?? 0) + w);
    return { e, a, b, w, y0 };
  });
  for (const band of [...bands].sort((p, q) => p.a.y - q.a.y)) {
    (band as typeof band & { y1: number }).y1 = band.b.y + (inOff.get(band.b.id) ?? 0);
    inOff.set(band.b.id, (inOff.get(band.b.id) ?? 0) + band.w);
  }

  return (
    <svg className="flowchart" viewBox={`0 0 ${width} ${height}`} width={width} style={{ maxWidth: '100%', height: 'auto' }} role="img" aria-label="Material flow over the last minute">
      {bands.map(({ e, a, b, w, y0, ...rest }) => {
        const y1 = (rest as { y1: number }).y1;
        const x0 = a.x + nodeW, x1 = b.x;
        const mx = (x0 + x1) / 2;
        const d = `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1} L${x1},${y1 + w} C${mx},${y1 + w} ${mx},${y0 + w} ${x0},${y0 + w} Z`;
        return (
          <path key={e.from + '>' + e.to} d={d} fill={nodeColor(e.from === '@mine' ? e.to : e.from)} opacity={0.38}>
            <title>{`${nodeName(e.from)} → ${nodeName(e.to)}: ${fmtNum(e.perMin)}/min`}</title>
          </path>
        );
      })}
      {[...nodes.values()].map((n) => (
        <g key={n.id}>
          <rect x={n.x} y={n.y} width={nodeW} height={n.h} rx={2} fill={nodeColor(n.id)}>
            <title>{`${nodeName(n.id)}: ${fmtNum(n.in)}/min in · ${fmtNum(n.out)}/min out`}</title>
          </rect>
          <text x={n.x + nodeW + 4} y={n.y + n.h / 2} dominantBaseline="middle" className="flow-label">
            {nodeName(n.id)} <tspan className="flow-rate">{fmtNum(n.value)}/m</tspan>
          </text>
        </g>
      ))}
    </svg>
  );
}
