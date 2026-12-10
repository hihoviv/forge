import type { Dir, Entity } from '../core/types';
import type { World } from './world';

/**
 * Undo/redo for construction. Operations reference buildings by position+kind
 * (entity ids change when something is rebuilt). Undo restores structures, not their contents.
 */
export interface Snap {
  kind: string;
  x: number;
  y: number;
  rot: Dir;
  recipe: string | null;
}

type Op = { t: 'build'; s: Snap } | { t: 'remove'; s: Snap } | { t: 'rotate'; s: Snap; from: Dir; to: Dir } | { t: 'recipe'; s: Snap; from: string | null; to: string | null } | { t: 'enable'; s: Snap; to: boolean } | { t: 'belt'; s: Snap; from: string; to: string };

export class History {
  private undoStack: Op[][] = [];
  private redoStack: Op[][] = [];
  private group: Op[] | null = null;

  constructor(private w: World) {}

  begin(): void {
    this.group = [];
  }
  end(): void {
    if (this.group && this.group.length) {
      this.undoStack.push(this.group);
      if (this.undoStack.length > 200) this.undoStack.shift();
      this.redoStack = [];
    }
    this.group = null;
  }
  private record(op: Op): void {
    if (this.group) this.group.push(op);
    else {
      this.undoStack.push([op]);
      this.redoStack = [];
    }
  }

  snap(e: Entity): Snap {
    const t = this.w.tf.get(e)!;
    return { kind: t.kind, x: t.x, y: t.y, rot: t.rot, recipe: this.w.crafters.get(e)?.recipe ?? null };
  }

  build(kind: string, x: number, y: number, rot: Dir): Entity | null {
    const e = this.w.build(kind, x, y, rot);
    if (e) this.record({ t: 'build', s: this.snap(e) });
    return e;
  }
  demolish(e: Entity): boolean {
    if (!this.w.tf.has(e)) return false;
    const s = this.snap(e);
    const ok = this.w.demolish(e);
    if (ok) this.record({ t: 'remove', s });
    return ok;
  }
  rotate(e: Entity, to: Dir): boolean {
    const s = this.snap(e);
    const ok = this.w.rotate(e, to);
    if (ok) this.record({ t: 'rotate', s: { ...s, rot: to }, from: s.rot, to });
    return ok;
  }
  setRecipe(e: Entity, recipe: string | null): void {
    const s = this.snap(e);
    if (s.recipe === recipe) return;
    this.w.setRecipe(e, recipe);
    this.record({ t: 'recipe', s, from: s.recipe, to: recipe });
  }

  setBeltKind(e: Entity, kind: string): boolean {
    const s = this.snap(e);
    if (!this.w.setBeltKind(e, kind)) return false;
    this.record({ t: 'belt', s: { ...s, kind }, from: s.kind, to: kind });
    return true;
  }

  setEnabled(e: Entity, on: boolean): void {
    if (on === !this.w.disabled.has(e)) return;
    const s = this.snap(e);
    this.w.setEnabled(e, on);
    this.record({ t: 'enable', s, to: on });
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  private find(s: Snap): Entity {
    const e = this.w.entityAt(s.x, s.y);
    const t = this.w.tf.get(e);
    return t && t.kind === s.kind && t.x === s.x && t.y === s.y ? e : 0;
  }

  private apply(op: Op, inverse: boolean): boolean {
    const w = this.w;
    switch (op.t) {
      case 'build':
      case 'remove': {
        const create = (op.t === 'build') === !inverse;
        if (create) {
          const e = w.build(op.s.kind, op.s.x, op.s.y, op.s.rot);
          if (!e) return false;
          if (op.s.recipe) w.setRecipe(e, op.s.recipe);
          return true;
        }
        const e = this.find(op.s);
        return e ? w.demolish(e) : false;
      }
      case 'rotate': {
        const e = this.find(op.s);
        return e ? w.rotate(e, inverse ? op.from : op.to) : false;
      }
      case 'recipe': {
        const e = this.find(op.s);
        if (!e) return false;
        w.setRecipe(e, inverse ? op.from : op.to);
        return true;
      }
      case 'belt': {
        // the snapshot carries the post-swap kind; look the belt up by position
        const e = this.w.entityAt(op.s.x, op.s.y);
        const t = this.w.tf.get(e);
        if (!t || !this.w.belts.has(e)) return false;
        return w.setBeltKind(e, inverse ? op.from : op.to);
      }
      case 'enable': {
        const e = this.find(op.s);
        if (!e) return false;
        w.setEnabled(e, inverse ? !op.to : op.to);
        return true;
      }
    }
  }

  undo(): number {
    const g = this.undoStack.pop();
    if (!g) return 0;
    let n = 0;
    // rotate ops are recorded with the post-rotation snap; locate by position either way
    for (let i = g.length - 1; i >= 0; i--) if (this.apply(g[i], true)) n++;
    this.redoStack.push(g);
    return n;
  }
  redo(): number {
    const g = this.redoStack.pop();
    if (!g) return 0;
    let n = 0;
    for (const op of g) if (this.apply(op, false)) n++;
    this.undoStack.push(g);
    return n;
  }
}
