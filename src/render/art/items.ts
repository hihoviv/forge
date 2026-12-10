import { Rng } from '../../core/rng';
import { ITEMS, type ItemDef } from '../../data/items';
import type { AtlasBuilder } from '../atlas';
import { shade } from './color';
import { IsoPainter } from './painter';

/**
 * Paints an item centred at (0,0) = its contact point with the surface.
 * `k` scales the drawing (1 = belt size, ~18px across).
 */
export function paintItem(ctx: CanvasRenderingContext2D, it: ItemDef, k = 1): void {
  ctx.save();
  ctx.scale(k, k);
  const P = new IsoPainter(ctx, 0, 0);
  const r = new Rng(it.id.length * 131 + it.id.charCodeAt(0));
  // contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 7.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  switch (it.shape) {
    case 'ore':
    case 'coal': {
      const chunks: [number, number, number][] = [[-2.5, -1, 3.6], [2.6, -0.5, 3.2], [0, -3.2, 3.4]];
      for (const [x, y, s] of chunks) {
        ctx.beginPath();
        for (let j = 0; j < 7; j++) {
          const a = (j / 7) * Math.PI * 2;
          const rr = s * (0.75 + 0.35 * r.next());
          const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.8;
          if (j === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        const g = ctx.createLinearGradient(x - s, y - s, x + s, y + s);
        g.addColorStop(0, shade(it.color, it.shape === 'coal' ? 1.9 : 1.4));
        g.addColorStop(1, shade(it.color, 0.6));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 0.5;
        ctx.stroke();
        ctx.fillStyle = it.color2;
        ctx.fillRect(x - 0.6, y - 0.8, 1.2, 1.2);
      }
      break;
    }
    case 'fluid': {
      // droplet
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.bezierCurveTo(4.5, -3.5, 6, -0.5, 5.5, 1.5);
      ctx.arc(0, 1.5, 5.5, 0, Math.PI);
      ctx.bezierCurveTo(-6, -0.5, -4.5, -3.5, 0, -9);
      const g = ctx.createLinearGradient(-5, -8, 5, 6);
      g.addColorStop(0, shade(it.color2, 1.05));
      g.addColorStop(1, shade(it.color, 0.8));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(-2, -1, 1.2, 2.4, 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'powder': {
      ctx.beginPath();
      ctx.ellipse(0, -1, 7, 4.2, 0, Math.PI, 0);
      ctx.quadraticCurveTo(4, -8, 0, -7.5);
      ctx.quadraticCurveTo(-4, -8, -7, -1);
      const g = ctx.createLinearGradient(-6, -7, 6, 0);
      g.addColorStop(0, shade(it.color2, 1.1));
      g.addColorStop(1, shade(it.color, 0.75));
      ctx.fillStyle = g;
      ctx.fill();
      break;
    }
    case 'ingot': {
      // trapezoidal bar
      const x = -0.2, y = -0.11, w = 0.4, d = 0.22, h = 0.13;
      P.box(x, y, 0, w, d, h, it.color, { metal: true, top: it.color2 });
      break;
    }
    case 'plate':
      P.box(-0.2, -0.2, 0, 0.4, 0.4, 0.05, it.color, { metal: true, top: it.color2, topDeco: (PP, F) => PP.line(F(0.15, 0.2), F(0.85, 0.2), 'rgba(255,255,255,0.4)', 0.6) });
      break;
    case 'brick':
      P.box(-0.17, -0.1, 0, 0.34, 0.2, 0.14, it.color, { top: it.color2 });
      break;
    case 'glass':
      ctx.globalAlpha = 0.85;
      P.box(-0.2, -0.2, 0, 0.4, 0.4, 0.04, it.color, { top: it.color2 });
      ctx.globalAlpha = 1;
      P.line(P.p(-0.1, -0.15, 0.05), P.p(0.15, 0.1, 0.05), 'rgba(255,255,255,0.9)', 0.8);
      break;
    case 'gear': {
      const teeth = 10, R1 = 0.21, R2 = 0.16;
      const pts: [number, number][] = [];
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const rr = i % 2 ? R2 : R1;
        pts.push(P.p(Math.cos(a) * rr, Math.sin(a) * rr, 0.06));
      }
      const side = pts.map(([x, y]) => [x, y + 2] as [number, number]);
      P.poly(side, shade(it.color, 0.55));
      P.poly(pts, P.grad(pts[5], pts[15], [[0, shade(it.color2, 1.1)], [1, shade(it.color, 0.8)]]), 'rgba(0,0,0,0.45)', 0.5);
      P.ellipseAt(0, 0, 0.06, 0.05, '#1c1f24');
      break;
    }
    case 'wire': {
      for (let i = 0; i < 4; i++) {
        const [x, y] = P.p(0, 0, 0.04 + i * 0.045);
        ctx.beginPath();
        ctx.ellipse(x, y, 6.5, 3.2, 0, 0, Math.PI * 2);
        ctx.strokeStyle = shade(it.color, 0.75 + i * 0.12);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      break;
    }
    case 'crystal': {
      const spikes: [number, number, number][] = [[-3, 0, 9], [2, -1, 11], [0, 1.5, 7]];
      for (const [x, y, hgt] of spikes) {
        ctx.beginPath();
        ctx.moveTo(x - 2.4, y);
        ctx.lineTo(x, y - hgt);
        ctx.lineTo(x + 2.4, y);
        ctx.closePath();
        const g = ctx.createLinearGradient(x - 2.4, 0, x + 2.4, 0);
        g.addColorStop(0, shade(it.color2, 1.2));
        g.addColorStop(1, shade(it.color, 0.7));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }
      break;
    }
    case 'circuit':
      P.box(-0.2, -0.16, 0, 0.4, 0.32, 0.04, it.color, { top: shade(it.color, 1.15) });
      for (const [a, b] of [[-0.12, 0.1], [0.0, 0.12], [0.1, -0.06]] as const) P.line(P.p(a, -0.12, 0.045), P.p(b, 0.12, 0.045), it.color2, 0.9);
      P.box(-0.06, -0.06, 0.04, 0.12, 0.12, 0.04, '#1b1d21');
      break;
    case 'motor':
      P.cyl(0, 0, 0, 0.17, 0.26, it.color, { metal: true, bands: [[0.25, it.color2], [0.5, it.color2], [0.75, it.color2]], cap: '#b9c4ce' });
      P.cyl(0, 0, 0.26, 0.04, 0.08, '#d5dce3', { metal: true });
      break;
    case 'frame':
      for (const [x, y] of [[-0.2, -0.2], [0.14, -0.2], [-0.2, 0.14], [0.14, 0.14]] as const) P.box(x, y, 0, 0.06, 0.06, 0.24, it.color, { metal: true });
      P.box(-0.2, -0.2, 0.2, 0.4, 0.4, 0.05, it.color, { metal: true, top: shade(it.color, 1.2) });
      P.box(-0.12, -0.12, 0, 0.24, 0.24, 0.08, it.color2);
      break;
    case 'panel':
      P.box(-0.22, -0.16, 0, 0.44, 0.32, 0.06, it.color, { metal: true, top: it.color2 });
      P.line(P.p(-0.15, -0.1, 0.061), P.p(0.1, 0.08, 0.061), 'rgba(255,255,255,0.8)', 0.7);
      break;
  }
  ctx.restore();
}

export function registerItemArt(atlas: AtlasBuilder): void {
  for (const it of ITEMS) atlas.add(`item_${it.id}`, 22, 20, 11, 13, (ctx) => paintItem(ctx, it, 1));
}

const iconCache = new Map<string, string>();
/** Data-URL icon for the React HUD, painted with the same code as the in-world sprite. */
export function itemIconUrl(id: string): string {
  const cached = iconCache.get(id);
  if (cached) return cached;
  const it = ITEMS.find((x) => x.id === id);
  if (!it || typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.translate(32, 42);
  paintItem(ctx, it, 2.6);
  const url = c.toDataURL();
  iconCache.set(id, url);
  return url;
}
