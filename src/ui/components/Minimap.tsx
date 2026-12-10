import { BUILDING } from '../../data/buildings';
import { useEffect, useRef } from 'react';
import type { Game } from '../../game/game';
import { GROUND_COLORS } from '../../render/art/terrain';
import { hexToRgb } from '../../render/art/color';
import { RESOURCE_BY_INDEX } from '../../data/resources';
import { HALF_W } from '../../render/iso';

const S = 0.46; // minimap px per tile (diamond half-width)

/** Isometric minimap: terrain, resources, buildings, fog, viewport. Click or drag to move the camera. */
export function Minimap({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLCanvasElement | null>(null);
  const lastBase = useRef(0);
  const dragging = useRef(false);
  const w = game.world;
  const size = w.size;
  const W = Math.ceil(size * 2 * S), H = Math.ceil(size * S) + 2;

  useEffect(() => {
    const now = performance.now();
    if (!base.current || now - lastBase.current > 1500) {
      lastBase.current = now;
      const c = base.current ?? document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      const img = ctx.createImageData(size, size);
      const t = w.terrain;
      const groundRgb = GROUND_COLORS.map(hexToRgb);
      const water: [number, number, number] = [36, 92, 122];
      for (let i = 0; i < size * size; i++) {
        let rgb: [number, number, number];
        if (!w.explored[i]) {
          // unsurveyed: dim relief only (coastline and hills help navigation; ore stays hidden)
          const h = t.height[i];
          const v = 20 + h * 7;
          rgb = h === 0 ? [14, 30, 42] : [v, v + 3, v + 6];
        }
        else {
          const h = t.height[i];
          if (h === 0) rgb = water;
          else {
            const r = t.resource[i];
            const res = r && t.amount[i] > 0 ? RESOURCE_BY_INDEX[r] : undefined;
            rgb = res ? hexToRgb(res.color2) : t.tree[i] ? [52, 84, 50] : groundRgb[t.ground[i]];
            const f = 0.8 + h * 0.07;
            rgb = [rgb[0] * f, rgb[1] * f, rgb[2] * f];
          }
          const e = w.grid[i];
          if (e) {
            const k = w.tf.get(e)?.kind;
            rgb = k && BUILDING[k]?.belt ? [150, 158, 168] : k === 'terminal' ? [46, 196, 182] : [255, 138, 61];
          }
        }
        img.data[i * 4] = rgb[0];
        img.data[i * 4 + 1] = rgb[1];
        img.data[i * 4 + 2] = rgb[2];
        img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      base.current = c;
    }
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    // iso transform: (x,y) → ((x - y)·S + W/2, (x + y)·S/2)
    ctx.setTransform(S, S / 2, -S, S / 2, W / 2, 1);
    ctx.drawImage(base.current!, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // viewport
    const b = game.renderer.camera.bounds(0);
    const k = S / HALF_W;
    ctx.strokeStyle = '#ff8a3d';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x0 * k + W / 2, b.y0 * k + 1, (b.x1 - b.x0) * k, (b.y1 - b.y0) * k);
    // spawn marker
    const sx = (w.terrain.spawnX - w.terrain.spawnY) * S + W / 2, sy = (w.terrain.spawnX + w.terrain.spawnY) * (S / 2) + 1;
    ctx.fillStyle = '#fff';
    ctx.fillRect(sx - 1, sy - 1, 2, 2);
  });

  const moveTo = (ev: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const mx = ((ev.clientX - r.left) / r.width) * W, my = ((ev.clientY - r.top) / r.height) * H;
    const k = HALF_W / S;
    const cam = game.renderer.camera;
    cam.tx = (mx - W / 2) * k;
    cam.ty = (my - 1) * k;
  };

  return (
    <div className="minimap panel">
      <canvas
        ref={ref}
        width={W}
        height={H}
        onPointerDown={(e) => {
          dragging.current = true;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          moveTo(e);
        }}
        onPointerMove={(e) => dragging.current && moveTo(e)}
        onPointerUp={() => (dragging.current = false)}
      />
      <div className="minimap-foot">
        <span className="muted small">Survey: {Math.round((w.explored.reduce((a, b) => a + b, 0) / (size * size)) * 100)}%</span>
        <button className="link small" onClick={() => game.focusTile(w.terrain.spawnX, w.terrain.spawnY)} title="Home">⌂ HQ</button>
      </div>
    </div>
  );
}
