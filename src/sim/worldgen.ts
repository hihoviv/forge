import { Noise2D } from '../core/noise';
import { Rng, hash2 } from '../core/rng';
import { RESOURCES, RESOURCE_BY_ID, type ResourceDef } from '../data/resources';
import { G_DIRT, G_GRASS, G_MEADOW, G_ROCK, G_SAND, G_SNOW, G_WATER, H_MOUNTAIN, H_WATER } from './constants';

/** Pure, deterministic terrain description. Safe to build in a Web Worker and transfer. */
export interface TerrainData {
  size: number;
  seed: number;
  height: Uint8Array;
  ground: Uint8Array;
  /** 0 = no tree, 1..4 = tree variant */
  tree: Uint8Array;
  /** resource index (see data/resources), 0 = none */
  resource: Uint8Array;
  amount: Int32Array;
  spawnX: number;
  spawnY: number;
}

export function generateTerrain(seed: number, size = 256): TerrainData {
  const N = size * size;
  const height = new Uint8Array(N);
  const ground = new Uint8Array(N);
  const tree = new Uint8Array(N);
  const resource = new Uint8Array(N);
  const amount = new Int32Array(N);
  const elev = new Float32Array(N);
  const moist = new Float32Array(N);

  const nE = new Noise2D(seed);
  const nM = new Noise2D(seed + 101);
  const nR = new Noise2D(seed + 202);
  const nD = new Noise2D(seed + 303);
  const nRidge = new Noise2D(seed + 404);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      let e = nE.fbm(x / 84, y / 84, 5) * 0.92 + nE.fbm(x / 26 + 300, y / 26 - 70, 2) * 0.05;
      const ridge = nRidge.ridge(x / 64 + 50, y / 64 - 20, 4);
      e += Math.max(0, ridge - 0.7) * 2.2;
      elev[i] = e;
      moist[i] = nM.fbm(x / 55, y / 55, 4);
      const river = nR.ridge(x / 120, y / 120, 3);
      const riverWidth = 0.958 - 0.012 * nD.sample(x / 30, y / 30);
      const isRiver = river > riverWidth && e < 0.36;
      if (e < -0.3 || isRiver) {
        height[i] = H_WATER;
      } else if (e < -0.04) height[i] = 1;
      else if (e < 0.2) height[i] = 2;
      else if (e < 0.42) height[i] = 3;
      else height[i] = H_MOUNTAIN;
    }
  }

  // smooth land terraces: remove one-tile bumps and pits so plateaus read clearly
  for (let pass = 0; pass < 2; pass++) {
    const src = height.slice();
    for (let y = 1; y < size - 1; y++)
      for (let x = 1; x < size - 1; x++) {
        const i = y * size + x;
        const h0 = src[i];
        if (h0 < 1 || h0 > 3) continue;
        const cnt = [0, 0, 0, 0, 0];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) cnt[src[i + dy * size + dx]]++;
        if (cnt[h0] >= 3) continue;
        let best = h0;
        for (let l = 1; l <= 3; l++) if (cnt[l] > cnt[best]) best = l;
        height[i] = best;
      }
  }

  // distance-to-water (manhattan BFS, capped) for beaches
  const dist = new Uint8Array(N).fill(255);
  const queue: number[] = [];
  for (let i = 0; i < N; i++) if (height[i] === H_WATER) { dist[i] = 0; queue.push(i); }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const d = dist[i];
    if (d >= 4) continue;
    const x = i % size, y = (i / size) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, y > 0 ? i - size : -1, y < size - 1 ? i + size : -1];
    for (const j of nb) if (j >= 0 && dist[j] > d + 1) { dist[j] = d + 1; queue.push(j); }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const h = height[i];
      const m = moist[i];
      if (h === H_WATER) ground[i] = G_WATER;
      else if (h === H_MOUNTAIN) ground[i] = elev[i] > 0.75 ? G_SNOW : G_ROCK;
      else if (dist[i] <= 1 + (hash2(x, y, seed) < 0.4 ? 1 : 0) && h === 1) ground[i] = G_SAND;
      else if (m < -0.28) ground[i] = G_DIRT;
      else if (m < 0.02) ground[i] = G_MEADOW;
      else ground[i] = G_GRASS;

      if (h >= 1 && h <= 3 && ground[i] !== G_SAND) {
        const forest = nD.fbm(x / 14, y / 14, 3) + m * 0.8;
        const r = hash2(x, y, seed + 7);
        if ((forest > 0.32 && r < 0.75) || r < 0.012) tree[i] = 1 + Math.floor(hash2(x, y, seed + 9) * 4);
      }
    }
  }

  // ---- spawn: find a broad, flat, dry area near the centre
  const rng = new Rng(seed ^ 0x9e3779b9);
  let best = -Infinity, sx = size >> 1, sy = size >> 1;
  for (let cy = size / 2 - 60; cy <= size / 2 + 60; cy += 6) {
    for (let cx = size / 2 - 60; cx <= size / 2 + 60; cx += 6) {
      const ci = cy * size + cx;
      const lvl = height[ci];
      if (lvl < 1 || lvl > 3) continue;
      let score = 0;
      for (let dy = -18; dy <= 18; dy += 2)
        for (let dx = -18; dx <= 18; dx += 2) {
          if (dx * dx + dy * dy > 324) continue;
          const j = (cy + dy) * size + (cx + dx);
          if (height[j] === lvl) score += 1;
          else if (height[j] === H_WATER || height[j] === H_MOUNTAIN) score -= 1.5;
          if (tree[j]) score -= 0.35;
        }
      score -= Math.hypot(cx - size / 2, cy - size / 2) * 0.05;
      if (score > best) { best = score; sx = cx; sy = cy; }
    }
  }
  const spawnLevel = height[sy * size + sx];
  // keep the immediate spawn clearing tree-free
  for (let dy = -7; dy <= 7; dy++)
    for (let dx = -7; dx <= 7; dx++) {
      const x = sx + dx, y = sy + dy;
      if (x >= 0 && y >= 0 && x < size && y < size && dx * dx + dy * dy < 50) tree[y * size + x] = 0;
    }

  const placeDeposit = (res: ResourceDef, cx: number, cy: number, radius: number, rich: number, forceLevel: number | null) => {
    const R = Math.ceil(radius + 2);
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 1 || y < 1 || x >= size - 1 || y >= size - 1) continue;
        const i = y * size + x;
        const d = Math.hypot(dx, dy) / radius + 0.35 * nD.sample(x / 4.5 + res.index * 17, y / 4.5);
        if (d >= 1) continue;
        if (resource[i]) continue;
        if (forceLevel !== null) {
          if (height[i] === H_WATER || height[i] === H_MOUNTAIN) continue;
        } else if (height[i] === H_WATER || height[i] === H_MOUNTAIN) continue;
        resource[i] = res.index;
        amount[i] = Math.max(60, Math.round(rich * (1.05 - 0.65 * d) * (0.85 + 0.3 * hash2(x, y, seed + res.index))));
        tree[i] = 0;
        if (res.id === 'sand') ground[i] = G_SAND;
        else if (res.id !== 'oil' && ground[i] === G_GRASS && d > 0.8) ground[i] = G_MEADOW;
      }
    }
  };

  // guaranteed starter deposits around spawn
  const a0 = rng.next() * Math.PI * 2;
  const starters: [string, number, number, number][] = [
    ['iron', 0, 15, 6],
    ['coal', Math.PI * 0.5, 15, 5],
    ['copper', Math.PI, 17, 5],
    ['stone', Math.PI * 1.5, 17, 4],
    ['sand', Math.PI * 1.25, 27, 4],
  ];
  for (const [id, ang, d, r] of starters) {
    const res = RESOURCE_BY_ID[id];
    const cx = Math.round(sx + Math.cos(a0 + ang) * d);
    const cy = Math.round(sy + Math.sin(a0 + ang) * d);
    placeDeposit(res, cx, cy, r, (res.richness[0] + res.richness[1]) * 0.6, spawnLevel);
  }

  for (const res of RESOURCES) {
    let placed = 0, attempts = 0;
    while (placed < res.deposits && attempts < res.deposits * 40) {
      attempts++;
      const cx = rng.int(8, size - 9), cy = rng.int(8, size - 9);
      if (Math.hypot(cx - sx, cy - sy) < 34) continue;
      const ci = cy * size + cx;
      if (height[ci] === H_WATER || height[ci] === H_MOUNTAIN || resource[ci]) continue;
      // further from spawn → richer deposits
      const distFactor = 1 + Math.hypot(cx - sx, cy - sy) / 160;
      placeDeposit(res, cx, cy, rng.range(res.radius[0], res.radius[1]), rng.range(res.richness[0], res.richness[1]) * distFactor, null);
      placed++;
    }
  }

  return { size, seed, height, ground, tree, resource, amount, spawnX: sx, spawnY: sy };
}
