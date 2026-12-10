import { Rng } from '../../core/rng';
import { RESOURCES } from '../../data/resources';
import type { AtlasBuilder } from '../atlas';
import { HALF_H, HALF_W, LEVEL_PX } from '../iso';
import { shade } from './color';
import { IsoPainter } from './painter';

export const GROUND_COLORS = ['#5f7f48', '#8a9657', '#8b7a5c', '#cbb683', '#74726e', '#2f6f8f', '#dfe6ea'];
export const TILE_VARIANTS = 4;
export const WATER_FRAMES = 8;
const TW = HALF_W * 2, TH = HALF_H * 2;

function diamond(ctx: CanvasRenderingContext2D, grow = 0.7): void {
  ctx.beginPath();
  ctx.moveTo(0, -grow);
  ctx.lineTo(HALF_W + grow * 2, HALF_H);
  ctx.lineTo(0, TH + grow);
  ctx.lineTo(-HALF_W - grow * 2, HALF_H);
  ctx.closePath();
}

/** random point inside the tile diamond */
function inDiamond(r: Rng): [number, number] {
  const a = r.next(), b = r.next();
  return [(a - b) * HALF_W, (a + b) * HALF_H];
}

function paintGround(ctx: CanvasRenderingContext2D, g: number, variant: number): void {
  const base = GROUND_COLORS[g];
  const r = new Rng(g * 97 + variant * 13 + 5);
  diamond(ctx);
  const grad = ctx.createLinearGradient(0, 0, 0, TH);
  grad.addColorStop(0, shade(base, 1.04));
  grad.addColorStop(1, shade(base, 0.94));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.save();
  diamond(ctx, 0);
  ctx.clip();
  // large soft patches
  for (let i = 0; i < 3; i++) {
    const [x, y] = inDiamond(r);
    const rg = ctx.createRadialGradient(x, y, 0, x, y, 14 + r.next() * 10);
    rg.addColorStop(0, shade(base, r.next() < 0.5 ? 0.9 : 1.08, 0.5));
    rg.addColorStop(1, shade(base, 1, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(-HALF_W, 0, TW, TH);
  }
  const specks = g === 4 ? 26 : g === 3 ? 30 : 40;
  for (let i = 0; i < specks; i++) {
    const [x, y] = inDiamond(r);
    const f = r.next();
    if (g === 0 || g === 1) {
      // grass tufts
      ctx.strokeStyle = shade(base, f < 0.5 ? 0.75 : 1.25, 0.7);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(x - 1, y);
      ctx.lineTo(x - 0.3, y - 2);
      ctx.moveTo(x + 1, y);
      ctx.lineTo(x + 0.4, y - 2.2);
      ctx.stroke();
    } else if (g === 4 || g === 6) {
      ctx.fillStyle = shade(base, f < 0.5 ? 0.7 : 1.3, 0.8);
      ctx.fillRect(x, y, 1.6 + f * 1.4, 0.9 + f);
    } else {
      ctx.fillStyle = shade(base, f < 0.5 ? 0.82 : 1.15, 0.7);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  if (g === 3) {
    // dune ripples
    ctx.strokeStyle = shade(base, 0.86, 0.5);
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 4; i++) {
      const y = 6 + i * 6 + r.next() * 2;
      ctx.beginPath();
      ctx.moveTo(-20, y);
      ctx.quadraticCurveTo(0, y - 3, 20, y);
      ctx.stroke();
    }
  }
  ctx.restore();
  // faint grid edge for readability
  ctx.beginPath();
  ctx.moveTo(-HALF_W, HALF_H);
  ctx.lineTo(0, 0);
  ctx.lineTo(HALF_W, HALF_H);
  ctx.strokeStyle = 'rgba(0,0,0,0.07)';
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

function paintWater(ctx: CanvasRenderingContext2D, frame: number, shallow: boolean): void {
  diamond(ctx);
  const g = ctx.createLinearGradient(-HALF_W, 0, HALF_W, TH);
  if (shallow) {
    g.addColorStop(0, '#3f8ea6');
    g.addColorStop(1, '#2d7591');
  } else {
    g.addColorStop(0, '#24607e');
    g.addColorStop(1, '#1b4c66');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  diamond(ctx, 0);
  ctx.clip();
  const ph = (frame / WATER_FRAMES) * Math.PI * 2;
  ctx.lineWidth = 0.9;
  for (let k = 0; k < 4; k++) {
    const y = 4 + k * 7.5;
    const a = 0.12 + 0.1 * Math.sin(ph + k * 1.7);
    ctx.strokeStyle = `rgba(200,235,255,${a.toFixed(3)})`;
    ctx.beginPath();
    for (let x = -HALF_W; x <= HALF_W; x += 4) {
      const yy = y + Math.sin(x / 7 + ph + k) * 1.3;
      if (x === -HALF_W) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // sparkles
  const r = new Rng(frame * 31 + (shallow ? 7 : 0));
  for (let i = 0; i < 3; i++) {
    const [x, y] = inDiamond(r);
    ctx.fillStyle = `rgba(255,255,255,${(0.25 + r.next() * 0.35).toFixed(2)})`;
    ctx.fillRect(x, y, 2, 0.8);
  }
  ctx.restore();
}

const CLIFF_MATS: Record<string, [string, string]> = {
  earth: ['#6b5641', '#4c3d2e'],
  rock: ['#6a6762', '#4b4945'],
  sand: ['#b89f6b', '#957f52'],
  snow: ['#a9b4ba', '#7f8b92'],
};

function paintCliff(ctx: CanvasRenderingContext2D, side: 'L' | 'R', mat: string, depth: number, deep = false): void {
  const [a, b] = CLIFF_MATS[mat];
  const pts: [number, number][] = side === 'R' ? [[HALF_W, HALF_H], [0, TH], [0, TH + depth], [HALF_W, HALF_H + depth]] : [[-HALF_W, HALF_H], [0, TH], [0, TH + depth], [-HALF_W, HALF_H + depth]];
  ctx.beginPath();
  ctx.moveTo(...pts[0]);
  for (const p of pts.slice(1)) ctx.lineTo(...p);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, HALF_H, 0, TH + depth);
  const f = side === 'R' ? 0.72 : 0.95;
  g.addColorStop(0, shade(a, f));
  g.addColorStop(1, shade(b, f * (deep ? 0.55 : 0.9)));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // strata
  const r = new Rng(depth * 7 + (side === 'R' ? 1 : 2) + mat.length);
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 0.6;
  for (let y = 4; y < depth + HALF_H; y += 4 + r.next() * 3) {
    ctx.beginPath();
    const s = side === 'R' ? -1 : 1;
    ctx.moveTo(0, TH + y - HALF_H);
    ctx.lineTo(s * -HALF_W, HALF_H + y - HALF_H);
    ctx.stroke();
  }
  ctx.restore();
  // lip highlight
  ctx.beginPath();
  ctx.moveTo(...pts[0]);
  ctx.lineTo(...pts[1]);
  ctx.strokeStyle = mat === 'earth' ? 'rgba(120,160,80,0.6)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function paintOre(ctx: CanvasRenderingContext2D, resIdx: number, density: number, variant: number): void {
  const res = RESOURCES.find((x) => x.index === resIdx)!;
  const r = new Rng(resIdx * 1000 + density * 10 + variant);
  ctx.save();
  diamond(ctx, -2);
  ctx.clip();
  if (res.id === 'oil') {
    const rg = ctx.createRadialGradient(0, HALF_H, 2, 0, HALF_H, 20);
    rg.addColorStop(0, 'rgba(10,8,14,0.95)');
    rg.addColorStop(0.7, 'rgba(30,22,40,0.8)');
    rg.addColorStop(1, 'rgba(30,22,40,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(0, HALF_H, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,120,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-4, HALF_H - 2, 8, 3, 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // (ground staining is applied as a sprite tint so neighbouring ore tiles blend seamlessly)
  const n = [4, 7, 11][density];
  const chunks: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = inDiamond(r);
    chunks.push([x * 0.85, y * 0.85 + 2, 1.6 + r.next() * (1.6 + density)]);
  }
  chunks.sort((a, b) => a[1] - b[1]);
  const crystal = res.id === 'quartz' || res.id === 'rare';
  for (const [x, y, s] of chunks) {
    if (crystal) {
      ctx.beginPath();
      ctx.moveTo(x, y - s * 2.4);
      ctx.lineTo(x + s * 0.8, y);
      ctx.lineTo(x - s * 0.8, y);
      ctx.closePath();
      const g = ctx.createLinearGradient(x - s, 0, x + s, 0);
      g.addColorStop(0, shade(res.color2, 1.1));
      g.addColorStop(1, shade(res.color, 0.75));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 0.5;
      ctx.stroke();
    } else {
      ctx.beginPath();
      const k = 6;
      for (let j = 0; j < k; j++) {
        const a = (j / k) * Math.PI * 2;
        const rr = s * (0.75 + 0.4 * r.next());
        const px = x + Math.cos(a) * rr * 1.3, py = y + Math.sin(a) * rr * 0.75;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(x - s, y - s, x + s, y + s);
      g.addColorStop(0, shade(res.color, 1.35));
      g.addColorStop(1, shade(res.color, 0.6));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 0.5;
      ctx.stroke();
      // mineral fleck
      ctx.fillStyle = res.color2;
      ctx.fillRect(x - 0.5, y - 0.7, 1.1, 1.1);
    }
  }
  ctx.restore();
}

function paintTree(ctx: CanvasRenderingContext2D, v: number): void {
  const P = new IsoPainter(ctx, 0, 0);
  const r = new Rng(v * 71);
  // trunk
  ctx.fillStyle = '#4a3423';
  ctx.fillRect(-1.5, -10, 3, 10);
  if (v === 1 || v === 3) {
    // conifer
    const col = v === 1 ? '#2f5b38' : '#3b6a3a';
    for (let i = 0; i < 4; i++) {
      const y = -8 - i * 9, w = 15 - i * 3;
      ctx.beginPath();
      ctx.moveTo(-w, y);
      ctx.lineTo(0, y - 16);
      ctx.lineTo(w, y);
      ctx.closePath();
      const g = ctx.createLinearGradient(-w, 0, w, 0);
      g.addColorStop(0, shade(col, 1.25));
      g.addColorStop(0.5, col);
      g.addColorStop(1, shade(col, 0.6));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,20,10,0.35)';
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
  } else {
    // broadleaf: clustered blobs
    const col = v === 2 ? '#4f7a3a' : '#6b8a3e';
    const blobs: [number, number, number][] = [];
    for (let i = 0; i < 7; i++) blobs.push([(r.next() - 0.5) * 16, -18 - r.next() * 18, 6 + r.next() * 5]);
    blobs.sort((a, b) => a[1] - b[1]);
    for (const [x, y, s] of blobs) {
      const g = ctx.createRadialGradient(x - s * 0.4, y - s * 0.5, 0, x, y, s);
      g.addColorStop(0, shade(col, 1.35));
      g.addColorStop(0.6, col);
      g.addColorStop(1, shade(col, 0.6));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void P;
}

export function registerTerrainArt(atlas: AtlasBuilder): void {
  const W = TW + 4, H = TH + 4;
  for (let g = 0; g < 7; g++) {
    if (g === 5) continue;
    for (let v = 0; v < TILE_VARIANTS; v++) atlas.add(`g_${g}_${v}`, W, H, W / 2, 2, (ctx) => paintGround(ctx, g, v));
  }
  for (let f = 0; f < WATER_FRAMES; f++) {
    atlas.add(`water_${f}`, W, H, W / 2, 2, (ctx) => paintWater(ctx, f, false));
    atlas.add(`waters_${f}`, W, H, W / 2, 2, (ctx) => paintWater(ctx, f, true));
  }
  for (const mat of Object.keys(CLIFF_MATS)) {
    for (const side of ['L', 'R'] as const) {
      atlas.add(`cliff${side}_${mat}`, W, H + LEVEL_PX, W / 2, 2, (ctx) => paintCliff(ctx, side, mat, LEVEL_PX));
    }
  }
  for (const side of ['L', 'R'] as const) atlas.add(`edge${side}`, W, H + 90, W / 2, 2, (ctx) => paintCliff(ctx, side, 'rock', 90, true));
  for (const res of RESOURCES)
    for (let d = 0; d < 3; d++) for (let v = 0; v < 3; v++) atlas.add(`ore_${res.index}_${d}_${v}`, W, H, W / 2, 2, (ctx) => paintOre(ctx, res.index, d, v));
  for (let v = 1; v <= 4; v++) atlas.add(`tree_${v}`, 40, 70, 20, 64, (ctx) => paintTree(ctx, v));
}
