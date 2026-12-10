import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { Floaters } from './floaters';
import { DX, DY, type Dir, type Entity } from '../core/types';
import { sensorTargets } from '../sim/systems/sensors';
import { utilisation } from '../sim/systems/machines';
import { BELT_SPACING } from '../sim/constants';
import { BUILDING, isBeltKind } from '../data/buildings';
import { footprint, portTarget, worldPorts } from '../sim/geometry';
import type { Simulation } from '../sim/simulation';
import type { World, WorldEvent } from '../sim/world';
import { AtlasBuilder } from './atlas';
import { BELT_FRAMES, beltItemPos, beltTex, registerBeltArt } from './art/belts';
import { anchorOffset, ART, registerBuildingArt } from './art/buildings';
import { poleLinked } from '../sim/systems/power';
import { registerFxArt } from './art/fx';
import { registerItemArt } from './art/items';
import { registerTerrainArt } from './art/terrain';
import { Camera } from './camera';
import { elev, isoX, isoY, screenToTile, Z_PX } from './iso';
import { Particles } from './particles';
import { TerrainLayer } from './terrainLayer';
import { BuildingView, footprintCenter, type FrameCtx } from './views';

export interface Ghost {
  kind: string;
  x: number;
  y: number;
  rot: Dir;
  ok: boolean;
}

/** What the input layer wants drawn on top of the world this frame. */
export interface PreviewSpec {
  hover: { x: number; y: number } | null;
  ghosts: Ghost[];
  demolish: Entity[];
  /** copy-tool selection rectangle */
  copy?: { x0: number; y0: number; x1: number; y1: number } | null;
  /** pulsing tutorial target */
  marker?: { x: number; y: number; w: number; h: number } | null;
  selected: Entity;
  showPorts: boolean;
}

export type OverlayMode = 'none' | 'logistics' | 'status' | 'power' | 'heat';

let sharedAtlas: AtlasBuilder | null = null;

/** Paint all procedural art once per page load (≈ a few hundred ms). */
export function buildAtlas(): AtlasBuilder {
  if (sharedAtlas) return sharedAtlas;
  const a = new AtlasBuilder(2);
  registerTerrainArt(a);
  registerBeltArt(a);
  registerItemArt(a);
  registerFxArt(a);
  registerBuildingArt(a);
  a.build();
  sharedAtlas = a;
  return a;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export class GameRenderer {
  readonly camera: Camera;
  readonly cameraRoot = new Container();
  /** rising income figures over terminals */
  readonly floaters = new Floaters();
  private incomeTimer = 0;
  private lastRevenue = new Map<Entity, number>();
  readonly worldRoot = new Container();
  readonly ground = new Container({ sortableChildren: true, isRenderGroup: true });
  readonly beltLayer = new Container({ isRenderGroup: true });
  readonly itemLayer = new Container();
  readonly shadows = new Graphics();
  readonly objects = new Container({ sortableChildren: true, isRenderGroup: true });
  readonly wires = new Graphics();
  readonly overlayGfx = new Graphics();
  private wiresDirty = true;
  readonly particleLayer = new Container();
  readonly fog = new Container({ isRenderGroup: true });
  readonly lights = new Container();
  readonly overlay = new Container();
  readonly terrain: TerrainLayer;
  readonly particles: Particles;

  private views = new Map<Entity, BuildingView>();
  private belts = new Map<Entity, Sprite>();
  private itemPool: Sprite[] = [];
  private itemsUsed = 0;
  private overlayPool: Sprite[] = [];
  private overlayUsed = 0;
  private unsub: () => void;

  preview: PreviewSpec = { hover: null, ghosts: [], demolish: [], selected: 0, showPorts: false };
  overlayMode: OverlayMode = 'none';

  time = 0;
  beltAnim = 0;
  private shadowTimer = 0;
  private shadowDirty = true;
  private visibleChanged = true;
  daylight = 1;

  // perf stats (real measurements)
  fps = 60;
  frameMs = 0;
  renderedItems = 0;
  visibleChunks = 0;

  constructor(
    readonly app: Application,
    readonly atlas: AtlasBuilder,
    readonly world: World,
    readonly sim: Simulation,
  ) {
    this.camera = new Camera(world.size);
    this.camera.centerOnTile(world.terrain.spawnX, world.terrain.spawnY, true);
    this.worldRoot.addChild(this.ground, this.beltLayer, this.itemLayer, this.shadows, this.objects, this.wires, this.particleLayer, this.fog);
    this.cameraRoot.addChild(this.worldRoot, this.lights, this.overlay, this.overlayGfx, this.floaters.root);
    app.stage.addChild(this.cameraRoot);
    this.terrain = new TerrainLayer(world, atlas, this.ground, this.objects, this.fog);
    this.particles = new Particles(this.particleLayer, atlas.tex('puff'), atlas.tex('spark'));
    for (const e of world.tf.keys()) this.addEntity(e, false);
    this.unsub = world.on((ev) => this.onEvent(ev));
  }

  destroy(): void {
    this.unsub();
    this.app.stage.removeChild(this.cameraRoot);
    this.cameraRoot.destroy({ children: true });
  }

  private addEntity(e: Entity, animate: boolean): void {
    const t = this.world.tf.get(e)!;
    if (isBeltKind(t.kind)) {
      const s = new Sprite(this.atlas.tex('belt_straight_0_0'));
      const [ax, ay] = this.atlas.anchor('belt_straight_0_0');
      s.anchor.set(ax, ay);
      s.position.set(isoX(t.x, t.y), isoY(t.x, t.y) - elev(this.world.heightAt(t.x, t.y)));
      this.beltLayer.addChild(s);
      this.belts.set(e, s);
      if (animate) {
        const [cx, cy] = footprintCenter(this.world, e);
        this.particles.dust(cx, cy, 2);
      }
      return;
    }
    this.views.set(e, new BuildingView(e, this.world, this.atlas, this.objects, this.lights, this.time, animate));
    if (animate) {
      const [cx, cy] = footprintCenter(this.world, e);
      this.particles.dust(cx, cy, 6 + t.w * t.h);
    }
  }

  private removeEntity(e: Entity): void {
    const b = this.belts.get(e);
    if (b) {
      b.destroy();
      this.belts.delete(e);
    }
    const v = this.views.get(e);
    if (v) {
      v.destroy();
      this.views.delete(e);
    }
  }

  private onEvent(ev: WorldEvent): void {
    switch (ev.type) {
      case 'built':
        this.addEntity(ev.e, true);
        this.shadowDirty = true;
        break;
      case 'removed': {
        this.removeEntity(ev.e);
        const cx = ev.x + ev.w / 2, cy = ev.y + ev.h / 2;
        this.particles.dust(isoX(cx, cy), isoY(cx, cy) - elev(this.world.heightAt(ev.x, ev.y)), 4 + ev.w * ev.h, 0x8d8d8d);
        this.shadowDirty = true;
        break;
      }
      case 'changed':
        if (this.views.has(ev.e) || this.belts.has(ev.e)) {
          const isBelt = this.belts.has(ev.e);
          const t = this.world.tf.get(ev.e);
          if (!isBelt || !t) {
            this.removeEntity(ev.e);
            if (t) this.addEntity(ev.e, false);
          }
        }
        break;
      case 'power':
        this.wiresDirty = true;
        break;
      case 'trees':
        for (const i of ev.tiles) this.terrain.removeTree(i);
        this.shadowDirty = true;
        break;
      case 'terrain':
        this.terrain.markGroundRect(ev.x0, ev.y0, ev.x1, ev.y1);
        this.wiresDirty = true;
        this.shadowDirty = true;
        break;
      case 'explored':
        this.terrain.markFogRect(ev.x0, ev.y0, ev.x1, ev.y1);
        break;
      case 'resource': {
        const x = ev.tile % this.world.size, y = Math.floor(ev.tile / this.world.size);
        this.terrain.markGround(x, y);
        break;
      }
    }
  }

  // ------------------------------------------------------------------ picking
  /** tile under a screen point, honouring terrain height */
  pickTile(sx: number, sy: number): { x: number; y: number } | null {
    const [wx, wy] = this.camera.screenToWorld(sx, sy);
    const t = this.world.terrain;
    for (let lvl = 4; lvl >= 0; lvl--) {
      const [fx, fy] = screenToTile(wx, wy, lvl);
      const x = Math.floor(fx), y = Math.floor(fy);
      if (this.world.inBounds(x, y) && t.height[y * t.size + x] === lvl) return { x, y };
    }
    const [fx, fy] = screenToTile(wx, wy, 1);
    const x = Math.floor(fx), y = Math.floor(fy);
    return this.world.inBounds(x, y) ? { x, y } : null;
  }

  /** building under a screen point, including the tall parts of sprites */
  pickEntity(sx: number, sy: number): Entity {
    const [wx, wy] = this.camera.screenToWorld(sx, sy);
    for (let dz = 0; dz <= 3; dz += 0.25) {
      for (let lvl = 4; lvl >= 1; lvl--) {
        const [fx, fy] = screenToTile(wx, wy + dz * Z_PX, lvl);
        const x = Math.floor(fx), y = Math.floor(fy);
        if (!this.world.inBounds(x, y) || this.world.heightAt(x, y) !== lvl) continue;
        const e = this.world.entityAt(x, y);
        if (!e) continue;
        const kind = this.world.tf.get(e)!.kind;
        const maxZ = isBeltKind(kind) ? 0.2 : ART[kind]?.maxZ ?? 1;
        if (dz <= maxZ) return e;
      }
    }
    return 0;
  }

  // ------------------------------------------------------------------ frame
  frame(dtMs: number): void {
    const t0 = performance.now();
    const dt = Math.min(dtMs, 100) / 1000;
    this.time += dt;
    const simDt = dt * this.sim.speed;
    this.beltAnim += simDt;
    const cam = this.camera;
    cam.vw = this.app.screen.width;
    cam.vh = this.app.screen.height;
    cam.update(dt);
    this.cameraRoot.scale.set(cam.zoom);
    this.cameraRoot.position.set(cam.vw / 2 - cam.x * cam.zoom, cam.vh / 2 - cam.y * cam.zoom);

    const view = cam.bounds(80);
    if (this.terrain.update(view, this.time)) this.visibleChanged = true;
    this.visibleChunks = this.terrain.visibleList.length;

    // ---- day / night
    const tod = this.world.timeOfDay;
    const daylight = smoothstep(0.2, 0.3, tod) * (1 - smoothstep(0.7, 0.8, tod));
    this.daylight = daylight;
    const night = 1 - daylight;
    const golden = 1 - Math.abs(daylight * 2 - 1);
    const day: [number, number, number] = [255, 255, 255], gold: [number, number, number] = [255, 214, 178], dark: [number, number, number] = [74, 88, 138];
    const lerp3 = (a: number[], b: number[], k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
    const col = daylight > 0.5 ? lerp3(gold, day, (daylight - 0.5) * 2) : lerp3(dark, gold, daylight * 2);
    void golden;
    this.worldRoot.tint = (col[0] << 16) | (col[1] << 8) | col[2];

    // ---- income figures: each terminal's real revenue since the last pulse
    this.incomeTimer += dt;
    if (this.incomeTimer >= 2) {
      this.incomeTimer = 0;
      for (const [e, s] of this.world.sellers.entries()) {
        const prev = this.lastRevenue.get(e) ?? s.revenue;
        this.lastRevenue.set(e, s.revenue);
        const gain = Math.round(s.revenue - prev);
        const t = this.world.tf.get(e);
        if (gain < 1 || !t || !this.terrain.isTileVisible(t.x, t.y)) continue;
        const h = this.world.terrain.height[this.world.idx(t.x, t.y)];
        this.floaters.spawn(`+¢${gain.toLocaleString()}`, isoX(t.x + t.w / 2, t.y + t.h / 2), isoY(t.x + t.w / 2, t.y + t.h / 2) - elev(h) - 70);
      }
    }
    this.floaters.update(dt, cam.zoom);

    // ---- buildings
    const ctx: FrameCtx = { world: this.world, time: this.time, dt, simDt, night, particles: this.particles, lights: this.lights };
    for (const v of this.views.values()) {
      const t = this.world.tf.get(v.e);
      if (!t) continue;
      v.setVisible(this.terrain.isTileVisible(t.x, t.y) || this.terrain.isTileVisible(t.x + t.w - 1, t.y + t.h - 1));
      v.update(ctx);
    }

    // ---- belts + items
    // ribs advance with each tier's real speed
    const frameFor = (speed: number) => Math.floor(this.beltAnim * (speed / 0.5) * BELT_FRAMES) % BELT_FRAMES;
    this.itemsUsed = 0;
    for (const [e, s] of this.belts) {
      const b = this.world.belts.get(e);
      const t = this.world.tf.get(e);
      if (!b || !t) continue;
      const vis = this.terrain.isTileVisible(t.x, t.y);
      s.visible = vis;
      if (!vis) continue;
      s.texture = this.atlas.tex(beltTex(t.kind, b.shape, b.dir, frameFor(b.speed)));
      if (b.items.length) {
        const ox = s.x, oy = s.y;
        for (let i = 0; i < b.items.length; i++) {
          const [px, py] = beltItemPos(b.shape, b.dir, Math.max(0, b.pos[i]));
          const sp = this.itemSprite(b.items[i]);
          sp.position.set(ox + isoX(px, py), oy + isoY(px, py) - 0.14 * Z_PX);
        }
      }
    }
    for (let i = this.itemsUsed; i < this.itemPool.length; i++) this.itemPool[i].visible = false;
    this.renderedItems = this.itemsUsed;

    // ---- shadows (redrawn only when the sun moves noticeably or the scene changes)
    this.shadowTimer -= dt;
    if (this.shadowDirty || this.visibleChanged || this.shadowTimer <= 0) {
      this.drawShadows(tod, daylight);
      this.shadowTimer = 0.5;
      this.shadowDirty = false;
      this.visibleChanged = false;
    }

    this.lights.alpha = 1;
    this.particles.update(dt);
    if (this.wiresDirty) this.drawWires();
    this.drawOverlay();
    this.frameMs = this.frameMs * 0.9 + (performance.now() - t0) * 0.1;
    if (dt > 0) this.fps = this.fps * 0.95 + (1 / dt) * 0.05;
  }

  private itemSprite(item: string): Sprite {
    let s = this.itemPool[this.itemsUsed];
    if (!s) {
      s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5, 0.65);
      this.itemLayer.addChild(s);
      this.itemPool.push(s);
    }
    this.itemsUsed++;
    s.visible = true;
    s.texture = this.atlas.tex(`item_${item}`);
    return s;
  }

  private drawShadows(tod: number, daylight: number): void {
    const g = this.shadows;
    g.clear();
    if (daylight < 0.02) return;
    const u = Math.max(0, Math.min(1, (tod - 0.25) / 0.5));
    const len = 0.45 + 1.3 * (1 - Math.sin(Math.PI * u));
    const vx = (0.15 + 0.85 * u) * len, vy = (1 - 0.85 * u) * len;
    const alpha = 0.26 * daylight;
    const hull = (pts: [number, number][]) => {
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo: [number, number][] = [], hi: [number, number][] = [];
      for (const p of pts) {
        while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
        lo.push(p);
      }
      for (let i = pts.length - 1; i >= 0; i--) {
        const p = pts[i];
        while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop();
        hi.push(p);
      }
      return lo.slice(0, -1).concat(hi.slice(0, -1));
    };
    for (const [e, t] of this.world.tf.entries()) {
      if (isBeltKind(t.kind)) continue;
      const v = this.views.get(e);
      if (!v || !v.visible) continue;
      const H = ART[t.kind].shadowH;
      const inset = t.kind === 'inserter' ? 0.3 : 0.12;
      const x0 = t.x + inset, y0 = t.y + inset, x1 = t.x + t.w - inset, y1 = t.y + t.h - inset;
      const lift = elev(this.world.heightAt(t.x, t.y));
      const corners: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      const pts: [number, number][] = [];
      for (const [x, y] of corners) {
        pts.push([isoX(x, y), isoY(x, y) - lift]);
        pts.push([isoX(x + vx * H * 0.8, y + vy * H * 0.8), isoY(x + vx * H * 0.8, y + vy * H * 0.8) - lift]);
      }
      g.poly(hull(pts).flat()).fill({ color: 0x0a0c10, alpha });
    }
    // trees in visible chunks
    const size = this.world.size;
    for (const c of this.terrain.visibleList) {
      for (const i of c.trees.keys()) {
        const x = (i % size) + 0.5 + vx * 0.7, y = Math.floor(i / size) + 0.5 + vy * 0.7;
        const lift = elev(this.world.terrain.height[i]);
        g.ellipse(isoX(x, y), isoY(x, y) - lift, 15 + len * 5, 7 + len * 2).fill({ color: 0x0a0c10, alpha: alpha * 0.8 });
      }
    }
  }

  // ------------------------------------------------------------------ overlay
  private ov(name: string, x: number, y: number, tint = 0xffffff, alpha = 1): Sprite {
    let s = this.overlayPool[this.overlayUsed];
    if (!s) {
      s = new Sprite(Texture.EMPTY);
      this.overlay.addChild(s);
      this.overlayPool.push(s);
    }
    this.overlayUsed++;
    s.texture = this.atlas.tex(name);
    const [ax, ay] = this.atlas.anchor(name);
    s.anchor.set(ax, ay);
    s.position.set(x, y);
    s.tint = tint;
    s.alpha = alpha;
    s.visible = true;
    return s;
  }

  private tileOv(name: string, x: number, y: number, tint: number, alpha: number): void {
    this.ov(name, isoX(x, y), isoY(x, y) - elev(this.world.heightAt(x, y)), tint, alpha);
  }

  private portMarkers(kind: string, x: number, y: number, rot: Dir, alpha: number): void {
    for (const which of ['inputs', 'outputs'] as const) {
      for (const p of worldPorts(kind, x, y, rot, which)) {
        const [tx, ty] = portTarget(p);
        const d = which === 'inputs' ? (((p.dir + 2) & 3) as Dir) : p.dir;
        this.tileOv(`arrow_${which === 'inputs' ? 'in' : 'out'}_${d}`, tx, ty, 0xffffff, alpha);
      }
    }
  }

  /** How much running machinery / moving belts / loaded generators are on screen (0..1 each), for ambient audio. */
  ambientLevels(): { machines: number; belts: number; power: number; night: number; zoom: number } {
    const w = this.world;
    let machines = 0, belts = 0, power = 0;
    for (const v of this.views.values()) {
      if (!v.visible) continue;
      const e = v.e;
      const c = w.crafters.get(e);
      if (c?.status === 'working') machines++;
      else if (w.drills.get(e)?.status === 'working') machines++;
      const g = w.generators.get(e);
      if (g) power += g.loadKW / 900;
    }
    for (const [e, s] of this.belts) if (s.visible && (w.belts.get(e)?.moved ?? 0) > 0) belts++;
    return { machines: Math.min(1, machines / 8), belts: Math.min(1, belts / 40), power: Math.min(1, power / 2), night: 1 - this.daylight, zoom: this.camera.zoom };
  }

  /** screen position of a pole's wire attachment point */
  private wirePoint(e: Entity): [number, number] {
    const t = this.world.tf.get(e)!;
    const [ox, oy] = anchorOffset(t.kind, t.rot, 'wire');
    return [isoX(t.x, t.y) + ox, isoY(t.x, t.y) - elev(this.world.heightAt(t.x, t.y)) + oy];
  }

  private catenary(g: Graphics, a: [number, number], b: [number, number], sagK = 0.12): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const sag = Math.min(26, len * sagK);
    g.moveTo(a[0], a[1]);
    for (let i = 1; i <= 12; i++) {
      const t = i / 12;
      g.lineTo(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t));
    }
  }

  private drawWires(): void {
    this.wiresDirty = false;
    const g = this.wires;
    g.clear();
    for (const [a, b] of this.world.power.wires) {
      if (!this.world.tf.has(a) || !this.world.tf.has(b)) continue;
      const pa = this.wirePoint(a), pb = this.wirePoint(b);
      for (const off of [-3, 3]) this.catenary(g, [pa[0] + off, pa[1] + 1], [pb[0] + off, pb[1] + 1]);
    }
    g.stroke({ width: 0.9, color: 0x15181c, alpha: 0.85 });
  }

  private supplyArea(x: number, y: number, kind: string, tint: number, alpha: number): void {
    const s = BUILDING[kind].pole!.supply;
    for (let dy = -s; dy <= s; dy++) for (let dx = -s; dx <= s; dx++) if (this.world.inBounds(x + dx, y + dy)) this.tileOv('tile_fill', x + dx, y + dy, tint, alpha);
  }

  private drawOverlay(): void {
    this.overlayUsed = 0;
    this.overlayGfx.clear();
    const pv = this.preview;
    const w = this.world;
    // logistics / status overlays
    if (this.overlayMode === 'logistics') {
      for (const [e, b] of w.belts.entries()) {
        const t = w.tf.get(e)!;
        if (!this.terrain.isTileVisible(t.x, t.y)) continue;
        // red = backed up, amber = busy, teal = flowing, dark = idle
        const util = b.moved / 7.5;
        const tint = b.blocked > 30 ? 0xe5484d : util > 0.75 ? 0xf2c14e : b.moved > 0 ? 0x2ec4b6 : 0x3b4048;
        this.tileOv('tile_fill', t.x, t.y, tint, 0.45);
      }
    } else if (this.overlayMode === 'status') {
      for (const [e, t] of w.tf.entries()) {
        if (isBeltKind(t.kind)) continue;
        const st = w.crafters.get(e)?.status ?? w.drills.get(e)?.status ?? w.inserters.get(e)?.status ?? w.generators.get(e)?.status;
        if (!st) continue;
        const tint = st === 'off' ? 0x6b7280 : st === 'working' || st === 'stocked' ? 0x46d17d : st === 'blocked' || st === 'no_fuel' || st === 'no_power' || st === 'unconnected' || st === 'depleted' || st === 'no_target' ? 0xe5484d : 0xf2c14e;
        for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) this.tileOv('tile_fill', t.x + dx, t.y + dy, tint, 0.4);
      }
    } else if (this.overlayMode === 'heat') {
      // measured utilisation over the last minute: blue (idle) → green → yellow → red (saturated)
      const ramp = (u: number) => {
        const stops: [number, number, number][] = [[52, 84, 160], [46, 196, 120], [242, 193, 78], [229, 72, 77]];
        const x = Math.max(0, Math.min(0.999, u)) * (stops.length - 1);
        const i = Math.floor(x), f = x - i;
        const a = stops[i], b = stops[i + 1];
        return ((a[0] + (b[0] - a[0]) * f) << 16) | ((a[1] + (b[1] - a[1]) * f) << 8) | (a[2] + (b[2] - a[2]) * f);
      };
      for (const [e, t] of w.tf.entries()) {
        if (!this.terrain.isTileVisible(t.x, t.y)) continue;
        let u: number | null = null;
        const b = w.belts.get(e);
        if (b) u = b.moved / (b.speed / BELT_SPACING);
        const tr = w.crafters.get(e)?.util ?? w.drills.get(e)?.util ?? w.generators.get(e)?.util;
        if (tr) u = utilisation(tr);
        if (u === null) continue;
        const tint = ramp(u);
        for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) this.tileOv('tile_fill', t.x + dx, t.y + dy, tint, b ? 0.55 : 0.5);
      }
    }
    const ghostKind = pv.ghosts[0]?.kind;
    const powerView = this.overlayMode === 'power' || ghostKind === 'pole' || ghostKind === 'generator' || ghostKind === 'assembler' || (pv.selected && w.poles.has(pv.selected));
    if (powerView) {
      for (const [e] of w.poles.entries()) {
        const t = w.tf.get(e)!;
        if (!this.terrain.isTileVisible(t.x, t.y)) continue;
        const n = w.power.networks[w.power.netOf.get(e) ?? -1];
        const tint = !n || n.capacityKW === 0 ? 0xe5484d : n.satisfaction < 1 ? 0xf2c14e : 0x2ec4b6;
        this.supplyArea(t.x, t.y, t.kind, tint, 0.1);
      }
      for (const [e, t] of w.tf.entries()) {
        const electric = BUILDING[t.kind].crafter?.electric || w.generators.has(e);
        if (!electric) continue;
        const ok = w.power.netOf.has(e);
        for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) this.tileOv('tile_line', t.x + dx, t.y + dy, ok ? 0x2ec4b6 : 0xe5484d, 0.7);
      }
    }
    // pole ghost: preview supply area and the wires it would make
    if (ghostKind === 'pole') {
      const gh = pv.ghosts[pv.ghosts.length - 1];
      this.supplyArea(gh.x, gh.y, 'pole', 0x7dffb0, 0.16);
      const reach = BUILDING.pole.pole!.reach;
      const [ox, oy] = anchorOffset('pole', gh.rot, 'wire');
      const pa: [number, number] = [isoX(gh.x, gh.y) + ox, isoY(gh.x, gh.y) - elev(w.heightAt(gh.x, gh.y)) + oy];
      for (const [e] of w.poles.entries()) {
        const t = w.tf.get(e)!;
        if (!poleLinked(gh.x, gh.y, t.x, t.y, reach)) continue;
        this.catenary(this.overlayGfx, pa, this.wirePoint(e));
      }
      this.overlayGfx.stroke({ width: 1.5, color: 0x7dffb0, alpha: 0.85 });
    }
    // logic sensor: control area, the watched building and the machines it holds
    const sensorAt = ghostKind === 'sensor' ? pv.ghosts[pv.ghosts.length - 1] : pv.selected && w.sensors.has(pv.selected) ? w.tf.get(pv.selected)! : null;
    if (sensorAt) {
      const r = BUILDING.sensor.sensor!.range;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (w.inBounds(sensorAt.x + dx, sensorAt.y + dy)) this.tileOv('tile_fill', sensorAt.x + dx, sensorAt.y + dy, 0xb48cff, 0.1);
      const src = w.entityAt(sensorAt.x - DX[sensorAt.rot], sensorAt.y - DY[sensorAt.rot]);
      const st = w.tf.get(src);
      if (st) for (let dy = 0; dy < st.h; dy++) for (let dx = 0; dx < st.w; dx++) this.tileOv('tile_line', st.x + dx, st.y + dy, 0xffa94d, 0.9);
      if (pv.selected && w.sensors.has(pv.selected))
        for (const m of sensorTargets(w, pv.selected)) {
          const mt = w.tf.get(m)!;
          const held = w.logicOff.has(m);
          for (let dy = 0; dy < mt.h; dy++) for (let dx = 0; dx < mt.w; dx++) this.tileOv('tile_line', mt.x + dx, mt.y + dy, held ? 0xe5484d : 0xb48cff, 0.75);
        }
    }
    if (pv.marker) {
      const m = pv.marker, a = 0.35 + 0.35 * Math.sin(performance.now() / 260);
      for (let y = m.y; y < m.y + m.h; y++)
        for (let x = m.x; x < m.x + m.w; x++)
          if (w.inBounds(x, y)) {
            this.tileOv('tile_fill', x, y, 0x5fb4ff, a * 0.5);
            this.tileOv('tile_line', x, y, 0x9fd2ff, 0.5 + a);
          }
    }
    if (pv.copy) {
      const c = pv.copy;
      for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (w.inBounds(x, y)) this.tileOv('tile_fill', x, y, 0x5fb4ff, 0.16);
      // buildings that will be captured (fully inside)
      const seen = new Set<Entity>();
      for (let y = c.y0; y <= c.y1; y++)
        for (let x = c.x0; x <= c.x1; x++) {
          const e = w.inBounds(x, y) ? w.entityAt(x, y) : 0;
          if (!e || seen.has(e)) continue;
          seen.add(e);
          const t = w.tf.get(e)!;
          if (t.x < c.x0 || t.y < c.y0 || t.x + t.w - 1 > c.x1 || t.y + t.h - 1 > c.y1) continue;
          for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) this.tileOv('tile_line', t.x + dx, t.y + dy, 0x5fb4ff, 0.9);
        }
    }
    if (pv.hover) this.tileOv('tile_line', pv.hover.x, pv.hover.y, 0xffffff, 0.45);
    for (const e of pv.demolish) {
      const t = w.tf.get(e);
      if (!t) continue;
      for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) this.tileOv('tile_fill', t.x + dx, t.y + dy, 0xe5484d, 0.45);
    }
    if (pv.selected) {
      const t = w.tf.get(pv.selected);
      if (t) {
        for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) this.tileOv('tile_line', t.x + dx, t.y + dy, 0xff8a3d, 0.9);
        this.portMarkers(t.kind, t.x, t.y, t.rot, 0.95);
        if (t.kind === 'inserter') {
          this.tileOv('tile_fill', t.x - DX[t.rot], t.y - DY[t.rot], 0xff8a3d, 0.3);
          this.tileOv('tile_fill', t.x + DX[t.rot], t.y + DY[t.rot], 0x2ec4b6, 0.3);
        }
      }
    }
    for (const gh of pv.ghosts) {
      const def = BUILDING[gh.kind];
      const { w: fw, h: fh } = footprint(def, gh.rot);
      const tint = gh.ok ? 0x7dffb0 : 0xff6b6b;
      for (let dy = 0; dy < fh; dy++) for (let dx = 0; dx < fw; dx++) if (w.inBounds(gh.x + dx, gh.y + dy)) this.tileOv('tile_fill', gh.x + dx, gh.y + dy, tint, 0.22);
      const ox = isoX(gh.x, gh.y), oy = isoY(gh.x, gh.y) - elev(w.heightAt(gh.x, gh.y));
      if (isBeltKind(gh.kind)) {
        this.ov(beltTex(gh.kind, 'straight', gh.rot, 0), ox, oy, tint, 0.75);
        this.tileOv(`arrow_dir_${gh.rot}`, gh.x, gh.y, 0xffffff, 0.8);
      } else {
        const entrance = gh.kind === 'tunnel' ? w.findTunnelEntrance(gh.x, gh.y, gh.rot) : 0;
        this.ov(entrance ? `b_tunnel_out_${gh.rot}` : `b_${gh.kind}_${gh.rot}`, ox, oy, tint, 0.62);
        if (entrance) {
          const et = w.tf.get(entrance)!;
          for (let x = Math.min(et.x, gh.x), y = Math.min(et.y, gh.y); x <= Math.max(et.x, gh.x) && y <= Math.max(et.y, gh.y); x += gh.rot & 1 ? 0 : 1, y += gh.rot & 1 ? 1 : 0)
            this.tileOv('tile_line', x, y, 0x2ec4b6, 0.7);
        } else if (gh.kind === 'tunnel') {
          // show how far an exit may be placed
          const gap = BUILDING.tunnel.tunnel!.maxGap;
          for (let k = 1; k <= gap + 1; k++) this.tileOv('tile_line', gh.x + DX[gh.rot] * k, gh.y + DY[gh.rot] * k, 0xff8a3d, 0.35);
        }
        if (ART[gh.kind].hasFront) this.ov(`b_${gh.kind}_${gh.rot}_front`, ox, oy, tint, 0.62);
        if (gh.kind === 'inserter') {
          this.tileOv('tile_fill', gh.x - DX[gh.rot], gh.y - DY[gh.rot], 0xff8a3d, 0.3);
          this.tileOv('tile_fill', gh.x + DX[gh.rot], gh.y + DY[gh.rot], 0x2ec4b6, 0.3);
        }
      }
      if (pv.showPorts) this.portMarkers(gh.kind, gh.x, gh.y, gh.rot, 0.9);
    }
    for (let i = this.overlayUsed; i < this.overlayPool.length; i++) this.overlayPool[i].visible = false;
  }
}
