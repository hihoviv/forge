import { Container, Sprite, Texture } from 'pixi.js';
import { DX, DY, type Dir, type Entity } from '../core/types';
import { BUILDING } from '../data/buildings';
import { RECIPE } from '../data/recipes';
import type { MachineStatus } from '../sim/components';
import { storageUsedSlots } from '../sim/transfer';
import type { World } from '../sim/world';
import type { AtlasBuilder } from './atlas';
import { anchorOffset, ARM_FRAMES, JACK_FRAMES, armWrist, ART, AUGER_FRAMES, FAN_FRAMES, RADAR_FRAMES } from './art/buildings';
import { elev, HALF_H, isoX, isoY, Z_PX } from './iso';
import type { Particles } from './particles';

export interface FrameCtx {
  world: World;
  time: number;
  dt: number;
  simDt: number;
  night: number;
  particles: Particles;
  lights: Container;
}

const LAMP: Record<MachineStatus | 'no_source' | 'no_target' | 'waiting' | 'unconnected' | 'stocked' | 'full' | 'mixed' | 'no_water', 'green' | 'yellow' | 'red' | 'off'> = {
  working: 'green',
  no_recipe: 'yellow',
  starved: 'yellow',
  idle: 'yellow',
  waiting: 'yellow',
  no_source: 'yellow',
  no_fuel: 'red',
  no_power: 'red',
  off: 'off',
  stocked: 'green',
  full: 'yellow',
  mixed: 'red',
  no_water: 'red',
  unconnected: 'red',
  blocked: 'red',
  no_target: 'red',
  depleted: 'red',
};
const LAMP_TINT = { green: 0x46d17d, yellow: 0xf2c14e, red: 0xe5484d, off: 0x333333 };

function mk(atlas: AtlasBuilder, name: string): Sprite {
  const s = new Sprite(atlas.tex(name));
  const [ax, ay] = atlas.anchor(name);
  s.anchor.set(ax, ay);
  return s;
}

export class BuildingView {
  readonly root = new Container();
  private base: Sprite;
  private front?: Sprite;
  private part?: Sprite;
  private part2?: Sprite;
  private held?: Sprite;
  private lamp?: Sprite;
  private glows: { s: Sprite; kind: 'lamp' | 'mouth' | 'beacon' | 'window'; ox: number; oy: number }[] = [];
  private gauge?: Sprite;
  private spawnT: number;
  private phase = Math.random() * 10;
  private lastRamZ = 1;
  private pipeMask = -1;
  readonly kind: string;
  readonly rot: Dir;
  visible = true;

  constructor(
    readonly e: Entity,
    world: World,
    private atlas: AtlasBuilder,
    layer: Container,
    private lights: Container,
    now: number,
    animate: boolean,
  ) {
    const t = world.tf.get(e)!;
    this.kind = t.kind;
    this.rot = t.rot;
    const h = world.heightAt(t.x, t.y);
    this.root.position.set(isoX(t.x, t.y), isoY(t.x, t.y) - elev(h));
    this.root.zIndex = t.x + t.w / 2 + t.y + t.h / 2;
    const tn = world.tunnels.get(e);
    this.base = mk(atlas, tn?.mode === 'out' ? `b_tunnel_out_${t.rot}` : `b_${t.kind}_${t.rot}`);
    this.root.addChild(this.base);
    const art = ART[t.kind];
    const off = (n: string) => anchorOffset(t.kind, t.rot, n);
    if (t.kind === 'drill') {
      this.part = mk(atlas, 'p_auger_0');
      const [ox, oy] = off('auger');
      this.part.position.set(ox, oy);
      this.root.addChild(this.part);
    } else if (t.kind === 'press') {
      this.part = mk(atlas, `p_ram_${t.rot}`);
      this.root.addChild(this.part);
    } else if (t.kind === 'terminal') {
      this.part = mk(atlas, 'p_radar_0');
      const [ox, oy] = off('radar');
      this.part.position.set(ox, oy);
      this.root.addChild(this.part);
      const [bx, by] = off('beacon');
      this.addGlow('beacon', bx, by, 0xff4a3d, 0.22);
      // office windows glow at night
      const [wx, wy] = anchorOffset('terminal', t.rot, 'lamp');
      this.addGlow('window', wx, wy - 6, 0xffc070, 0.75);
    } else if (t.kind === 'inserter') {
      this.part = mk(atlas, 'p_arm_0');
      this.part.position.set(0, HALF_H);
      this.root.addChild(this.part);
      this.held = new Sprite(Texture.EMPTY);
      this.held.anchor.set(0.5, 0.65);
      this.held.visible = false;
      this.root.addChild(this.held);
    } else if (t.kind === 'assembler') {
      this.part = mk(atlas, 'p_fan_0');
      this.part2 = mk(atlas, 'p_fan_0');
      const [ax, ay] = off('fan1');
      const [bx, by] = off('fan2');
      this.part.position.set(ax, ay);
      this.part2.position.set(bx, by);
      this.root.addChild(this.part, this.part2);
      const [wx, wy] = off('window');
      this.addGlow('window', wx, wy, 0x5fe3d6, 0.9);
    } else if (t.kind === 'lab') {
      const [wx, wy] = off('window');
      this.addGlow('window', wx, wy, 0x5fe3d6, 0.8);
    } else if (t.kind === 'pumpjack') {
      this.part = mk(atlas, 'p_jack_0');
      const [bx, by] = off('beam');
      this.part.position.set(bx, by);
      this.root.addChild(this.part);
    } else if (t.kind === 'splitter' || t.kind === 'sensor') {
      this.held = new Sprite(Texture.EMPTY);
      this.held.anchor.set(0.5, 0.65);
      const [ix, iy] = off('item');
      this.held.position.set(ix, iy);
      this.held.visible = false;
      this.root.addChild(this.held);
    } else if (t.kind === 'generator') {
      const [fx, fy] = off('fire');
      this.addGlow('mouth', fx, fy, 0xff7a24, 0.5);
    } else if (t.kind === 'storage') {
      this.gauge = new Sprite(Texture.WHITE);
      this.gauge.anchor.set(0.5, 1);
      this.gauge.tint = 0x2ec4b6;
      this.gauge.width = 3;
      const [gx, gy] = off('gauge');
      this.gauge.position.set(gx + 10, gy - 4);
      const track = new Sprite(Texture.WHITE);
      track.anchor.set(0.5, 1);
      track.tint = 0x1a1f25;
      track.width = 5;
      track.height = 46;
      track.position.set(gx + 10, gy - 2);
      this.root.addChild(track, this.gauge);
    }
    if (art.hasFront) {
      this.front = mk(atlas, `b_${t.kind}_${t.rot}_front`);
      this.root.addChild(this.front);
    }
    if (art.anchors.lamp && t.kind !== 'terminal') {
      this.lamp = mk(atlas, 'lamp_off');
      const [lx, ly] = off('lamp');
      this.lamp.position.set(lx, ly);
      this.root.addChild(this.lamp);
      this.addGlow('lamp', lx, ly, 0xffffff, 0.16);
    }
    if (t.kind === 'furnace') {
      const [mx, my] = off('mouth');
      this.addGlow('mouth', mx, my, 0xff7a24, 0.6);
    }
    layer.addChild(this.root);
    this.spawnT = animate ? now : -10;
  }

  private addGlow(kind: 'lamp' | 'mouth' | 'beacon' | 'window', ox: number, oy: number, tint: number, scale: number): void {
    const s = mk(this.atlas, 'glow');
    s.blendMode = 'add';
    s.tint = tint;
    s.scale.set(scale);
    s.position.set(this.root.x + ox, this.root.y + oy);
    s.alpha = 0;
    this.lights.addChild(s);
    this.glows.push({ s, kind, ox, oy });
  }

  setVisible(v: boolean): void {
    if (v === this.visible) return;
    this.visible = v;
    this.root.visible = v;
    for (const g of this.glows) g.s.visible = v;
  }

  update(f: FrameCtx): void {
    // construction pop-in
    const age = f.time - this.spawnT;
    if (age < 0.5) {
      const k = Math.min(1, age / 0.45);
      const ease = 1 + 0.12 * Math.sin(k * Math.PI) * (1 - k) * 3;
      this.root.scale.set(1, Math.max(0.05, k * ease));
      this.root.alpha = Math.min(1, k * 2);
    } else if (this.root.scale.y !== 1) {
      this.root.scale.set(1, 1);
      this.root.alpha = 1;
    }
    if (!this.visible) return;
    const w = f.world, e = this.e;
    let status: keyof typeof LAMP = 'idle';
    let working = false;
    const sx = this.root.x, sy = this.root.y;
    if (this.kind === 'drill') {
      const d = w.drills.get(e)!;
      status = d.status;
      working = d.status === 'working';
      if (working) this.phase += f.simDt;
      this.part!.texture = this.atlas.tex(`p_auger_${Math.floor(this.phase * 16) % AUGER_FRAMES}`);
      this.part!.y = anchorOffset('drill', this.rot, 'auger')[1] + (working ? Math.sin(this.phase * 9) * 0.8 : 0);
      if (working && Math.random() < f.simDt * 1.6) {
        const [ox, oy] = anchorOffset('drill', this.rot, 'smoke');
        f.particles.smoke(sx + ox, sy + oy, 0x55585e, 0.35, 2.2);
      }
      if (working && Math.random() < f.simDt * 2.5) {
        const [ax, ay] = anchorOffset('drill', this.rot, 'auger');
        f.particles.dust(sx + ax, sy + ay + 26, 1);
      }
    } else if (this.kind === 'furnace' || this.kind === 'press') {
      const c = w.crafters.get(e)!;
      status = c.status;
      working = c.status === 'working';
      if (this.kind === 'furnace') {
        if (working && Math.random() < f.simDt * 3.2) {
          const [ox, oy] = anchorOffset('furnace', this.rot, 'smoke');
          f.particles.smoke(sx + ox, sy + oy, 0x7a7d82, 0.5, 3.5);
        }
      } else {
        const r = c.recipe ? RECIPE[c.recipe] : null;
        const frac = c.working && r ? c.progress / r.time : 0;
        const z = 0.66 + 0.84 * (0.5 + 0.5 * Math.cos(frac * Math.PI * 2));
        this.part!.y = -z * Z_PX;
        if (this.lastRamZ > 0.7 && z <= 0.7 && working) {
          const [px, py] = anchorOffset('press', this.rot, 'sparks');
          f.particles.sparks(sx + px, sy + py, 10);
          f.particles.dust(sx + px, sy + py, 2, 0x9aa3ad);
        }
        this.lastRamZ = z;
      }
    } else if (this.kind === 'assembler') {
      const c = w.crafters.get(e)!;
      status = c.status;
      working = c.status === 'working';
      if (working) this.phase += f.simDt * c.power;
      const fi = Math.floor(this.phase * 14) % FAN_FRAMES;
      this.part!.texture = this.atlas.tex(`p_fan_${fi}`);
      this.part2!.texture = this.atlas.tex(`p_fan_${(fi + 3) % FAN_FRAMES}`);
    } else if (this.kind === 'lab') {
      working = w.research.active !== null;
      status = working ? 'working' : 'idle';
    } else if (this.kind === 'splitter') {
      const sp = w.splitters.get(e)!;
      if (sp.buf.length) {
        this.held!.texture = this.atlas.tex(`item_${sp.buf[0]}`);
        this.held!.visible = true;
      } else this.held!.visible = false;
    } else if (this.kind === 'generator') {
      const g = w.generators.get(e)!;
      status = g.status === 'idle' ? 'waiting' : g.status;
      working = g.status === 'working';
      const load = g.loadKW / BUILDING.generator.generator!.maxKW;
      if (working && Math.random() < f.simDt * (1 + 4 * load)) {
        const [ox, oy] = anchorOffset('generator', this.rot, 'smoke');
        f.particles.smoke(sx + ox, sy + oy, 0x6a6d72, 0.45, 3.2);
      }
    } else if (this.kind === 'terminal') {
      this.phase += f.dt;
      this.part!.texture = this.atlas.tex(`p_radar_${Math.floor(this.phase * 4) % RADAR_FRAMES}`);
      working = true;
    } else if (this.kind === 'inserter') {
      const ins = w.inserters.get(e)!;
      status = ins.status;
      const back = Math.atan2(-DY[ins.dir], -DX[ins.dir]);
      const a = back + ins.arm * Math.PI;
      const fi = ((Math.round((a / (Math.PI * 2)) * ARM_FRAMES) % ARM_FRAMES) + ARM_FRAMES) % ARM_FRAMES;
      this.part!.texture = this.atlas.tex(`p_arm_${fi}`);
      if (ins.held) {
        const [wx, wy, wz] = armWrist(a);
        this.held!.texture = this.atlas.tex(`item_${ins.held}`);
        this.held!.position.set(isoX(0.5 + wx, 0.5 + wy), isoY(0.5 + wx, 0.5 + wy) - wz * Z_PX + 2);
        this.held!.visible = true;
      } else this.held!.visible = false;
    } else if (this.kind === 'pipe') {
      // arms follow whatever fluid buildings are next to it
      const t = w.tf.get(e)!;
      let mask = 0;
      for (let d = 0; d < 4; d++) if (w.fluids.has(w.entityAt(t.x + DX[d], t.y + DY[d]))) mask |= 1 << d;
      if (mask !== this.pipeMask) {
        this.pipeMask = mask;
        this.base.texture = this.atlas.tex(`b_pipe_m${mask}_0`);
      }
      status = 'off';
    } else if (this.kind === 'observatory') {
      const st = Math.min(4, w.mega.stage);
      if (st !== this.pipeMask) {
        this.pipeMask = st;
        this.base.texture = this.atlas.tex(st ? `b_observatory_s${st}_${this.rot}` : `b_observatory_${this.rot}`);
      }
      status = st >= 4 ? 'working' : 'idle';
    } else if (this.kind === 'pump' || this.kind === 'pumpjack') {
      const fl = w.fluids.get(e)!;
      status = fl.status === 'idle' ? 'waiting' : fl.status;
      working = fl.status === 'working';
      if (this.kind === 'pumpjack') {
        if (working) this.phase += f.simDt;
        this.part!.texture = this.atlas.tex(`p_jack_${Math.floor(this.phase * 6) % JACK_FRAMES}`);
      }
    } else if (this.kind === 'tank') {
      status = 'off';
    } else if (this.kind === 'refinery') {
      const c = w.crafters.get(e)!;
      status = c.status;
      working = c.status === 'working';
      if (working && Math.random() < f.simDt * 2.4) {
        const [ox, oy] = anchorOffset('refinery', this.rot, 'smoke');
        f.particles.smoke(sx + ox, sy + oy, 0x8a8478, 0.45, 3);
      }
    } else if (this.kind === 'sensor') {
      const sn = w.sensors.get(e)!;
      status = !sn.item ? 'waiting' : sn.out ? 'working' : 'blocked';
      if (sn.item) {
        this.held!.texture = this.atlas.tex(`item_${sn.item}`);
        this.held!.visible = true;
      } else this.held!.visible = false;
    } else if (this.kind === 'storage') {
      const s = w.storages.get(e)!;
      const frac = storageUsedSlots(s) / BUILDING.storage.storage!.slots;
      this.gauge!.height = Math.max(0.5, frac * 44);
      this.gauge!.tint = frac > 0.9 ? 0xe5484d : 0x2ec4b6;
    }
    const lamp = LAMP[status] ?? 'off';
    if (this.lamp) this.lamp.texture = this.atlas.tex(`lamp_${lamp}`);
    for (const g of this.glows) {
      if (g.kind === 'lamp') {
        g.s.tint = LAMP_TINT[lamp];
        g.s.alpha = 0.25 + 0.75 * f.night;
      } else if (g.kind === 'mouth') {
        g.s.alpha = working ? (0.45 + 0.55 * f.night) * (0.85 + 0.15 * Math.sin(f.time * 13 + this.phase) * Math.sin(f.time * 7.3)) : 0;
      } else if (g.kind === 'beacon') {
        g.s.alpha = (Math.sin(f.time * 3.2) > 0.6 ? 1 : 0.1) * (0.4 + 0.6 * f.night);
      } else if (g.kind === 'window') {
        g.s.alpha = this.kind === 'assembler' || this.kind === 'lab' ? (working ? 0.25 + 0.65 * f.night : 0.1 * f.night) : 0.9 * f.night;
      }
    }
  }

  destroy(): void {
    for (const g of this.glows) g.s.destroy();
    this.root.destroy({ children: true });
  }
}

/** Footprint centre in world screen space (for effects). */
export function footprintCenter(world: World, e: Entity): [number, number] {
  const t = world.tf.get(e)!;
  const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  return [isoX(cx, cy), isoY(cx, cy) - elev(world.heightAt(t.x, t.y))];
}

