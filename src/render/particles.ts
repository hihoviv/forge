import { Container, Sprite, type Texture } from 'pixi.js';

interface P {
  s: Sprite;
  vx: number;
  vy: number;
  life: number;
  max: number;
  grow: number;
  g: number;
  a0: number;
  fade: 'smoke' | 'spark';
}

/** Pooled sprite particles for smoke, steam, dust and sparks. Purely visual. */
export class Particles {
  private pool: Sprite[] = [];
  private live: P[] = [];
  readonly cap = 1400;

  constructor(private layer: Container, private puff: Texture, private spark: Texture) {}

  get count(): number {
    return this.live.length;
  }

  private take(tex: Texture): Sprite | null {
    if (this.live.length >= this.cap) return null;
    let s = this.pool.pop();
    if (!s) {
      s = new Sprite(tex);
      s.anchor.set(0.5);
      this.layer.addChild(s);
    }
    s.texture = tex;
    s.visible = true;
    return s;
  }

  smoke(x: number, y: number, tint = 0x8c8f94, size = 0.5, life = 3.2): void {
    const s = this.take(this.puff);
    if (!s) return;
    s.position.set(x + (Math.random() - 0.5) * 4, y);
    s.tint = tint;
    s.blendMode = 'normal';
    s.scale.set(size * (0.7 + Math.random() * 0.4));
    s.alpha = 0;
    this.live.push({ s, vx: 6 + Math.random() * 6, vy: -16 - Math.random() * 8, life: 0, max: life * (0.8 + Math.random() * 0.4), grow: 0.55, g: 0, a0: 0.55, fade: 'smoke' });
  }

  dust(x: number, y: number, n = 6, tint = 0xb7a58a): void {
    for (let i = 0; i < n; i++) {
      const s = this.take(this.puff);
      if (!s) return;
      const a = Math.random() * Math.PI * 2;
      s.position.set(x, y);
      s.tint = tint;
      s.blendMode = 'normal';
      s.scale.set(0.35 + Math.random() * 0.25);
      s.alpha = 0;
      this.live.push({ s, vx: Math.cos(a) * 30, vy: Math.sin(a) * 15 - 6, life: 0, max: 0.9 + Math.random() * 0.5, grow: 0.9, g: 0, a0: 0.6, fade: 'smoke' });
    }
  }

  sparks(x: number, y: number, n = 8): void {
    for (let i = 0; i < n; i++) {
      const s = this.take(this.spark);
      if (!s) return;
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
      const v = 40 + Math.random() * 70;
      s.position.set(x, y);
      s.tint = 0xffffff;
      s.blendMode = 'add';
      s.scale.set(0.6 + Math.random() * 0.6);
      s.alpha = 1;
      this.live.push({ s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.35 + Math.random() * 0.35, grow: 0, g: 220, a0: 1, fade: 'spark' });
    }
  }

  update(dt: number): void {
    const live = this.live;
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.life += dt;
      const t = p.life / p.max;
      if (t >= 1) {
        p.s.visible = false;
        this.pool.push(p.s);
        live[i] = live[live.length - 1];
        live.pop();
        continue;
      }
      p.vy += p.g * dt;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      if (p.grow) {
        const k = 1 + p.grow * dt;
        p.s.scale.x *= k;
        p.s.scale.y *= k;
      }
      p.s.alpha = p.fade === 'smoke' ? p.a0 * Math.min(1, t * 6) * (1 - t) : p.a0 * (1 - t);
    }
  }
}
