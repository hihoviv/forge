import { Container, Text, TextStyle } from 'pixi.js';

const STYLE = new TextStyle({ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 15, fontWeight: '700', fill: 0x46d17d, stroke: { color: 0x0b0e11, width: 4 } });

interface Floater {
  t: Text;
  x: number;
  y: number;
  age: number;
}

/** Short-lived figures that rise from a spot in the world (income at terminals). Lives in camera space, drawn at constant screen size. */
export class Floaters {
  readonly root = new Container();
  private items: Floater[] = [];
  private readonly life = 1.8;

  spawn(text: string, x: number, y: number, color?: number): void {
    if (this.items.length > 40) return;
    const t = new Text({ text, style: color === undefined ? STYLE : STYLE.clone() });
    if (color !== undefined) t.style.fill = color;
    t.anchor.set(0.5, 1);
    this.root.addChild(t);
    this.items.push({ t, x, y, age: 0 });
  }

  update(dt: number, zoom: number): void {
    const s = 1 / Math.max(zoom, 0.35);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i];
      f.age += dt;
      if (f.age >= this.life) {
        f.t.destroy();
        this.items.splice(i, 1);
        continue;
      }
      const k = f.age / this.life;
      f.t.position.set(f.x, f.y - k * 34 * s);
      f.t.scale.set(s);
      f.t.alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    }
  }

  destroy(): void {
    for (const f of this.items) f.t.destroy();
    this.items = [];
  }
}
