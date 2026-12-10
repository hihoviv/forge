import type { Dir, Entity } from '../core/types';
import { BUILDING, isBeltKind, isLineKind } from '../data/buildings';
import type { Game } from '../game/game';

/**
 * Pointer + keyboard handling. Translates raw input into tool actions on the Game.
 * Left-drag pans in select mode; right/middle-drag always pans; right-click cancels.
 */
export class Input {
  dragStart: { x: number; y: number } | null = null;
  private rectStart: { x: number; y: number } | null = null;
  private panning: { x: number; y: number; button: number; moved: number } | null = null;
  private keys = new Set<string>();
  private mouse: { x: number; y: number } | null = null;
  private off: (() => void)[] = [];

  constructor(private game: Game, private canvas: HTMLCanvasElement) {
    const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement | Window, ev: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(ev, fn as EventListener, opts);
      this.off.push(() => t.removeEventListener(ev, fn as EventListener));
    };
    on(canvas, 'pointerdown', (e) => this.down(e));
    on(window, 'pointermove', (e) => this.move(e));
    on(window, 'pointerup', (e) => this.up(e));
    on(canvas, 'wheel', (e) => this.wheel(e), { passive: false });
    on(canvas, 'contextmenu', (e) => e.preventDefault());
    on(canvas, 'pointerleave', () => {
      if (!this.panning && !this.dragStart) {
        this.mouse = null;
        this.game.hover = null;
      }
    });
    on(window, 'keydown', (e) => this.keydown(e));
    on(window, 'keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    on(window, 'blur', () => this.keys.clear());
  }

  destroy(): void {
    for (const f of this.off) f();
  }

  cancelDrag(): void {
    this.dragStart = null;
    this.rectStart = null;
  }

  private local(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private down(e: PointerEvent): void {
    const p = this.local(e);
    this.mouse = p;
    const g = this.game;
    if (e.button === 1 || e.button === 2) {
      this.panning = { ...p, button: e.button, moved: 0 };
      return;
    }
    if (e.button !== 0) return;
    const tile = g.renderer.pickTile(p.x, p.y);
    if (g.tool.type === 'build') {
      if (!tile) return;
      if (isLineKind(g.tool.kind)) this.dragStart = tile;
      else this.place(tile.x, tile.y);
    } else if (g.tool.type === 'demolish' || g.tool.type === 'copy') {
      if (tile) this.rectStart = tile;
    } else if (g.tool.type === 'paste') {
      if (tile) g.pasteHere();
    } else {
      this.panning = { ...p, button: 0, moved: 0 };
    }
  }

  private place(x: number, y: number): void {
    const g = this.game;
    if (g.tool.type !== 'build') return;
    const kind = g.tool.kind;
    const [ox, oy] = g.originFor(kind, x, y, g.rot);
    const chk = g.world.checkPlacement(kind, ox, oy, g.rot);
    if (!chk.ok) {
      g.notify('warn', chk.reason);
      g.audio.play('error');
      return;
    }
    g.history.build(kind, ox, oy, g.rot);
    g.bump();
  }

  private move(e: PointerEvent): void {
    const p = this.local(e);
    const g = this.game;
    if (this.panning) {
      const dx = p.x - this.panning.x, dy = p.y - this.panning.y;
      this.panning.moved += Math.abs(dx) + Math.abs(dy);
      if (this.panning.moved > 4) g.renderer.camera.pan(dx, dy);
      this.panning.x = p.x;
      this.panning.y = p.y;
    }
    if (e.target !== this.canvas && !this.panning && !this.dragStart && !this.rectStart) return;
    this.mouse = p;
  }

  private up(e: PointerEvent): void {
    const g = this.game;
    const p = this.local(e);
    if (this.panning && e.button === this.panning.button) {
      const click = this.panning.moved <= 4;
      const btn = this.panning.button;
      this.panning = null;
      if (click && btn === 0) g.select(g.renderer.pickEntity(p.x, p.y));
      else if (click && btn === 2) {
        if (g.tool.type !== 'select') g.setTool({ type: 'select' });
        else g.select(0);
      }
      return;
    }
    if (e.button !== 0) return;
    if (this.dragStart && g.hover && g.tool.type === 'build') {
      const kind = g.tool.type === 'build' ? g.tool.kind : 'belt';
      const path = g.linePath(kind, this.dragStart, g.hover);
      g.history.begin();
      let built = 0, failed = '';
      for (const s of path) {
        const ex = g.world.entityAt(s.x, s.y);
        if (!isBeltKind(kind)) {
          // pipes: skip tiles that already hold one
          if (g.world.tf.get(ex)?.kind === kind) continue;
          const chk = g.world.checkPlacement(kind, s.x, s.y, s.dir);
          if (chk.ok) {
            g.history.build(kind, s.x, s.y, s.dir);
            built++;
          } else failed ||= chk.reason;
          continue;
        }
        if (g.world.belts.has(ex)) {
          // dragging over an existing belt re-aims it and upgrades/downgrades it to the selected tier
          if (g.world.tf.get(ex)!.kind !== kind) {
            const why = g.world.beltSwapBlocked(ex, kind);
            if (why) failed ||= why;
            else if (g.history.setBeltKind(ex, kind)) built++;
          }
          if (g.world.belts.get(ex)!.dir !== s.dir) g.history.rotate(ex, s.dir);
          continue;
        }
        const chk = g.world.checkPlacement(kind, s.x, s.y, s.dir);
        if (chk.ok) {
          g.history.build(kind, s.x, s.y, s.dir);
          built++;
        } else failed ||= chk.reason;
      }
      g.history.end();
      if (failed && !built) g.notify('warn', failed);
      if (path.length > 1) g.rot = path[path.length - 1].dir;
      this.dragStart = null;
      g.bump();
    }
    if (this.rectStart && g.tool.type === 'copy') {
      const a = this.rectStart;
      this.rectStart = null;
      if (g.hover) g.copyRect(a, g.hover);
      g.bump();
    }
    if (this.rectStart && g.tool.type === 'demolish') {
      const targets = this.demolishTargets();
      g.history.begin();
      for (const t of targets) g.history.demolish(t);
      g.history.end();
      this.rectStart = null;
      g.bump();
    }
  }

  /** the copy-drag rectangle (inclusive), or the hovered tile */
  rectTiles(): { x0: number; y0: number; x1: number; y1: number } | null {
    const g = this.game;
    if (!g.hover) return null;
    const a = this.rectStart ?? g.hover, b = g.hover;
    return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
  }

  /** entities under the demolish cursor / drag rectangle */
  demolishTargets(): Entity[] {
    const g = this.game;
    if (!g.hover) return [];
    const a = this.rectStart ?? g.hover, b = g.hover;
    const set = new Set<Entity>();
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++)
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) {
        const e = g.world.entityAt(x, y);
        if (e) set.add(e);
      }
    return [...set];
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const p = this.local(e);
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    this.game.renderer.camera.zoomAt(Math.exp(-dy * 0.0016), p.x, p.y);
  }

  private keydown(e: KeyboardEvent): void {
    const tgt = e.target as HTMLElement;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT')) {
      // Escape leaves the field so the next Escape and game hotkeys work again
      if (e.key === 'Escape') tgt.blur();
      return;
    }
    const g = this.game;
    const k = e.key.toLowerCase();
    const mod = e.metaKey || e.ctrlKey;
    if (mod && k === 'z') {
      e.preventDefault();
      if (e.shiftKey) g.redo();
      else g.undo();
      return;
    }
    if (mod && k === 'y') {
      e.preventDefault();
      g.redo();
      return;
    }
    if (mod && k === 'c') {
      e.preventDefault();
      g.setTool({ type: 'copy' });
      return;
    }
    if (mod && k === 'v') {
      e.preventDefault();
      if (g.blueprint) g.setTool({ type: 'paste' });
      else g.notify('info', 'Nothing copied yet — Ctrl/⌘+C, then drag over buildings');
      return;
    }
    if (mod && k === 's') {
      e.preventDefault();
      void g.save();
      return;
    }
    if (mod) return;
    this.keys.add(k);
    const b = Object.values(BUILDING).find((d) => d.hotkey === e.key);
    if (b) {
      g.selectBuild(b.id);
      return;
    }
    switch (k) {
      case 'r':
        g.rotate(e.shiftKey ? -1 : 1);
        break;
      case 'x':
        g.setTool(g.tool.type === 'demolish' ? { type: 'select' } : { type: 'demolish' });
        break;
      case 'delete':
      case 'backspace':
        if (g.selected) g.demolishSelected();
        break;
      case 'escape':
        if (g.tool.type !== 'select') g.setTool({ type: 'select' });
        else g.select(0);
        break;
      case 'q': {
        const h = g.hover;
        const ent = h ? g.world.entityAt(h.x, h.y) : 0;
        const t = g.world.tf.get(ent);
        if (t) {
          g.rot = t.rot as Dir;
          g.setTool({ type: 'build', kind: t.kind });
        } else g.setTool({ type: 'select' });
        break;
      }
      case ' ':
        e.preventDefault();
        g.togglePause();
        break;
      case ',':
        g.speedStep(-1);
        break;
      case '.':
        g.speedStep(1);
        break;
      case 'l':
        g.setOverlay('logistics');
        break;
      case 'o':
        g.setOverlay('status');
        break;
      case 'g':
        g.setOverlay('power');
        break;
      case 'f3':
        e.preventDefault();
        g.showPerf = !g.showPerf;
        g.bump();
        break;
      case 'home': {
        const t = g.world.terrain;
        g.focusTile(t.spawnX, t.spawnY);
        break;
      }
    }
  }

  /** per-frame: keyboard panning and hover tile */
  tick(dt: number): void {
    const g = this.game;
    let dx = 0, dy = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy -= 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx += 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx -= 1;
    if (dx || dy) {
      const sp = 900 * dt * (this.keys.has('shift') ? 2.2 : 1);
      g.renderer.camera.pan(dx * sp, dy * sp);
    }
    g.hover = this.mouse ? g.renderer.pickTile(this.mouse.x, this.mouse.y) : null;
  }
}
