import type { Dir } from '../../core/types';
import { rotatePoint } from '../../sim/geometry';
import { HALF_H, HALF_W, Z_PX } from '../iso';
import { shade } from './color';

export type Pt = [number, number];
/** maps face coordinates (s along the face, t up the face) to screen */
export type FaceMap = (s: number, t: number) => Pt;
export type FaceDeco = (P: IsoPainter, F: FaceMap, worldDir: Dir) => void;

export interface BoxOpts {
  top?: string;
  /** stronger specular sheen */
  metal?: boolean;
  outline?: boolean;
  bevel?: boolean;
  /** decorations by WORLD direction of the face: 0 = right (+x) face, 1 = left (+y) face; 'top' */
  right?: (P: IsoPainter, F: FaceMap) => void;
  left?: (P: IsoPainter, F: FaceMap) => void;
  topDeco?: (P: IsoPainter, F: FaceMap) => void;
}

const SQ2 = Math.SQRT2;

/** Canvas2D helper that paints shaded isometric primitives. Coordinates are tile units. */
export class IsoPainter {
  constructor(public ctx: CanvasRenderingContext2D, public ox = 0, public oy = 0) {}

  p(x: number, y: number, z = 0): Pt {
    return [this.ox + (x - y) * HALF_W, this.oy + (x + y) * HALF_H - z * Z_PX];
  }

  path(pts: Pt[]): void {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
  }

  poly(pts: Pt[], fill: string | CanvasGradient | null, stroke?: string, lw = 1): void {
    this.path(pts);
    if (fill) {
      this.ctx.fillStyle = fill;
      this.ctx.fill();
    }
    if (stroke) {
      this.ctx.strokeStyle = stroke;
      this.ctx.lineWidth = lw;
      this.ctx.stroke();
    }
  }

  line(a: Pt, b: Pt, color: string, lw = 1): void {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.strokeStyle = color;
    c.lineWidth = lw;
    c.stroke();
  }

  grad(a: Pt, b: Pt, stops: [number, string][]): CanvasGradient {
    const g = this.ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
    for (const [o, c] of stops) g.addColorStop(o, c);
    return g;
  }

  faceLeft(x: number, y: number, z: number, w: number, d: number, h: number): FaceMap {
    return (s, t) => this.p(x + s * w, y + d, z + t * h);
  }
  faceRight(x: number, y: number, z: number, w: number, d: number, h: number): FaceMap {
    return (s, t) => this.p(x + w, y + d - s * d, z + t * h);
  }
  faceTop(x: number, y: number, z: number, w: number, d: number, h: number): FaceMap {
    return (s, t) => this.p(x + s * w, y + t * d, z + h);
  }

  quad(F: FaceMap, s0: number, t0: number, s1: number, t1: number): Pt[] {
    return [F(s0, t0), F(s1, t0), F(s1, t1), F(s0, t1)];
  }

  box(x: number, y: number, z: number, w: number, d: number, h: number, color: string, o: BoxOpts = {}): void {
    const top = o.top ?? color;
    const P = this.p.bind(this);
    // left (+y) face
    const L = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    this.poly(L, this.grad(L[3], L[0], [[0, shade(color, 0.86)], [1, shade(color, 0.68)]]));
    if (o.metal) this.poly(L, this.grad(L[0], L[1], [[0, 'rgba(255,255,255,0)'], [0.35, 'rgba(255,255,255,0.10)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.06)']]));
    // right (+x) face
    const R = [P(x + w, y + d, z), P(x + w, y, z), P(x + w, y, z + h), P(x + w, y + d, z + h)];
    this.poly(R, this.grad(R[3], R[0], [[0, shade(color, 0.64)], [1, shade(color, 0.48)]]));
    if (o.metal) this.poly(R, this.grad(R[0], R[1], [[0, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,0.07)'], [1, 'rgba(255,255,255,0)']]));
    // top
    const T = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    this.poly(T, this.grad(T[0], T[2], [[0, shade(top, 1.14)], [1, shade(top, 0.98)]]));
    if (o.left) o.left(this, this.faceLeft(x, y, z, w, d, h));
    if (o.right) o.right(this, this.faceRight(x, y, z, w, d, h));
    if (o.topDeco) o.topDeco(this, this.faceTop(x, y, z, w, d, h));
    if (o.bevel !== false) {
      const c = this.ctx;
      c.beginPath();
      c.moveTo(...T[3]);
      c.lineTo(...T[2]);
      c.lineTo(...T[1]);
      c.strokeStyle = 'rgba(255,255,255,0.28)';
      c.lineWidth = 0.8;
      c.stroke();
      this.line(T[2], P(x + w, y + d, z), 'rgba(255,255,255,0.10)', 0.6);
    }
    if (o.outline !== false) {
      this.poly([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z), P(x, y + d, z + h)], null, 'rgba(8,10,14,0.55)', 0.8);
    }
  }

  /** ground-plane ellipse radii for a circle of radius r tiles */
  er(r: number): [number, number] {
    return [r * HALF_W * SQ2, r * HALF_H * SQ2];
  }

  cyl(cx: number, cy: number, z: number, r: number, h: number, color: string, o: { cap?: string; metal?: boolean; bands?: [number, string][]; outline?: boolean } = {}): void {
    const c = this.ctx;
    const [rx, ry] = this.er(r);
    const [bx, by] = this.p(cx, cy, z);
    const [, ty] = this.p(cx, cy, z + h);
    const body = () => {
      c.beginPath();
      c.moveTo(bx - rx, ty);
      c.lineTo(bx - rx, by);
      c.ellipse(bx, by, rx, ry, 0, Math.PI, 0, true);
      c.lineTo(bx + rx, ty);
      c.ellipse(bx, ty, rx, ry, 0, 0, Math.PI, true);
      c.closePath();
    };
    body();
    const g = c.createLinearGradient(bx - rx, 0, bx + rx, 0);
    if (o.metal) {
      g.addColorStop(0, shade(color, 0.7));
      g.addColorStop(0.22, shade(color, 1.25));
      g.addColorStop(0.42, shade(color, 0.92));
      g.addColorStop(0.8, shade(color, 0.55));
      g.addColorStop(1, shade(color, 0.42));
    } else {
      g.addColorStop(0, shade(color, 0.82));
      g.addColorStop(0.3, shade(color, 1.05));
      g.addColorStop(1, shade(color, 0.5));
    }
    c.fillStyle = g;
    c.fill();
    for (const [t, bc] of o.bands ?? []) {
      const [, yy] = this.p(cx, cy, z + t * h);
      c.save();
      body();
      c.clip();
      c.beginPath();
      c.ellipse(bx, yy, rx, ry, 0, 0, Math.PI, false);
      c.strokeStyle = bc;
      c.lineWidth = 2.2;
      c.stroke();
      c.restore();
    }
    if (o.outline !== false) {
      body();
      c.strokeStyle = 'rgba(8,10,14,0.55)';
      c.lineWidth = 0.8;
      c.stroke();
    }
    // cap
    c.beginPath();
    c.ellipse(bx, ty, rx, ry, 0, 0, Math.PI * 2);
    const cg = c.createLinearGradient(bx - rx, ty - ry, bx + rx, ty + ry);
    const cap = o.cap ?? color;
    cg.addColorStop(0, shade(cap, 1.2));
    cg.addColorStop(1, shade(cap, 0.85));
    c.fillStyle = cg;
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.22)';
    c.lineWidth = 0.7;
    c.stroke();
  }

  ellipseAt(cx: number, cy: number, z: number, r: number, fill: string | CanvasGradient, stroke?: string): void {
    const [rx, ry] = this.er(r);
    const [x, y] = this.p(cx, cy, z);
    const c = this.ctx;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 0.8;
      c.stroke();
    }
  }

  // ------------------------------------------------------------------ face decorations
  panel(F: FaceMap, s0: number, t0: number, s1: number, t1: number, fill: string, border = 'rgba(0,0,0,0.35)'): void {
    this.poly(this.quad(F, s0, t0, s1, t1), fill, border, 0.7);
  }

  vents(F: FaceMap, s0: number, s1: number, t0: number, t1: number, n: number, color = 'rgba(10,12,16,0.65)'): void {
    for (let i = 0; i < n; i++) {
      const t = t0 + ((t1 - t0) * (i + 0.5)) / n;
      this.line(F(s0, t), F(s1, t), color, 1.1);
      this.line(F(s0, t - 0.012), F(s1, t - 0.012), 'rgba(255,255,255,0.10)', 0.5);
    }
  }

  stripes(F: FaceMap, s0: number, t0: number, s1: number, t1: number, a = '#f2c14e', b = '#1b1d21', n = 8): void {
    const c = this.ctx;
    c.save();
    this.path(this.quad(F, s0, t0, s1, t1));
    c.clip();
    this.poly(this.quad(F, s0, t0, s1, t1), b);
    const span = s1 - s0;
    for (let i = -2; i < n + 2; i += 1) {
      const sa = s0 + (span * i) / n;
      const sb = sa + span / n / 2;
      this.poly([F(sa, t0), F(sb, t0), F(sb + span / n, t1), F(sa + span / n, t1)], a);
    }
    c.restore();
  }

  rivets(F: FaceMap, s0: number, s1: number, t: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const [x, y] = F(s0 + ((s1 - s0) * (i + 0.5)) / n, t);
      this.ctx.fillStyle = 'rgba(255,255,255,0.35)';
      this.ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      this.ctx.fillStyle = 'rgba(0,0,0,0.4)';
      this.ctx.fillRect(x - 0.2, y + 0.3, 1.0, 0.6);
    }
  }

  lamp(at: Pt, color: string, r = 2.2): void {
    const c = this.ctx;
    const g = c.createRadialGradient(at[0], at[1], 0, at[0], at[1], r * 2.6);
    g.addColorStop(0, color);
    g.addColorStop(0.35, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(at[0], at[1], r * 2.6, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath();
    c.arc(at[0] - r * 0.25, at[1] - r * 0.3, r * 0.4, 0, Math.PI * 2);
    c.fill();
  }
}

// --------------------------------------------------------------------- scene composition

interface Prim {
  layer: number;
  key: number;
  tag?: string;
  fn: (P: IsoPainter) => void;
}

/** Local face decoration, keyed by LOCAL direction (0 = front). Drawn only when that face is visible. */
export interface LocalDecos {
  front?: FaceDeco;
  right?: FaceDeco; // local +v side (S in rotation 0)
  back?: FaceDeco;
  left?: FaceDeco; // local -v side
  top?: (P: IsoPainter, F: FaceMap) => void;
}

/**
 * Composes a building from primitives authored in the building's LOCAL frame
 * (u along the facing direction, v across), then paints them rotated and depth-sorted.
 */
export class Scene {
  prims: Prim[] = [];
  constructor(readonly w: number, readonly h: number, readonly rot: Dir) {}

  /** local point → footprint-relative world point */
  pt(u: number, v: number): [number, number] {
    return rotatePoint(this.w, this.h, this.rot, u, v);
  }

  wbox(u: number, v: number, du: number, dv: number): [number, number, number, number] {
    const [ax, ay] = this.pt(u, v);
    const [bx, by] = this.pt(u + du, v + dv);
    const x = Math.min(ax, bx), y = Math.min(ay, by);
    return [x, y, Math.abs(bx - ax), Math.abs(by - ay)];
  }

  add(layer: number, key: number, fn: (P: IsoPainter) => void, tag?: string): void {
    this.prims.push({ layer, key, fn, tag });
  }

  box(u: number, v: number, z: number, du: number, dv: number, h: number, color: string, o: Omit<BoxOpts, 'left' | 'right' | 'topDeco'> & { deco?: LocalDecos; layer?: number; tag?: string } = {}): void {
    const [x, y, w, d] = this.wbox(u, v, du, dv);
    const decos = o.deco ?? {};
    const byWorld: (FaceDeco | undefined)[] = [];
    const local: [Dir, FaceDeco | undefined][] = [
      [0, decos.front],
      [1, decos.right],
      [2, decos.back],
      [3, decos.left],
    ];
    for (const [ld, fd] of local) byWorld[(ld + this.rot) & 3] = fd;
    const opts: BoxOpts = { ...o };
    if (byWorld[0]) opts.right = (P, F) => byWorld[0]!(P, F, 0);
    if (byWorld[1]) opts.left = (P, F) => byWorld[1]!(P, F, 1);
    if (decos.top) opts.topDeco = decos.top;
    this.add(o.layer ?? z, x + w / 2 + y + d / 2, (P) => P.box(x, y, z, w, d, h, color, opts), o.tag);
  }

  cyl(u: number, v: number, z: number, r: number, h: number, color: string, o: Parameters<IsoPainter['cyl']>[6] & { layer?: number; tag?: string } = {}): void {
    const [x, y] = this.pt(u, v);
    this.add(o.layer ?? z, x + y, (P) => P.cyl(x, y, z, r, h, color, o), o.tag);
  }

  paint(P: IsoPainter, filter?: (tag: string | undefined) => boolean): void {
    const list = filter ? this.prims.filter((p) => filter(p.tag)) : this.prims;
    list.sort((a, b) => a.layer - b.layer || a.key - b.key);
    for (const p of list) p.fn(P);
  }
}
