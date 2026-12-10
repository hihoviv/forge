import type { Dir } from '../core/types';
import { BUILDING } from '../data/buildings';
import { footprint } from '../sim/geometry';
import { ART, spriteBounds } from '../render/art/buildings';
import { IsoPainter, Scene } from '../render/art/painter';
import { BELT_FRAMES } from '../render/art/belts';

export { itemIconUrl } from '../render/art/items';

const cache = new Map<string, string>();

/** Thumbnail of a building painted with the in-game art code. */
export function buildingIconUrl(kind: string): string {
  const hit = cache.get(kind);
  if (hit) return hit;
  const c = document.createElement('canvas');
  const S = 112;
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const def = BUILDING[kind];
  if (def.belt) {
    // three belt tiles in a row
    ctx.translate(S / 2, S / 2 - 18);
    ctx.scale(1.15, 1.15);
    void BELT_FRAMES;
    const P = new IsoPainter(ctx, -32, 0);
    for (let i = 0; i < 3; i++) {
      P.box(i - 0.0, 0.12, 0, 1, 0.76, 0.1, '#23272d', { outline: false, bevel: false });
      P.box(i, 0.06, 0.1, 1, 0.1, 0.06, def.belt.rail, { outline: false });
      P.box(i, 0.84, 0.1, 1, 0.1, 0.06, def.belt.rail, { outline: false });
      for (let k = 0; k < 2; k++) P.line(P.p(i + 0.2 + k * 0.5, 0.2, 0.11), P.p(i + 0.3 + k * 0.5, 0.5, 0.11), 'rgba(150,160,172,0.8)', 1);
    }
    P.box(0.9, 0.3, 0.11, 0.25, 0.25, 0.2, '#b0643a');
  } else {
    const rot: Dir = 0;
    const { w, h } = footprint(def, rot);
    const art = ART[kind];
    const b = spriteBounds(w, h, art.maxZ);
    const k = Math.min((S - 6) / b.width, (S - 6) / b.height);
    ctx.translate((S - b.width * k) / 2, (S - b.height * k) / 2);
    ctx.scale(k, k);
    const scene = new Scene(def.w, def.h, rot);
    art.draw(scene);
    scene.paint(new IsoPainter(ctx, b.ax, b.ay));
  }
  const url = c.toDataURL();
  cache.set(kind, url);
  return url;
}
