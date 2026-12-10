import { Container, Sprite } from 'pixi.js';
import { hash2 } from '../core/rng';
import { CHUNK, G_DIRT, G_GRASS, G_MEADOW, G_ROCK, G_SAND, G_SNOW, H_WATER } from '../sim/constants';
import type { World } from '../sim/world';
import type { AtlasBuilder } from './atlas';
import { RESOURCE_BY_INDEX } from '../data/resources';
import { hexNum } from './art/color';
import { TILE_VARIANTS, WATER_FRAMES } from './art/terrain';
import { elev, isoX, isoY, LEVEL_PX } from './iso';

const LEVEL_TINT = [0xd8dde4, 0xe9ebe6, 0xf6f6f2, 0xffffff, 0xf0f0f0];
const CLIFF_MAT: Record<number, string> = { [G_GRASS]: 'earth', [G_MEADOW]: 'earth', [G_DIRT]: 'earth', [G_SAND]: 'sand', [G_ROCK]: 'rock', [G_SNOW]: 'snow' };

/** multiply-blend the level tint towards the ore colour, stronger for richer tiles */
function stainTint(base: number, ore: number, amount: number): number {
  const k = Math.min(0.55, 0.25 + amount / 4000);
  const ch = (n: number, sh: number) => (n >> sh) & 255;
  const mixc = (sh: number) => {
    const b = ch(base, sh), o = Math.min(255, ch(ore, sh) * 1.6 + 40);
    return Math.round(b * (1 - k) + ((b * o) / 255) * k);
  };
  return (mixc(16) << 16) | (mixc(8) << 8) | mixc(0);
}

interface Chunk {
  cx: number;
  cy: number;
  ground: Container | null;
  fog: Container | null;
  water: { s: Sprite; phase: number; shallow: boolean }[];
  trees: Map<number, Sprite>;
  visible: boolean;
  lastSeen: number;
  groundDirty: boolean;
  fogDirty: boolean;
  bounds: [number, number, number, number];
}

/**
 * Chunked terrain. Each 16×16 chunk owns sprites for ground, cliffs, ore, water, fog and trees.
 * Chunks are built lazily when first seen and evicted when long off-screen (bounded memory).
 */
export class TerrainLayer {
  readonly n: number;
  private chunks: Chunk[] = [];
  visibleList: Chunk[] = [];
  private frame = 0;
  private builtCount = 0;
  readonly maxBuilt = 110;

  constructor(
    private world: World,
    private atlas: AtlasBuilder,
    private groundLayer: Container,
    private objectLayer: Container,
    private fogLayer: Container,
  ) {
    this.n = Math.ceil(world.size / CHUNK);
    for (let cy = 0; cy < this.n; cy++)
      for (let cx = 0; cx < this.n; cx++) {
        const x0 = cx * CHUNK, y0 = cy * CHUNK, x1 = x0 + CHUNK, y1 = y0 + CHUNK;
        this.chunks.push({
          cx,
          cy,
          ground: null,
          fog: null,
          water: [],
          trees: new Map(),
          visible: false,
          lastSeen: 0,
          groundDirty: true,
          fogDirty: true,
          bounds: [isoX(x0, y1) - 40, isoY(x0, y0) - elev(4) - 80, isoX(x1, y0) + 40, isoY(x1, y1) + 110],
        });
      }
  }

  chunkAtTile(x: number, y: number): Chunk | undefined {
    return this.chunks[Math.floor(y / CHUNK) * this.n + Math.floor(x / CHUNK)];
  }
  isTileVisible(x: number, y: number): boolean {
    return this.chunkAtTile(x, y)?.visible ?? false;
  }
  get built(): number {
    return this.builtCount;
  }

  markGround(x: number, y: number): void {
    const c = this.chunkAtTile(x, y);
    if (c) c.groundDirty = true;
  }
  markGroundRect(x0: number, y0: number, x1: number, y1: number): void {
    for (let cy = Math.floor(Math.max(0, y0) / CHUNK); cy <= Math.floor(y1 / CHUNK); cy++)
      for (let cx = Math.floor(Math.max(0, x0) / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++) {
        const c = this.chunks[cy * this.n + cx];
        if (c) {
          c.groundDirty = true;
          c.fogDirty = true;
          // trees sit at terrain height: rebuild them too
          for (const s of c.trees.values()) s.destroy();
          c.trees.clear();
        }
      }
  }
  markFogRect(x0: number, y0: number, x1: number, y1: number): void {
    for (let cy = Math.floor(y0 / CHUNK); cy <= Math.floor(y1 / CHUNK); cy++)
      for (let cx = Math.floor(x0 / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++) {
        const c = this.chunks[cy * this.n + cx];
        if (c) c.fogDirty = true;
      }
  }
  removeTree(i: number): void {
    const x = i % this.world.size, y = Math.floor(i / this.world.size);
    const c = this.chunkAtTile(x, y);
    const s = c?.trees.get(i);
    if (s) {
      s.destroy();
      c!.trees.delete(i);
    }
  }

  private sprite(name: string, x: number, y: number): Sprite {
    const s = new Sprite(this.atlas.tex(name));
    const [ax, ay] = this.atlas.anchor(name);
    s.anchor.set(ax, ay);
    s.position.set(x, y);
    return s;
  }

  private buildGround(c: Chunk): void {
    const w = this.world, t = w.terrain, size = w.size;
    c.ground?.destroy({ children: true });
    // each chunk is its own render group: adding or hiding one does not re-batch the whole terrain
    const g = new Container({ isRenderGroup: true });
    c.water = [];
    const x0 = c.cx * CHUNK, y0 = c.cy * CHUNK;
    // iterate diagonals so nearer tiles paint over farther ones
    for (let s = 0; s < CHUNK * 2 - 1; s++) {
      for (let dx = 0; dx < CHUNK; dx++) {
        const dy = s - dx;
        if (dy < 0 || dy >= CHUNK) continue;
        const x = x0 + dx, y = y0 + dy;
        if (x >= size || y >= size) continue;
        const i = y * size + x;
        const h = t.height[i];
        const sx = isoX(x, y), sy = isoY(x, y) - elev(h);
        if (h === H_WATER) {
          let shallow = false;
          for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]])
            if (w.inBounds(nx, ny) && t.height[ny * size + nx] !== H_WATER) shallow = true;
          const phase = Math.floor(hash2(x, y, 5) * WATER_FRAMES);
          const sp = this.sprite(`${shallow ? 'waters' : 'water'}_${phase}`, sx, sy);
          g.addChild(sp);
          c.water.push({ s: sp, phase, shallow });
        } else {
          const v = Math.floor(hash2(x, y, t.seed) * TILE_VARIANTS);
          const sp = this.sprite(`g_${t.ground[i]}_${v}`, sx, sy);
          const r = t.resource[i];
          sp.tint = r && t.amount[i] > 0 ? stainTint(LEVEL_TINT[h], hexNum(RESOURCE_BY_INDEX[r]!.color), t.amount[i]) : LEVEL_TINT[h];
          g.addChild(sp);
          if (r && t.amount[i] > 0) {
            const a = t.amount[i];
            const dens = a > 500 ? 2 : a > 150 ? 1 : 0;
            g.addChild(this.sprite(`ore_${r}_${dens}_${Math.floor(hash2(x, y, 77) * 3)}`, sx, sy));
          }
        }
        const mat = CLIFF_MAT[t.ground[i]] ?? 'earth';
        // east (+x) neighbour lower → right cliff face; south (+y) → left
        const hx = x + 1 < size ? t.height[i + 1] : -1;
        const hy = y + 1 < size ? t.height[i + size] : -1;
        if (hx < 0) g.addChild(this.sprite('edgeR', sx, sy));
        else for (let k = 0; k < h - hx; k++) g.addChild(this.sprite(`cliffR_${mat}`, sx, sy + k * LEVEL_PX));
        if (hy < 0) g.addChild(this.sprite('edgeL', sx, sy));
        else for (let k = 0; k < h - hy; k++) g.addChild(this.sprite(`cliffL_${mat}`, sx, sy + k * LEVEL_PX));
      }
    }
    // keep chunk containers ordered back-to-front
    g.zIndex = c.cx + c.cy;
    g.visible = c.visible;
    this.groundLayer.addChild(g);
    c.ground = g;
    c.groundDirty = false;
    // trees (in the depth-sorted object layer)
    if (!c.trees.size) {
      for (let dy = 0; dy < CHUNK; dy++)
        for (let dx = 0; dx < CHUNK; dx++) {
          const x = x0 + dx, y = y0 + dy;
          if (x >= size || y >= size) continue;
          const i = y * size + x;
          const tv = t.tree[i];
          if (!tv) continue;
          const jx = (hash2(x, y, 3) - 0.5) * 0.4, jy = (hash2(x, y, 4) - 0.5) * 0.4;
          const sp = this.sprite(`tree_${tv}`, isoX(x + 0.5 + jx, y + 0.5 + jy), isoY(x + 0.5 + jx, y + 0.5 + jy) - elev(t.height[i]));
          const sc = 0.85 + hash2(x, y, 9) * 0.35;
          sp.scale.set(sc);
          sp.zIndex = x + y + 1 + jx + jy;
          this.objectLayer.addChild(sp);
          c.trees.set(i, sp);
        }
    }
  }

  private buildFog(c: Chunk): void {
    const w = this.world, t = w.terrain, size = w.size;
    c.fog?.destroy({ children: true });
    c.fog = null;
    const f = new Container();
    const x0 = c.cx * CHUNK, y0 = c.cy * CHUNK;
    for (let dy = 0; dy < CHUNK; dy++)
      for (let dx = 0; dx < CHUNK; dx++) {
        const x = x0 + dx, y = y0 + dy;
        if (x >= size || y >= size) continue;
        const i = y * size + x;
        if (w.explored[i]) continue;
        const sp = this.sprite('fog', isoX(x + 0.5, y + 0.5), isoY(x + 0.5, y + 0.5) - elev(t.height[i]));
        sp.tint = 0x0a0d11;
        f.addChild(sp);
      }
    c.fogDirty = false;
    if (f.children.length) {
      f.visible = c.visible;
      this.fogLayer.addChild(f);
      c.fog = f;
    } else f.destroy();
  }

  private evict(c: Chunk): void {
    c.ground?.destroy({ children: true });
    c.ground = null;
    c.fog?.destroy({ children: true });
    c.fog = null;
    for (const s of c.trees.values()) s.destroy();
    c.trees.clear();
    c.water = [];
    c.groundDirty = true;
    c.fogDirty = true;
    this.builtCount--;
  }

  /** Cull/build chunks for the current view. Returns true if the visible set changed. */
  update(view: { x0: number; y0: number; x1: number; y1: number }, animTime: number): boolean {
    this.frame++;
    let changed = false;
    const vis: Chunk[] = [];
    let builds = 0;
    // build new chunks within a frame-time budget (always at least one) so panning stays smooth
    const t0 = performance.now();
    for (const c of this.chunks) {
      const [bx0, by0, bx1, by1] = c.bounds;
      const v = bx1 > view.x0 && bx0 < view.x1 && by1 > view.y0 && by0 < view.y1;
      if (v) {
        if (!c.ground && (builds === 0 || (builds < 2 && performance.now() - t0 < 4))) {
          this.buildGround(c);
          this.builtCount++;
          builds++;
          changed = true;
        } else if (c.ground && c.groundDirty) this.buildGround(c);
        if (c.fogDirty && c.ground) this.buildFog(c);
        c.lastSeen = this.frame;
        vis.push(c);
      }
      const nv = v && !!c.ground;
      if (nv !== c.visible || builds) {
        changed ||= nv !== c.visible;
        c.visible = nv;
        if (c.ground) c.ground.visible = nv;
        if (c.fog) c.fog.visible = nv;
        for (const s of c.trees.values()) s.visible = nv;
      }
    }
    if (builds) this.groundLayer.sortChildren();
    // evict least-recently-seen chunks beyond the budget
    if (this.builtCount > this.maxBuilt) {
      const cand = this.chunks.filter((c) => c.ground && !c.visible).sort((a, b) => a.lastSeen - b.lastSeen);
      for (const c of cand.slice(0, this.builtCount - this.maxBuilt)) this.evict(c);
    }
    this.visibleList = vis;
    // animate water
    const wf = Math.floor(animTime * 7);
    for (const c of vis)
      for (const wv of c.water) {
        const name = `${wv.shallow ? 'waters' : 'water'}_${(wf + wv.phase) % WATER_FRAMES}`;
        const tex = this.atlas.tex(name);
        if (wv.s.texture !== tex) wv.s.texture = tex;
      }
    return changed;
  }

}
