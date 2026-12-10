import { HALF_H, HALF_W } from './iso';

/** Smooth-follow camera. (x, y) is the world-space screen point at the viewport centre. */
export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  tx = 0;
  ty = 0;
  tzoom = 1;
  vw = 1;
  vh = 1;
  readonly minZoom = 0.3;
  readonly maxZoom = 2.4;

  constructor(private mapSize: number) {}

  centerOnTile(tx: number, ty: number, instant = false): void {
    this.tx = (tx - ty) * HALF_W;
    this.ty = (tx + ty) * HALF_H;
    if (instant) {
      this.x = this.tx;
      this.y = this.ty;
    }
  }

  pan(dxScreen: number, dyScreen: number): void {
    this.tx -= dxScreen / this.zoom;
    this.ty -= dyScreen / this.zoom;
    this.x -= dxScreen / this.zoom;
    this.y -= dyScreen / this.zoom;
    this.clamp();
  }

  /** zoom towards a screen point so the world point under the cursor stays put */
  zoomAt(factor: number, sx: number, sy: number): void {
    const before = this.screenToWorld(sx, sy, this.tzoom, this.tx, this.ty);
    this.tzoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.tzoom * factor));
    const after = this.screenToWorld(sx, sy, this.tzoom, this.tx, this.ty);
    this.tx += before[0] - after[0];
    this.ty += before[1] - after[1];
    this.clamp();
  }

  private clamp(): void {
    const ext = this.mapSize * HALF_W;
    this.tx = Math.max(-ext, Math.min(ext, this.tx));
    this.ty = Math.max(0, Math.min(this.mapSize * HALF_H * 2, this.ty));
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 14);
    // zoom interpolated in log space, then position (keeps zoom-to-cursor stable)
    this.zoom = Math.exp(Math.log(this.zoom) + (Math.log(this.tzoom) - Math.log(this.zoom)) * k);
    this.x += (this.tx - this.x) * k;
    this.y += (this.ty - this.y) * k;
  }

  screenToWorld(sx: number, sy: number, zoom = this.zoom, cx = this.x, cy = this.y): [number, number] {
    return [(sx - this.vw / 2) / zoom + cx, (sy - this.vh / 2) / zoom + cy];
  }
  worldToScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.x) * this.zoom + this.vw / 2, (wy - this.y) * this.zoom + this.vh / 2];
  }
  /** visible world-space rectangle with a margin */
  bounds(margin = 64): { x0: number; y0: number; x1: number; y1: number } {
    const hw = this.vw / 2 / this.zoom + margin, hh = this.vh / 2 / this.zoom + margin;
    return { x0: this.x - hw, y0: this.y - hh, x1: this.x + hw, y1: this.y + hh };
  }
}
