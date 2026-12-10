import type { Dir } from '../../core/types';
import { BUILDING } from '../../data/buildings';
import { footprint, rotatePoint } from '../../sim/geometry';
import type { AtlasBuilder } from '../atlas';
import { HALF_H, HALF_W, Z_PX } from '../iso';
import { PAL, shade } from './color';
import { IsoPainter, Scene, type FaceDeco } from './painter';

/** Per-building visual metadata used by the renderer. */
export interface BuildingArt {
  /** max height in world units (sprite bounds + shadow casting) */
  maxZ: number;
  /** height used for dynamic shadows */
  shadowH: number;
  /** local (u,v,z) anchor points for animated parts */
  anchors: Record<string, [number, number, number]>;
  hasFront: boolean;
  /** footprint/ports come from this building id (for visual variants) */
  defKind?: string;
}

const PAD = 6;

// ---------------------------------------------------------------- decorations
const portDeco =
  (kind: 'in' | 'out'): FaceDeco =>
  (P, F) => {
    const rim = kind === 'in' ? PAL.orange : PAL.teal;
    P.panel(F, 0.12, 0.14, 0.88, 0.86, '#0c0f13', rim);
    P.poly(P.quad(F, 0.12, 0.14, 0.88, 0.86), null, rim, 1.6);
    // chevron
    const [a, b, c] = kind === 'in' ? [F(0.38, 0.62), F(0.5, 0.38), F(0.62, 0.62)] : [F(0.38, 0.38), F(0.5, 0.62), F(0.62, 0.38)];
    P.line(a, b, rim, 1.4);
    P.line(b, c, rim, 1.4);
  };

const hazardBand: FaceDeco = (P, F) => P.stripes(F, 0, 0.15, 1, 0.85, PAL.yellow, '#1b1d21', 10);

function collar(s: Scene, px: number, py: number, dir: Dir, kind: 'in' | 'out', z0 = 0.12): void {
  const depth = 0.34, span = 0.62, h = 0.5;
  let u = 0, v = 0, du = 0, dv = 0;
  if (dir === 0) { u = px + 1 - depth + 0.04; v = py + (1 - span) / 2; du = depth; dv = span; }
  else if (dir === 2) { u = px - 0.04; v = py + (1 - span) / 2; du = depth; dv = span; }
  else if (dir === 1) { u = px + (1 - span) / 2; v = py + 1 - depth + 0.04; du = span; dv = depth; }
  else { u = px + (1 - span) / 2; v = py - 0.04; du = span; dv = depth; }
  const deco: Record<string, FaceDeco> = {};
  deco[['front', 'right', 'back', 'left'][dir]] = portDeco(kind);
  s.box(u, v, z0, du, dv, h, PAL.steelDark, { metal: true, deco, layer: z0 + 0.01 });
}

function slab(s: Scene, w: number, h: number, color: string, height: number, stripes = false): void {
  const deco = stripes ? { front: hazardBand, right: hazardBand, back: hazardBand, left: hazardBand } : undefined;
  s.box(0.04, 0.04, 0, w - 0.08, h - 0.08, height, color, { deco, layer: -1 });
}

function ports(s: Scene, kind: string): void {
  const def = BUILDING[kind];
  for (const p of def.inputs) collar(s, p.x, p.y, p.dir, 'in');
  for (const p of def.outputs) collar(s, p.x, p.y, p.dir, 'out');
}

// ---------------------------------------------------------------- buildings

function drill(s: Scene): void {
  slab(s, 3, 3, PAL.concrete, 0.16, true);
  const housingDeco: FaceDeco = (P, F) => {
    P.panel(F, 0.08, 0.18, 0.42, 0.82, shade(PAL.steel, 0.9));
    P.vents(F, 0.55, 0.92, 0.25, 0.75, 5);
    P.rivets(F, 0.05, 0.95, 0.92, 9);
  };
  s.box(0.32, 0.32, 0.16, 2.36, 2.36, 0.78, PAL.steel, { metal: true, deco: { front: housingDeco, right: housingDeco, back: housingDeco, left: housingDeco } });
  // orange accent rim on the housing roof
  s.box(0.4, 0.4, 0.94, 2.2, 2.2, 0.06, PAL.orange, { layer: 0.94 });
  // engine block + exhaust at the back
  s.box(0.5, 0.45, 1.0, 0.6, 0.85, 0.42, PAL.steelDark, { metal: true, deco: { back: (P, F) => P.vents(F, 0.15, 0.85, 0.2, 0.8, 4), left: (P, F) => P.vents(F, 0.15, 0.85, 0.2, 0.8, 4) } });
  s.cyl(0.78, 2.3, 1.0, 0.16, 0.9, PAL.steelDark, { metal: true, bands: [[0.85, PAL.orange]] });
  // derrick: four posts + rings (front posts tagged so the auger can sit between them)
  const posts: [number, number][] = [[1.06, 1.06], [1.84, 1.06], [1.06, 1.84], [1.84, 1.84]];
  for (const [u, v] of posts) {
    const [x, y] = s.pt(u + 0.05, v + 0.05);
    const [cx, cy] = s.pt(1.5, 1.5);
    const front = x + y > cx + cy + 0.1;
    s.box(u, v, 1.0, 0.1, 0.1, 1.45, PAL.yellow, { tag: front ? 'front' : undefined, layer: 1.0, bevel: false });
  }
  for (const z of [1.55, 2.25]) {
    for (const [u, v, du, dv] of [[1.06, 1.06, 0.88, 0.07], [1.06, 1.87, 0.88, 0.07], [1.06, 1.06, 0.07, 0.88], [1.87, 1.06, 0.07, 0.88]] as const) {
      const [x, y] = s.pt(u + du / 2, v + dv / 2);
      const [cx, cy] = s.pt(1.5, 1.5);
      s.box(u, v, z, du, dv, 0.07, shade(PAL.yellow, 0.85), { tag: x + y > cx + cy + 0.05 ? 'front' : undefined, layer: z, bevel: false, outline: false });
    }
  }
  // gearbox head
  s.box(1.12, 1.12, 2.45, 0.76, 0.76, 0.3, PAL.steelDark, { metal: true, layer: 2.45, tag: 'front', deco: { front: (P, F) => P.panel(F, 0.2, 0.25, 0.8, 0.75, PAL.orange) } });
  s.cyl(1.5, 1.5, 2.75, 0.18, 0.18, PAL.chrome, { metal: true, layer: 2.75, tag: 'front' });
  ports(s, 'drill');
}

function furnace(s: Scene): void {
  slab(s, 2, 3, '#5d5650', 0.14);
  const brickDeco: FaceDeco = (P, F) => {
    // refractory brick courses
    for (let t = 0.12; t < 0.95; t += 0.14) P.line(F(0.02, t), F(0.98, t), 'rgba(0,0,0,0.22)', 0.6);
    for (let i = 0; i < 9; i++) {
      const row = Math.floor(i / 3);
      P.line(F(0.12 + (i % 3) * 0.33 + (row % 2) * 0.16, 0.12 + row * 0.28), F(0.12 + (i % 3) * 0.33 + (row % 2) * 0.16, 0.26 + row * 0.28), 'rgba(0,0,0,0.18)', 0.6);
    }
  };
  const mouth: FaceDeco = (P, F) => {
    brickDeco(P, F, 0);
    P.panel(F, 0.3, 0.12, 0.7, 0.58, '#1a0c06', PAL.steelDark);
    P.poly(P.quad(F, 0.34, 0.16, 0.66, 0.5), P.grad(F(0.5, 0.5), F(0.5, 0.16), [[0, '#ffb347'], [0.6, '#ff6a1a'], [1, '#7a1d05']]));
  };
  s.box(0.22, 0.28, 0.14, 1.5, 2.44, 1.05, PAL.brick, { deco: { front: mouth, right: brickDeco, left: brickDeco, back: brickDeco } });
  // steel banding
  for (const z of [0.36, 0.86]) s.box(0.19, 0.25, z, 1.56, 2.5, 0.08, PAL.steelDark, { layer: z, metal: true, bevel: false });
  // roof hood
  s.box(0.32, 0.4, 1.19, 1.3, 2.2, 0.2, PAL.steel, { metal: true, layer: 1.19 });
  // feed hopper at the back
  s.box(0.08, 0.7, 0.6, 0.5, 1.6, 0.5, PAL.steelLight, { metal: true, layer: 0.6, deco: { back: (P, F) => P.stripes(F, 0, 0.6, 1, 0.9, PAL.orange, '#22262b', 8) } });
  // chimney
  s.cyl(0.75, 0.75, 1.39, 0.24, 1.75, PAL.steelDark, { metal: true, bands: [[0.25, shade(PAL.steelDark, 0.6)], [0.88, PAL.orange]], cap: '#111', layer: 1.39 });
  // heat pipe
  s.cyl(1.2, 2.15, 1.39, 0.14, 0.45, PAL.rust, { metal: true, layer: 1.39 });
  ports(s, 'furnace');
}

function press(s: Scene): void {
  slab(s, 2, 3, PAL.steelDark, 0.14, true);
  s.box(0.2, 0.3, 0.14, 1.6, 2.4, 0.42, PAL.steel, { metal: true, deco: { front: (P, F) => { P.vents(F, 0.1, 0.9, 0.25, 0.75, 3); P.rivets(F, 0.05, 0.95, 0.88, 8); }, right: (P, F) => P.vents(F, 0.1, 0.9, 0.3, 0.7, 2), left: (P, F) => P.vents(F, 0.1, 0.9, 0.3, 0.7, 2) } });
  // die (anvil) plate
  s.box(0.55, 0.95, 0.56, 0.9, 1.1, 0.1, PAL.chrome, { metal: true, layer: 0.56 });
  // two columns either side of the die
  const [cx, cy] = s.pt(1, 1.5);
  for (const v of [0.35, 2.3]) {
    const [x, y] = s.pt(1, v + 0.17);
    s.box(0.65, v, 0.56, 0.7, 0.35, 1.7, PAL.orange, { tag: x + y > cx + cy ? 'front' : undefined, layer: 0.56, deco: { front: (P, F) => { P.panel(F, 0.2, 0.08, 0.8, 0.5, shade(PAL.orange, 0.8)); P.rivets(F, 0.1, 0.9, 0.95, 4); } } });
  }
  // crown beam
  s.box(0.55, 0.3, 2.26, 0.9, 2.4, 0.36, PAL.orange, { layer: 2.26, tag: 'front', deco: { front: (P, F) => P.stripes(F, 0, 0.2, 1, 0.8, PAL.yellow, '#1b1d21', 12) } });
  // hydraulic cylinder on the crown
  s.cyl(1, 1.5, 2.62, 0.3, 0.42, PAL.steelDark, { metal: true, bands: [[0.5, PAL.chrome]], layer: 2.62, tag: 'front' });
  s.cyl(1, 1.5, 3.04, 0.12, 0.12, PAL.chrome, { metal: true, layer: 3.04, tag: 'front' });
  // accumulator tank at the back
  s.cyl(0.32, 0.55, 0.56, 0.14, 0.9, PAL.teal, { metal: true, layer: 0.56 });
  ports(s, 'press');
}

function storage(s: Scene): void {
  slab(s, 2, 2, PAL.concrete, 0.12);
  // four legs
  for (const [u, v] of [[0.35, 0.35], [1.55, 0.35], [0.35, 1.55], [1.55, 1.55]] as const) s.box(u, v, 0.12, 0.1, 0.1, 0.55, PAL.steelDark, { layer: 0.12, bevel: false });
  s.cyl(1, 1, 0.5, 0.82, 2.05, '#a9b3bb', { metal: true, bands: [[0.08, '#6d7780'], [0.36, '#6d7780'], [0.64, '#6d7780'], [0.92, PAL.teal]], cap: '#c7d0d7', layer: 0.5 });
  // conical roof
  s.add(2.56, 4, (P) => {
    const [x, y] = s.pt(1, 1);
    const [bx, by] = P.p(x, y, 2.55);
    const [, ty] = P.p(x, y, 3.0);
    const [rx, ry] = P.er(0.84);
    const c = P.ctx;
    c.beginPath();
    c.moveTo(bx - rx, by);
    c.ellipse(bx, by, rx, ry, 0, Math.PI, 0, true);
    c.lineTo(bx, ty);
    c.closePath();
    const g = c.createLinearGradient(bx - rx, 0, bx + rx, 0);
    g.addColorStop(0, '#9aa5ae');
    g.addColorStop(0.3, '#e3e9ee');
    g.addColorStop(1, '#5d666e');
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = 'rgba(8,10,14,0.5)';
    c.lineWidth = 0.8;
    c.stroke();
    // ladder
    const [lx0, ly0] = P.p(x + 0.55, y + 0.62, 0.55);
    const [, ly1] = P.p(x + 0.55, y + 0.62, 2.5);
    c.strokeStyle = 'rgba(40,44,50,0.9)';
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(lx0 - 2, ly0);
    c.lineTo(lx0 - 2, ly1);
    c.moveTo(lx0 + 2, ly0);
    c.lineTo(lx0 + 2, ly1);
    for (let yy = ly1; yy < ly0; yy += 3) {
      c.moveTo(lx0 - 2, yy);
      c.lineTo(lx0 + 2, yy);
    }
    c.stroke();
  });
  // inlet chutes on all sides
  for (const [u, v, du, dv] of [[0.85, 0.06, 0.3, 0.3], [0.85, 1.64, 0.3, 0.3], [0.06, 0.85, 0.3, 0.3], [1.64, 0.85, 0.3, 0.3]] as const)
    s.box(u, v, 0.12, du, dv, 0.32, PAL.steelDark, { layer: 0.12, metal: true, top: PAL.teal });
}

function terminal(s: Scene): void {
  slab(s, 3, 3, '#4b4f55', 0.14, false);
  // painted bay lines
  s.add(0.141, 0, (P) => {
    for (const k of [0.9, 2.1]) {
      const [ax, ay] = s.pt(k, 0.2);
      const [bx, by] = s.pt(k, 2.8);
      P.line(P.p(ax, ay, 0.141), P.p(bx, by, 0.141), 'rgba(242,193,78,0.7)', 1);
    }
  });
  // shipping containers
  const cont = (u: number, v: number, z: number, color: string, du = 1.0, dv = 0.42) => {
    const ribs: FaceDeco = (P, F) => {
      for (let i = 1; i < 10; i++) P.line(F(i / 10, 0.05), F(i / 10, 0.95), 'rgba(0,0,0,0.25)', 0.6);
    };
    s.box(u, v, z, du, dv, 0.42, color, { deco: { front: ribs, back: ribs, left: ribs, right: ribs }, layer: z });
  };
  cont(0.25, 0.25, 0.14, '#c8553d');
  cont(0.25, 0.7, 0.14, PAL.teal);
  cont(0.25, 0.25, 0.56, '#2f6fa3');
  cont(0.25, 1.15, 0.14, '#d9a441');
  cont(1.45, 0.25, 0.14, '#7f8a96');
  cont(1.45, 0.25, 0.56, '#c8553d');
  // office cabin with lit windows
  const win: FaceDeco = (P, F) => {
    for (let i = 0; i < 3; i++) P.panel(F, 0.1 + i * 0.3, 0.45, 0.32 + i * 0.3, 0.82, '#ffd27a', '#2b2b2b');
  };
  s.box(1.75, 1.6, 0.14, 1.05, 1.15, 0.72, '#d9dee3', { deco: { front: win, right: win, left: win, back: win } });
  s.box(1.7, 1.55, 0.86, 1.15, 1.25, 0.08, PAL.steelDark, { layer: 0.86 });
  // gantry crane
  for (const v of [0.12, 2.72]) s.box(2.55, v, 0.14, 0.16, 0.16, 1.85, PAL.yellow, { layer: 0.14, bevel: false });
  s.box(2.5, 0.08, 1.99, 0.26, 2.84, 0.2, PAL.yellow, { layer: 1.99, deco: { front: (P, F) => P.stripes(F, 0, 0.15, 1, 0.85, PAL.yellow, '#1b1d21', 14) } });
  s.box(2.44, 1.2, 1.7, 0.38, 0.4, 0.29, PAL.steelDark, { layer: 1.7 });
  // radio mast
  s.box(2.15, 2.15, 0.94, 0.08, 0.08, 1.2, PAL.steelLight, { layer: 0.94, bevel: false });
}


function assembler(s: Scene): void {
  slab(s, 3, 3, PAL.concreteDark, 0.14, true);
  const glazing: FaceDeco = (P, F) => {
    P.panel(F, 0.06, 0.12, 0.94, 0.3, shade(PAL.steel, 0.85));
    for (let i = 0; i < 4; i++) P.panel(F, 0.1 + i * 0.21, 0.42, 0.27 + i * 0.21, 0.82, '#1d4a52', '#14181d');
    P.rivets(F, 0.05, 0.95, 0.94, 10);
  };
  s.box(0.3, 0.3, 0.14, 2.4, 2.4, 1.15, '#c9ced3', { deco: { front: glazing, right: glazing, left: glazing, back: glazing } });
  // sawtooth roof
  for (let i = 0; i < 3; i++) {
    const u = 0.38 + i * 0.76;
    s.box(u, 0.38, 1.29, 0.7, 2.24, 0.12, PAL.steel, { metal: true, layer: 1.29 });
    s.box(u + 0.48, 0.42, 1.41, 0.16, 2.16, 0.24, PAL.teal, { layer: 1.41, top: shade(PAL.teal, 1.25), bevel: false });
  }
  // fan housings (the spinning blades are an animated part)
  for (const v of [0.85, 2.15]) s.cyl(0.9, v, 1.41, 0.3, 0.16, PAL.steelDark, { metal: true, cap: '#0f1216', layer: 1.41 });
  // power conduit
  s.box(2.55, 0.35, 0.14, 0.14, 0.14, 1.32, PAL.yellow, { layer: 0.14, bevel: false });
  s.box(2.42, 0.32, 1.38, 0.3, 0.2, 0.14, PAL.steelDark, { layer: 1.38 });
  ports(s, 'assembler');
}

function generator(s: Scene): void {
  slab(s, 2, 2, PAL.concrete, 0.12, true);
  const finDeco: FaceDeco = (P, F) => {
    P.vents(F, 0.08, 0.92, 0.18, 0.62, 7);
    P.panel(F, 0.62, 0.7, 0.92, 0.9, '#1a0c06', PAL.steelDark);
  };
  const fireDeco: FaceDeco = (P, F) => {
    P.vents(F, 0.08, 0.5, 0.18, 0.62, 4);
    P.panel(F, 0.58, 0.3, 0.92, 0.82, '#1a0c06', PAL.steelDark);
    P.poly(P.quad(F, 0.62, 0.36, 0.88, 0.76), P.grad(F(0.75, 0.76), F(0.75, 0.36), [[0, '#ffb347'], [0.6, '#ff6a1a'], [1, '#7a1d05']]));
  };
  // boiler house
  s.box(0.2, 0.2, 0.12, 1.25, 1.6, 0.95, '#3c434c', { metal: true, deco: { front: fireDeco, right: finDeco, left: finDeco, back: finDeco } });
  s.box(0.16, 0.16, 1.07, 1.33, 1.68, 0.08, PAL.orange, { layer: 1.07 });
  // turbine drum and alternator (front-right)
  s.cyl(1.68, 0.62, 0.12, 0.26, 0.72, PAL.steelLight, { metal: true, bands: [[0.3, PAL.steelDark], [0.7, PAL.steelDark]], cap: PAL.chrome, layer: 0.12 });
  s.box(1.48, 1.12, 0.12, 0.42, 0.62, 0.55, PAL.teal, { metal: true, layer: 0.12, deco: { front: (P, F) => P.vents(F, 0.15, 0.85, 0.2, 0.8, 4) } });
  // insulators on the alternator roof
  for (const v of [1.2, 1.42, 1.64]) s.cyl(1.69, v, 0.67, 0.05, 0.2, '#e7e1d4', { cap: '#f7f2e8', layer: 0.67 });
  // chimney
  s.cyl(0.6, 0.6, 1.15, 0.2, 1.5, PAL.steelDark, { metal: true, bands: [[0.2, shade(PAL.steelDark, 0.6)], [0.85, PAL.orange]], cap: '#111', layer: 1.15 });
  // coal hopper
  s.box(0.95, 0.35, 1.15, 0.4, 0.55, 0.3, PAL.steel, { metal: true, layer: 1.15, top: '#1e1f22' });
}

function pole(s: Scene): void {
  s.box(0.32, 0.32, 0, 0.36, 0.36, 0.1, PAL.concreteDark, { bevel: false });
  // lattice mast
  s.box(0.44, 0.44, 0.1, 0.12, 0.12, 2.35, '#6a5038', { bevel: false });
  s.box(0.46, 0.2, 2.18, 0.08, 0.6, 0.08, '#5a4430', { layer: 2.18, bevel: false });
  for (const v of [0.24, 0.68]) s.cyl(0.5, v + 0.04, 2.26, 0.04, 0.12, '#e7e1d4', { cap: '#f7f2e8', layer: 2.26 });
  s.box(0.43, 0.43, 2.45, 0.14, 0.14, 0.05, PAL.teal, { layer: 2.45, bevel: false });
}

// ---------------------------------------------------------------- fluids
const PIPE = '#8a96a3';
/** Pipe with arms toward connected neighbours. mask bits: 1 = E, 2 = S, 4 = W, 8 = N (world directions, rotation 0). */
function pipePiece(s: Scene, mask: number): void {
  const z = 0.12, d = 0.2;
  const arm = (u0: number, v0: number, du: number, dv: number) => s.box(u0, v0, z, du, dv, d, PIPE, { metal: true, top: shade(PIPE, 1.2), layer: z, bevel: false });
  if (mask & 8) arm(0.4, 0, 0.2, 0.42);
  if (mask & 4) arm(0, 0.4, 0.42, 0.2);
  if (mask & 1) arm(0.58, 0.4, 0.42, 0.2);
  if (mask & 2) arm(0.4, 0.58, 0.2, 0.42);
  // support saddle + flanged joint
  s.box(0.38, 0.38, 0, 0.24, 0.24, z, PAL.concreteDark, { bevel: false });
  s.cyl(0.5, 0.5, z - 0.02, 0.16, mask === 0 || (mask !== 5 && mask !== 10) ? 0.3 : 0.24, shade(PIPE, 0.9), { metal: true, cap: shade(PIPE, 1.3), layer: z + 0.01 });
}

function pump(s: Scene): void {
  s.box(0.08, 0.08, 0, 0.84, 0.84, 0.1, PAL.concreteDark, { bevel: false });
  s.box(0.16, 0.2, 0.1, 0.5, 0.6, 0.42, '#3b6ea5', { metal: true, top: '#4f86c0', layer: 0.1 });
  s.cyl(0.72, 0.5, 0.1, 0.17, 0.55, PAL.steel, { metal: true, cap: PAL.steelDark, layer: 0.1 });
  s.box(0.24, 0.3, 0.52, 0.3, 0.38, 0.16, PAL.yellow, { layer: 0.52, bevel: false });
}

function pumpjackBase(s: Scene): void {
  slab(s, 2, 2, PAL.concreteDark, 0.1);
  // wellhead
  s.cyl(1.55, 1, 0.1, 0.12, 0.35, PAL.steelDark, { metal: true, layer: 0.1 });
  // gearbox + motor at the back
  s.box(0.2, 0.7, 0.1, 0.45, 0.6, 0.36, '#3a4048', { metal: true, layer: 0.1 });
  s.box(0.22, 0.78, 0.46, 0.2, 0.44, 0.12, PAL.orange, { layer: 0.46, bevel: false });
  // samson post (A-frame)
  s.box(0.92, 0.72, 0.1, 0.12, 0.1, 0.95, PAL.yellow, { layer: 0.1, bevel: false });
  s.box(0.92, 1.18, 0.1, 0.12, 0.1, 0.95, PAL.yellow, { layer: 0.1, bevel: false });
}

function tank(s: Scene): void {
  slab(s, 2, 2, PAL.concrete, 0.1);
  s.cyl(1, 1, 0.1, 0.85, 1.05, '#c9cfd6', { metal: true, cap: '#dfe4ea', bands: [[0.25, '#aeb6bf'], [0.7, '#aeb6bf']], layer: 0.1 });
  s.cyl(1, 1, 1.15, 0.2, 0.08, PAL.steelDark, { metal: true, layer: 1.15 });
}

function refinery(s: Scene): void {
  slab(s, 3, 3, PAL.concreteDark, 0.14, true);
  // process block
  const vents: FaceDeco = (P, F) => {
    P.vents(F, 0.1, 0.9, 0.2, 0.7, 6);
  };
  s.box(0.25, 1.5, 0.14, 1.35, 1.25, 0.75, '#b9bfc6', { metal: true, deco: { front: vents, right: vents }, layer: 0.14 });
  // distillation columns
  s.cyl(0.75, 0.75, 0.14, 0.32, 2.1, '#d7dde3', { metal: true, cap: PAL.steel, bands: [[0.4, PAL.orange], [1.2, PAL.orange], [1.8, '#9aa3ad']], layer: 0.14 });
  s.cyl(1.7, 0.6, 0.14, 0.24, 1.6, '#d7dde3', { metal: true, cap: PAL.steel, bands: [[0.5, PAL.orange], [1.1, '#9aa3ad']], layer: 0.14 });
  // flare stack
  s.cyl(2.5, 0.5, 0.14, 0.09, 2.3, PAL.steelDark, { metal: true, layer: 0.14 });
  // pipework racks
  s.box(1.0, 0.65, 1.1, 0.55, 0.08, 0.08, PIPE, { layer: 1.1, bevel: false });
  s.box(1.75, 1.0, 0.6, 0.08, 0.6, 0.08, PIPE, { layer: 0.6, bevel: false });
  s.box(2.1, 1.7, 0.14, 0.6, 0.9, 0.5, '#3b6ea5', { metal: true, layer: 0.14 });
  ports(s, 'refinery');
}

function sensor(s: Scene): void {
  s.box(0.16, 0.16, 0, 0.68, 0.68, 0.08, PAL.concreteDark, { bevel: false });
  // probe reaching back toward the watched building
  s.box(0.02, 0.44, 0.18, 0.3, 0.12, 0.08, PAL.orange, { layer: 0.18, bevel: false });
  // control cabinet with a small display panel
  const screen: FaceDeco = (P, F) => P.panel(F, 0.18, 0.3, 0.82, 0.75, '#0d2a2a', PAL.teal);
  s.box(0.3, 0.26, 0.08, 0.44, 0.48, 0.5, PAL.steel, { metal: true, deco: { front: screen }, top: '#3a424c', layer: 0.08 });
  // antenna mast
  s.box(0.6, 0.3, 0.58, 0.05, 0.05, 0.38, '#9aa3ad', { layer: 0.58, bevel: false });
}

function splitter(s: Scene): void {
  s.box(0.06, 0.06, 0, 0.88, 0.88, 0.1, PAL.steelDark, { bevel: false });
  // intake hood at the back (orange) and housing
  s.box(0.08, 0.2, 0.1, 0.22, 0.6, 0.26, PAL.orange, { layer: 0.1 });
  s.box(0.3, 0.14, 0.1, 0.6, 0.72, 0.2, PAL.steel, { metal: true, layer: 0.1, top: '#3a424c' });
  // three teal exit arrows painted on the deck
  s.add(0.31, 0, (P) => {
    const arrow = (pts: [number, number][]) => P.poly(pts.map(([u, v]) => { const [x, y] = s.pt(u, v); return P.p(x, y, 0.305); }), PAL.teal, 'rgba(0,0,0,0.4)', 0.5);
    arrow([[0.62, 0.42], [0.82, 0.5], [0.62, 0.58]]); // front
    arrow([[0.52, 0.3], [0.6, 0.18], [0.68, 0.3]]); // left (north at rot 0)
    arrow([[0.52, 0.7], [0.6, 0.82], [0.68, 0.7]]); // right
  });
}

function tunnelPiece(s: Scene, exit: boolean): void {
  s.box(0.04, 0.08, 0, 0.92, 0.84, 0.06, PAL.concreteDark, { bevel: false });
  const [r0, r1] = exit ? [0.5, 0.98] : [0.02, 0.5];
  const [h0, h1] = exit ? [0.06, 0.56] : [0.44, 0.94];
  // belt ramp with direction chevrons
  s.box(r0, 0.18, 0.06, r1 - r0, 0.64, 0.04, '#24282e', { bevel: false, layer: 0.06 });
  s.add(0.11, 0, (P) => {
    for (let k = 0; k < 2; k++) {
      const u = r0 + 0.12 + k * 0.2;
      const pts = ([[u, 0.32], [u + 0.1, 0.5], [u, 0.68]] as [number, number][]).map(([a, b]) => { const [x, y] = s.pt(a, b); return P.p(x, y, 0.101); });
      P.line(pts[0], pts[1], exit ? PAL.teal : PAL.orange, 1.3);
      P.line(pts[1], pts[2], exit ? PAL.teal : PAL.orange, 1.3);
    }
  });
  // portal hood: dark mouth where the belt dives in / emerges
  const mouth: FaceDeco = (P, F) => P.panel(F, 0.15, 0.05, 0.85, 0.8, '#07090b', exit ? PAL.teal : PAL.orange);
  const deco = exit ? { front: mouth } : { back: mouth };
  s.box(h0, 0.12, 0.06, h1 - h0, 0.76, 0.42, PAL.steel, { metal: true, deco, top: exit ? shade(PAL.teal, 0.8) : shade(PAL.orange, 0.85), layer: 0.06 });
}

function lab(s: Scene): void {
  slab(s, 2, 2, '#8c8f93', 0.12);
  const win: FaceDeco = (P, F) => {
    for (let i = 0; i < 3; i++) P.panel(F, 0.1 + i * 0.28, 0.4, 0.3 + i * 0.28, 0.8, '#1d4a52', '#2b2f35');
    P.panel(F, 0.05, 0.05, 0.95, 0.18, PAL.teal);
  };
  s.box(0.18, 0.18, 0.12, 1.64, 1.64, 0.82, '#e3e7ea', { deco: { front: win, right: win, left: win, back: win } });
  s.box(0.14, 0.14, 0.94, 1.72, 1.72, 0.08, PAL.steelDark, { layer: 0.94 });
  // observatory-style dome and antenna
  s.cyl(0.85, 0.85, 1.02, 0.5, 0.22, '#cfd6dc', { metal: true, cap: '#eef2f5', layer: 1.02 });
  s.cyl(0.85, 0.85, 1.24, 0.34, 0.18, '#b9c4ce', { metal: true, cap: '#f6f8fa', layer: 1.24 });
  s.box(1.45, 1.4, 1.02, 0.06, 0.06, 0.9, PAL.steelLight, { layer: 1.02, bevel: false });
  // sample intake hatches on all sides
  for (const [u, v] of [[0.82, 0.02], [0.82, 1.62], [0.02, 0.82], [1.62, 0.82]] as const) s.box(u, v, 0.12, 0.36, 0.36, 0.26, PAL.steelDark, { layer: 0.12, metal: true, top: PAL.orange });
}

function inserterBase(s: Scene): void {
  s.box(0.14, 0.14, 0, 0.72, 0.72, 0.1, PAL.steelDark, { deco: { front: (P, F) => P.stripes(F, 0, 0.1, 1, 0.9, PAL.yellow, '#15171b', 5) } });
  s.cyl(0.5, 0.5, 0.1, 0.24, 0.16, PAL.steel, { metal: true, cap: PAL.steelLight });
  // direction notch towards the drop side
  s.box(0.78, 0.42, 0.1, 0.12, 0.16, 0.05, PAL.orange, { layer: 0.11, bevel: false });
}


/** Grand Observatory at a given number of completed stages (0 = marked-out site, 4 = finished). */
function observatory(s: Scene, stage: number): void {
  slab(s, 5, 5, PAL.concreteDark, 0.12, stage === 0);
  if (stage === 0) {
    // survey stakes and a site office
    for (const [u, v] of [[0.6, 0.6], [4.4, 0.6], [0.6, 4.4], [4.4, 4.4]]) s.box(u - 0.06, v - 0.06, 0.12, 0.12, 0.12, 0.5, PAL.orange, { layer: 0.12, bevel: false });
    s.box(0.4, 3.3, 0.12, 1.2, 1.2, 0.55, '#c9cfd6', { metal: true, top: '#dfe4ea', layer: 0.12 });
    s.cyl(2.5, 2.5, 0.12, 1.6, 0.05, '#6b6f75', { layer: 0.12 });
    return;
  }
  // stage 1: plinth and steel ring
  s.cyl(2.5, 2.5, 0.12, 2.05, 0.38, PAL.concrete, { cap: '#a9aaa6', layer: 0.12 });
  s.cyl(2.5, 2.5, 0.5, 1.75, 0.08, PAL.steelDark, { metal: true, layer: 0.5 });
  if (stage === 1) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      s.box(2.5 + Math.cos(a) * 1.6 - 0.06, 2.5 + Math.sin(a) * 1.6 - 0.06, 0.58, 0.12, 0.12, 0.9, PAL.yellow, { layer: 0.58, bevel: false });
    }
    return;
  }
  // stage 2: drum walls
  s.cyl(2.5, 2.5, 0.58, 1.65, 1.15, '#e6e8ea', { metal: true, cap: '#cfd3d8', bands: [[0.15, '#b9bfc6'], [0.85, '#b9bfc6']], layer: 0.58 });
  if (stage === 2) {
    s.box(3.6, 0.5, 0.12, 0.9, 0.9, 2.2, PAL.yellow, { layer: 0.12, bevel: false });
    return;
  }
  // stage 3: dome (stacked rings) with the observation slit
  const rings: [number, number][] = [[1.6, 0.3], [1.45, 0.28], [1.2, 0.26], [0.85, 0.22], [0.45, 0.16]];
  let z = 1.73;
  for (const [r, h] of rings) {
    s.cyl(2.5, 2.5, z, r, h, '#f2f3f5', { metal: true, cap: '#ffffff', layer: z });
    z += h;
  }
  s.box(2.38, 1.05, 1.9, 0.24, 1.3, 1.05, '#1b2430', { layer: 2.0, bevel: false });
  if (stage === 3) return;
  // finished: telescope tube through the slit, beacon and a dish
  s.box(2.3, 1.0, 2.55, 0.4, 0.8, 0.4, '#2d3540', { metal: true, top: PAL.orange, layer: 3.0 });
  s.cyl(4.3, 4.3, 0.12, 0.35, 0.9, PAL.steel, { metal: true, cap: PAL.steelLight, layer: 0.12 });
  s.cyl(4.3, 4.3, 1.02, 0.55, 0.08, '#dfe4ea', { metal: true, cap: '#ffffff', layer: 1.02 });
}

export const ART: Record<string, BuildingArt & { draw: (s: Scene) => void }> = {
  drill: { draw: drill, maxZ: 3.0, shadowH: 2.4, anchors: { auger: [1.5, 1.5, 0.95], lamp: [0.45, 2.55, 0.98], smoke: [0.78, 2.3, 1.95] }, hasFront: true },
  furnace: { draw: furnace, maxZ: 3.3, shadowH: 1.6, anchors: { mouth: [1.72, 1.5, 0.45], smoke: [0.75, 0.75, 3.2], lamp: [1.62, 0.4, 1.25] }, hasFront: false },
  press: { draw: press, maxZ: 3.3, shadowH: 2.4, anchors: { ram: [1, 1.5, 0], lamp: [1.65, 0.35, 0.6], sparks: [1, 1.5, 0.66] }, hasFront: true },
  storage: { draw: storage, maxZ: 3.1, shadowH: 2.8, anchors: { gauge: [1, 1, 0.5], lamp: [1, 1, 3.0] }, hasFront: false },
  terminal: { draw: terminal, maxZ: 2.3, shadowH: 1.1, anchors: { radar: [2.19, 2.19, 2.14], beacon: [2.6, 0.2, 2.2], lamp: [2.3, 1.6, 0.9] }, hasFront: false },
  inserter: { draw: inserterBase, maxZ: 0.5, shadowH: 0.5, anchors: {}, hasFront: false },
  assembler: { draw: assembler, maxZ: 1.8, shadowH: 1.5, anchors: { fan1: [0.9, 0.85, 1.58], fan2: [0.9, 2.15, 1.58], lamp: [2.55, 0.42, 1.55], window: [1.5, 1.5, 0.75] }, hasFront: false },
  generator: { draw: generator, maxZ: 2.8, shadowH: 1.4, anchors: { smoke: [0.6, 0.6, 2.7], lamp: [1.69, 1.42, 0.9], fire: [1.45, 0.95, 0.45] }, hasFront: false },
  tunnel: { draw: (s) => tunnelPiece(s, false), maxZ: 0.6, shadowH: 0.45, anchors: {}, hasFront: false },
  tunnel_out: { draw: (s) => tunnelPiece(s, true), maxZ: 0.6, shadowH: 0.45, anchors: {}, hasFront: false, defKind: 'tunnel' },
  lab: { draw: lab, maxZ: 2.1, shadowH: 1.2, anchors: { lamp: [1.48, 1.43, 1.95], window: [1, 1, 0.55] }, hasFront: false },
  splitter: { draw: splitter, maxZ: 0.6, shadowH: 0.3, anchors: { item: [0.55, 0.5, 0.32] }, hasFront: false },
  pipe: { draw: (s) => pipePiece(s, 0), maxZ: 0.45, shadowH: 0.3, anchors: {}, hasFront: false },
  ...Object.fromEntries(Array.from({ length: 16 }, (_, m) => [`pipe_m${m}`, { draw: (s: Scene) => pipePiece(s, m), maxZ: 0.45, shadowH: 0.3, anchors: {}, hasFront: false, defKind: 'pipe' }])),
  pump: { draw: pump, maxZ: 0.75, shadowH: 0.6, anchors: { lamp: [0.4, 0.5, 0.7] }, hasFront: false },
  pumpjack: { draw: pumpjackBase, maxZ: 1.6, shadowH: 1.1, anchors: { beam: [0.98, 1, 1.05] }, hasFront: false },
  tank: { draw: tank, maxZ: 1.3, shadowH: 1.2, anchors: { gauge: [1, 1, 1.24] }, hasFront: false },
  refinery: { draw: refinery, maxZ: 2.5, shadowH: 2.0, anchors: { lamp: [2.4, 2.1, 0.7], smoke: [2.5, 0.5, 2.45], window: [0.9, 2.1, 0.5] }, hasFront: false },
  sensor: { draw: sensor, maxZ: 1.05, shadowH: 0.7, anchors: { lamp: [0.62, 0.32, 0.98], item: [0.52, 0.5, 0.62] }, hasFront: false },
  observatory: { draw: (s) => observatory(s, 0), maxZ: 3.4, shadowH: 2.6, anchors: { lamp: [4.3, 4.3, 1.2] }, hasFront: false },
  ...Object.fromEntries([1, 2, 3, 4].map((k) => [`observatory_s${k}`, { draw: (s: Scene) => observatory(s, k), maxZ: 3.4, shadowH: 2.6, anchors: { lamp: [4.3, 4.3, 1.2] }, hasFront: false, defKind: 'observatory' }])),
  pole: { draw: pole, maxZ: 2.6, shadowH: 2.4, anchors: { wire: [0.5, 0.5, 2.3] }, hasFront: false },
};

/** Sprite bounds for a footprint of rotated size w×h and height maxZ. */
export function spriteBounds(w: number, h: number, maxZ: number): { width: number; height: number; ax: number; ay: number } {
  const width = (w + h) * HALF_W + PAD * 2;
  const height = (w + h) * HALF_H + maxZ * Z_PX + PAD * 2;
  return { width, height, ax: h * HALF_W + PAD, ay: maxZ * Z_PX + PAD };
}

export function registerBuildingArt(atlas: AtlasBuilder): void {
  for (const [kind, art] of Object.entries(ART)) {
    const def = BUILDING[art.defKind ?? kind];
    for (let r = 0; r < 4; r++) {
      const rot = r as Dir;
      const { w, h } = footprint(def, rot);
      const b = spriteBounds(w, h, art.maxZ);
      const scene = new Scene(def.w, def.h, rot);
      art.draw(scene);
      atlas.add(`b_${kind}_${r}`, b.width, b.height, b.ax, b.ay, (ctx) => scene.paint(new IsoPainter(ctx), (t) => t !== 'front'));
      if (art.hasFront) atlas.add(`b_${kind}_${r}_front`, b.width, b.height, b.ax, b.ay, (ctx) => scene.paint(new IsoPainter(ctx), (t) => t === 'front'));
    }
  }
  registerParts(atlas);
}

/** Local anchor → offset in screen px from the building origin (top corner of the footprint). */
export function anchorOffset(kind: string, rot: Dir, name: string): [number, number] {
  const def = BUILDING[kind];
  const [u, v, z] = ART[kind].anchors[name];
  const [x, y] = rotatePoint(def.w, def.h, rot, u, v);
  return [(x - y) * HALF_W, (x + y) * HALF_H - z * Z_PX];
}

// ---------------------------------------------------------------- animated parts
export const AUGER_FRAMES = 8;
export const RADAR_FRAMES = 12;
export const ARM_FRAMES = 32;
export const FAN_FRAMES = 6;
export const JACK_FRAMES = 16;

function registerParts(atlas: AtlasBuilder): void {
  // pumpjack walking beam: rocks on the samson post; horse head over the wellhead (+x)
  for (let f = 0; f < JACK_FRAMES; f++) {
    atlas.add(`p_jack_${f}`, 80, 70, 40, 46, (ctx) => {
      const P = new IsoPainter(ctx, 0, 0);
      const a = Math.sin((f / JACK_FRAMES) * Math.PI * 2) * 0.32;
      const end = (k: number): [number, number] => P.p(k * 0.62, 0, Math.sin(a) * k * 0.62);
      const [hx, hy] = end(1), [tx, ty] = end(-1);
      // pitman arms down to the crank
      const crank = P.p(-0.62, 0, -0.62 + Math.cos((f / JACK_FRAMES) * Math.PI * 2) * 0.12);
      ctx.strokeStyle = '#2b2f35';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(crank[0], crank[1]);
      ctx.stroke();
      // beam
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#1b1d21';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = PAL.orange;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      // horse head
      ctx.fillStyle = PAL.orange;
      ctx.strokeStyle = '#1b1d21';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(hx + 2, hy + 3, 3.5, 6, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // polished rod down to the wellhead
      ctx.strokeStyle = PAL.chrome;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx + 3, hy + 8);
      ctx.lineTo(hx + 3, hy + 22);
      ctx.stroke();
      // pivot
      ctx.fillStyle = '#1b1d21';
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // drill auger: a vertical screw whose flights scroll upward
  for (let f = 0; f < AUGER_FRAMES; f++) {
    atlas.add(`p_auger_${f}`, 30, 52, 15, 50, (ctx) => {
      const P = new IsoPainter(ctx, 0, 0);
      P.cyl(0, 0, 0, 0.16, 1.45, PAL.steelLight, { metal: true, cap: PAL.chrome });
      const [rx, ry] = P.er(0.22);
      for (let k = 0; k < 6; k++) {
        const t = ((k + f / AUGER_FRAMES) / 6) * 1.35 + 0.05;
        const [, y] = P.p(0, 0, t);
        ctx.beginPath();
        ctx.ellipse(0, y, rx, ry, 0, -0.2, Math.PI + 0.2, false);
        ctx.strokeStyle = PAL.yellow;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, y, rx, ry, 0, 0.2, Math.PI - 0.2, false);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    });
  }
  // press ram (per rotation, the ram's footprint is not square)
  for (let r = 0; r < 4; r++) {
    const rot = r as Dir;
    const s = new Scene(2, 3, rot);
    s.box(0.7, 0.95, 0, 0.6, 1.1, 0.34, PAL.chrome, { metal: true, deco: { front: (P, F) => P.stripes(F, 0, 0.1, 1, 0.45, PAL.yellow, '#1b1d21', 6), left: (P, F) => P.stripes(F, 0, 0.1, 1, 0.45, PAL.yellow, '#1b1d21', 6), right: (P, F) => P.stripes(F, 0, 0.1, 1, 0.45, PAL.yellow, '#1b1d21', 6), back: (P, F) => P.stripes(F, 0, 0.1, 1, 0.45, PAL.yellow, '#1b1d21', 6) } });
    s.cyl(1, 1.5, 0.34, 0.11, 1.4, PAL.chrome, { metal: true });
    const { w, h } = rot & 1 ? { w: 3, h: 2 } : { w: 2, h: 3 };
    const b = spriteBounds(w, h, 1.8);
    atlas.add(`p_ram_${r}`, b.width, b.height, b.ax, b.ay, (ctx) => s.paint(new IsoPainter(ctx)));
  }
  // terminal radar dish
  for (let f = 0; f < RADAR_FRAMES; f++) {
    atlas.add(`p_radar_${f}`, 36, 30, 18, 22, (ctx) => {
      const P = new IsoPainter(ctx, 0, 0);
      const a = (f / RADAR_FRAMES) * Math.PI * 2;
      const dx = Math.cos(a), dy = Math.sin(a);
      // dish as a tilted ellipse facing direction a
      const [cx, cy] = P.p(dx * 0.12, dy * 0.12, 0.25);
      const sx = (dx - dy) * HALF_W, sy = (dx + dy) * HALF_H;
      const ang = Math.atan2(sy, sx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang + Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 4 + 3 * Math.abs(Math.sin(a)), 0, 0, Math.PI * 2);
      const g = ctx.createLinearGradient(-9, 0, 9, 0);
      g.addColorStop(0, '#f3f6f8');
      g.addColorStop(1, '#7d8a96');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,12,16,0.6)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
      P.line(P.p(0, 0, 0), P.p(0, 0, 0.25), PAL.steelDark, 2);
    });
  }
  // robotic arm, one frame per world heading
  for (let f = 0; f < ARM_FRAMES; f++) {
    atlas.add(`p_arm_${f}`, 96, 84, 48, 52, (ctx) => paintArm(new IsoPainter(ctx, 0, 0), (f / ARM_FRAMES) * Math.PI * 2));
  }
  // assembler roof fan blades
  for (let f = 0; f < FAN_FRAMES; f++) {
    atlas.add(`p_fan_${f}`, 26, 16, 13, 8, (ctx) => {
      const P = new IsoPainter(ctx, 0, 0);
      const [rx, ry] = P.er(0.26);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + (f / FAN_FRAMES) * (Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.ellipse(0, 0, rx, ry, 0, a, a + 0.75);
        ctx.closePath();
        ctx.fillStyle = k % 2 ? '#8794a2' : '#a9b6c3';
        ctx.fill();
      }
      ctx.fillStyle = '#2d333b';
      ctx.beginPath();
      ctx.ellipse(0, 0, 2, 1, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // drill/press/etc status lamps
  for (const [name, color] of [['green', PAL.green], ['yellow', PAL.yellow], ['red', PAL.red], ['off', '#3a3f46']] as const) {
    atlas.add(`lamp_${name}`, 14, 14, 7, 7, (ctx) => {
      const P = new IsoPainter(ctx);
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(0, 0, 3.3, 0, Math.PI * 2);
      ctx.fill();
      P.lamp([0, 0], color, 2.2);
    });
  }
}

/** Arm geometry in tile units relative to the tile centre (shoulder at the origin). */
export function armWrist(angle: number): [number, number, number] {
  return [Math.cos(angle) * 0.78, Math.sin(angle) * 0.78, 0.42];
}

function paintArm(P: IsoPainter, angle: number): void {
  const c = P.ctx;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const shoulder = P.p(0, 0, 0.3);
  const elbow = P.p(dx * 0.32, dy * 0.32, 0.82);
  const [wx, wy, wz] = armWrist(angle);
  const wrist = P.p(wx, wy, wz + 0.12);
  const seg = (a: [number, number], b: [number, number], w: number, col: string) => {
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.strokeStyle = 'rgba(10,12,16,0.85)';
    c.lineWidth = w + 2;
    c.stroke();
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = w * 0.3;
    c.beginPath();
    c.moveTo(a[0] - 0.8, a[1] - 0.8);
    c.lineTo(b[0] - 0.8, b[1] - 0.8);
    c.stroke();
  };
  // turret
  c.fillStyle = PAL.steelDark;
  c.beginPath();
  c.ellipse(shoulder[0], shoulder[1] + 2, 6, 3.2, 0, 0, Math.PI * 2);
  c.fill();
  // draw far segment first depending on whether the arm points away from the viewer
  const away = dx + dy < 0;
  const upper = () => seg(shoulder, elbow, 4.2, PAL.orange);
  const fore = () => seg(elbow, wrist, 3.2, shade(PAL.orange, 0.85));
  if (away) { fore(); upper(); } else { upper(); fore(); }
  // joints
  for (const [j, r] of [[shoulder, 3.2], [elbow, 2.6]] as const) {
    c.fillStyle = PAL.steelLight;
    c.beginPath();
    c.arc(j[0], j[1], r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(10,12,16,0.8)';
    c.lineWidth = 0.8;
    c.stroke();
  }
  // gripper
  const px = -dy, py = dx;
  const g1 = P.p(wx + px * 0.1, wy + py * 0.1, wz);
  const g2 = P.p(wx - px * 0.1, wy - py * 0.1, wz);
  c.strokeStyle = PAL.steelDark;
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(wrist[0], wrist[1]);
  c.lineTo(g1[0], g1[1]);
  c.moveTo(wrist[0], wrist[1]);
  c.lineTo(g2[0], g2[1]);
  c.stroke();
}
