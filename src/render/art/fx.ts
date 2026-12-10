import { DX, DY } from '../../core/types';
import type { AtlasBuilder } from '../atlas';
import { HALF_H, HALF_W } from '../iso';
import { PAL } from './color';

export function registerFxArt(atlas: AtlasBuilder): void {
  atlas.add('glow', 128, 128, 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-64, -64, 128, 128);
  });
  atlas.add('puff', 32, 32, 16, 16, (ctx) => {
    const g = ctx.createRadialGradient(-3, -3, 0, 0, 0, 16);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
  });
  atlas.add('spark', 8, 8, 4, 4, (ctx) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 4);
    g.addColorStop(0, 'rgba(255,255,230,1)');
    g.addColorStop(0.4, 'rgba(255,200,90,0.9)');
    g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-4, -4, 8, 8);
  });
  atlas.add('fog', 112, 64, 56, 24, (ctx) => {
    const g = ctx.createRadialGradient(0, 8, 4, 0, 8, 52);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.92)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.save();
    ctx.scale(1, 0.55);
    ctx.beginPath();
    ctx.arc(0, 14, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  // flat tile diamond (tinted for previews / highlights) and outline
  const W = HALF_W * 2 + 2, H = HALF_H * 2 + 2;
  atlas.add('tile_fill', W, H, W / 2, 1, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(HALF_W, HALF_H);
    ctx.lineTo(0, HALF_H * 2);
    ctx.lineTo(-HALF_W, HALF_H);
    ctx.closePath();
    ctx.fillStyle = '#fff';
    ctx.fill();
  });
  atlas.add('tile_line', W, H, W / 2, 1, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(HALF_W - 1.5, HALF_H);
    ctx.lineTo(0, HALF_H * 2 - 1);
    ctx.lineTo(-HALF_W + 1.5, HALF_H);
    ctx.closePath();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });
  // ground arrows for port markers and belt previews
  for (let d = 0; d < 4; d++) {
    for (const [kind, color] of [['in', PAL.orange], ['out', PAL.teal], ['dir', '#ffffff']] as const) {
      atlas.add(`arrow_${kind}_${d}`, W, H, W / 2, 1, (ctx) => {
        const c = (x: number, y: number): [number, number] => [(x - y) * HALF_W, (x + y) * HALF_H];
        const fx = DX[d], fy = DY[d], px = -fy, py = fx;
        const pt = (a: number, b: number) => c(0.5 + fx * a + px * b, 0.5 + fy * a + py * b);
        ctx.beginPath();
        ctx.moveTo(...pt(0.32, 0));
        ctx.lineTo(...pt(-0.05, 0.26));
        ctx.lineTo(...pt(0.02, 0));
        ctx.lineTo(...pt(-0.05, -0.26));
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.95;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      });
    }
  }
}
