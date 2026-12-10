import { BUILDINGS } from '../../data/buildings';
import { DX, DY, type Dir } from '../../core/types';
import type { AtlasBuilder } from '../atlas';
import { HALF_H, HALF_W, Z_PX } from '../iso';
import { PAL } from './color';

export const BELT_FRAMES = 8;
/** belt rib period in tiles */
const PERIOD = 0.5;
const Z = 0.1;

type V2 = [number, number];

/** Rotate a point of the tile (0..1)² about its centre so that local +x becomes direction d. */
function rot(p: V2, d: Dir): V2 {
  const [x, y] = p;
  switch (d) {
    case 0: return [x, y];
    case 1: return [1 - y, x];
    case 2: return [1 - x, 1 - y];
    default: return [y, 1 - x];
  }
}

function scr(p: V2, z = Z): V2 {
  return [(p[0] - p[1]) * HALF_W, (p[0] + p[1]) * HALF_H - z * Z_PX];
}

/** Path of the belt centre line in the local (east-facing) frame. */
export function beltPath(shape: 'straight' | 'left' | 'right', s: number, r = 0.5): V2 {
  if (shape === 'straight') return [s, 0.5 + (r - 0.5)];
  // left: enters from north edge, corner (1,0); right: enters from south edge, corner (1,1)
  if (shape === 'left') {
    const th = Math.PI - s * (Math.PI / 2);
    return [1 + r * Math.cos(th), r * Math.sin(th)];
  }
  const th = Math.PI + s * (Math.PI / 2);
  return [1 + r * Math.cos(th), 1 + r * Math.sin(th)];
}

/** Path length in tiles of the centre line */
function pathLen(shape: string): number {
  return shape === 'straight' ? 1 : (Math.PI / 2) * 0.5;
}

function paintBelt(ctx: CanvasRenderingContext2D, shape: 'straight' | 'left' | 'right', d: Dir, frame: number, rail: string): void {
  const N = 16;
  const edge = (r: number, z: number): V2[] => {
    const out: V2[] = [];
    const n = shape === 'straight' ? 1 : N;
    for (let i = 0; i <= n; i++) out.push(scr(rot(shape === 'straight' ? [i / n, r] : beltPath(shape, i / n, shape === 'left' ? r : 1 - r), d), z));
    return out;
  };
  // in the 'right' frame the radius from corner (1,1) grows towards the outside: map lane offset r∈[0,1] (0 = left rail)
  const inner = edge(0.2, Z), outer = edge(0.8, Z);
  // under-frame shadow
  const base0 = edge(0.12, 0), base1 = edge(0.88, 0);
  ctx.beginPath();
  base0.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  [...base1].reverse().forEach((p) => ctx.lineTo(...p));
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fill();
  // belt bed
  ctx.beginPath();
  inner.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  [...outer].reverse().forEach((p) => ctx.lineTo(...p));
  ctx.closePath();
  ctx.fillStyle = '#23272d';
  ctx.fill();
  ctx.save();
  ctx.clip();
  // moving ribs (chevrons pointing in the travel direction)
  const L = pathLen(shape);
  const phase = (frame / BELT_FRAMES) * PERIOD;
  ctx.strokeStyle = 'rgba(150,160,172,0.55)';
  ctx.lineWidth = 1.1;
  for (let s = phase - PERIOD; s < L + PERIOD; s += PERIOD / 2) {
    const t = s / L;
    const mid = (k: number): V2 => {
      if (shape === 'straight') return scr(rot([s + (k === 0.5 ? 0.07 : 0), k], d));
      const rr = shape === 'left' ? k : 1 - k;
      return scr(rot(beltPath(shape, t + (k === 0.5 ? 0.09 : 0), rr), d));
    };
    const a = mid(0.22), b = mid(0.5), c = mid(0.78);
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineTo(...c);
    ctx.stroke();
  }
  ctx.restore();
  // rails
  for (const r of [0.15, 0.85]) {
    const top = edge(r, Z + 0.06);
    ctx.beginPath();
    top.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#15181c';
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.strokeStyle = rail;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    top.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] - 0.8) : ctx.moveTo(p[0], p[1] - 0.8)));
    ctx.stroke();
  }
  // tiny direction tick on the rail (orange) for readability
  const tick = shape === 'straight' ? scr(rot([0.55, 0.15], d), Z + 0.07) : scr(rot(beltPath(shape, 0.55, shape === 'left' ? 0.15 : 0.85), d), Z + 0.07);
  ctx.fillStyle = PAL.orange;
  ctx.fillRect(tick[0] - 1, tick[1] - 1, 2, 2);
  void DX;
  void DY;
}

/** Texture key for a belt of tier `kind` (belt / belt_fast / belt_express). */
export const beltTex = (kind: string, shape: string, d: number, f: number): string => `${kind}_${shape}_${d}_${f}`;

export function registerBeltArt(atlas: AtlasBuilder): void {
  const W = HALF_W * 2 + 6, H = HALF_H * 2 + 14;
  for (const def of BUILDINGS) {
    if (!def.belt) continue;
    // the standard belt keeps its classic steel rails; faster tiers are marked by rail colour
    const rail = def.id === 'belt' ? PAL.steelLight : def.belt.rail;
    for (const shape of ['straight', 'left', 'right'] as const)
      for (let d = 0; d < 4; d++)
        for (let f = 0; f < BELT_FRAMES; f++) atlas.add(beltTex(def.id, shape, d, f), W, H, W / 2, 8, (ctx) => paintBelt(ctx, shape, d as Dir, f, rail));
  }
}

/** World-space (tile-relative) position of an item at progress p on a belt. */
export function beltItemPos(shape: 'straight' | 'left' | 'right', d: Dir, p: number): V2 {
  return rot(beltPath(shape, p, 0.5), d);
}
