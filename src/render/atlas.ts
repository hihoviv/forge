import { CanvasSource, Rectangle, Texture } from 'pixi.js';

/**
 * Packs procedurally painted sprites into a few large canvas pages (shelf packing),
 * then exposes each region as a Pixi Texture sharing one GPU texture per page.
 * Fewer textures → far better sprite batching.
 */
export interface AtlasEntry {
  name: string;
  /** logical size */
  w: number;
  h: number;
  /** anchor in logical px from the top-left of the region */
  ax: number;
  ay: number;
}

interface Page {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  shelfH: number;
  entries: { e: AtlasEntry; x: number; y: number }[];
}

const PAGE = 2048;
const PAD = 2;

export class AtlasBuilder {
  private pages: Page[] = [];
  readonly textures = new Map<string, Texture>();
  readonly anchors = new Map<string, [number, number]>();
  constructor(readonly scale = 2) {}

  private newPage(): Page {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE;
    canvas.height = PAGE;
    const ctx = canvas.getContext('2d')!;
    const p: Page = { canvas, ctx, x: PAD, y: PAD, shelfH: 0, entries: [] };
    this.pages.push(p);
    return p;
  }

  /**
   * Reserve a region and paint into it. `draw` receives a context already transformed
   * so that (0,0) is the anchor point, in logical pixels.
   */
  add(name: string, w: number, h: number, ax: number, ay: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
    const pw = Math.ceil(w * this.scale), ph = Math.ceil(h * this.scale);
    if (pw + PAD * 2 > PAGE || ph + PAD * 2 > PAGE) throw new Error(`sprite ${name} too large`);
    let page = this.pages[this.pages.length - 1] ?? this.newPage();
    if (page.x + pw + PAD > PAGE) {
      page.x = PAD;
      page.y += page.shelfH + PAD;
      page.shelfH = 0;
    }
    if (page.y + ph + PAD > PAGE) page = this.newPage();
    const x = page.x, y = page.y;
    page.x += pw + PAD;
    page.shelfH = Math.max(page.shelfH, ph);
    const ctx = page.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, pw, ph);
    ctx.clip();
    ctx.setTransform(this.scale, 0, 0, this.scale, x + ax * this.scale, y + ay * this.scale);
    draw(ctx);
    ctx.restore();
    page.entries.push({ e: { name, w, h, ax, ay }, x, y });
  }

  build(): void {
    for (const p of this.pages) {
      const source = new CanvasSource({ resource: p.canvas, resolution: this.scale, autoGenerateMipmaps: true, scaleMode: 'linear' });
      for (const { e, x, y } of p.entries) {
        const tex = new Texture({ source, frame: new Rectangle(x / this.scale, y / this.scale, e.w, e.h), label: e.name });
        this.textures.set(e.name, tex);
        this.anchors.set(e.name, [e.ax / e.w, e.ay / e.h]);
      }
    }
  }

  get pageCount(): number {
    return this.pages.length;
  }

  tex(name: string): Texture {
    const t = this.textures.get(name);
    if (!t) throw new Error(`missing texture ${name}`);
    return t;
  }
  anchor(name: string): [number, number] {
    return this.anchors.get(name) ?? [0.5, 0.5];
  }
}
