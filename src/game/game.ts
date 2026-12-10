import { recordWin } from './records';
import { TICK_RATE } from '../sim/constants';
import { Application } from 'pixi.js';
import { DX, DY, type Dir, type Entity } from '../core/types';
import { BUILDING, isBeltKind, isLineKind } from '../data/buildings';
import { MILESTONES } from '../data/milestones';
import { AUTOSAVE_SUFFIX, pruneAutosaves, exportSave, writeSave } from '../persistence/saves';
import { getAutosaveMinutes } from '../ui/settings';
import { TUTORIAL, TUTORIAL_DONE_KEY, type TutorialState } from './tutorial';
import { History } from '../sim/commands';
import { SPEEDS } from '../sim/constants';
import { footprint } from '../sim/geometry';
import { serializeWorld } from '../sim/serialize';
import { Simulation } from '../sim/simulation';
import { AudioEngine } from '../audio/audio';
import { feedProblem } from '../sim/transfer';
import { blueprintPlacements, captureBlueprint, pasteBlueprint, rotateBlueprint, type Blueprint } from '../sim/blueprint';
import type { World } from '../sim/world';
import { buildAtlas, GameRenderer, type Ghost, type OverlayMode } from '../render/renderer';
import { Input } from '../input/input';

export type Tool = { type: 'select' } | { type: 'build'; kind: string } | { type: 'demolish' } | { type: 'copy' } | { type: 'paste' };

export interface Note {
  id: number;
  level: 'info' | 'warn' | 'good';
  text: string;
  t: number;
  x?: number;
  y?: number;
  read: boolean;
}

export interface PlacementInfo {
  cost: number;
  ok: boolean;
  reason: string;
  count: number;
  trees: number;
  leveled: number;
  /** placement is allowed but will not work as the player probably intends */
  warn?: string;
}

/**
 * Owns one running game: world + fixed-step simulation + renderer + input + UI state.
 * React reads from it and re-renders when `version` changes (≈5 Hz, or on discrete changes).
 */
export class Game {
  readonly sim: Simulation;
  readonly history: History;
  app!: Application;
  renderer!: GameRenderer;
  input!: Input;
  tool: Tool = { type: 'select' };
  rot: Dir = 0;
  selected: Entity = 0;
  hover: { x: number; y: number } | null = null;
  placement: PlacementInfo | null = null;
  notes: Note[] = [];
  private noteId = 1;
  version = 0;
  private listeners = new Set<() => void>();
  private uiTimer = 0;
  showPerf = false;
  saveName: string;
  lastSaved = 0;
  /** world tick at the last save (manual or auto); used for the "unsaved" marker and autosave */
  savedTick = 0;
  /** something changed since the last save */
  get unsaved(): boolean {
    return this.world.tick - this.savedTick > 60 || this.editsSinceSave > 0;
  }
  private editsSinceSave = 0;
  private autosaveTimer = 0;
  lastAutosave = 0;
  private beforeUnload = (e: BeforeUnloadEvent) => {
    if (this.unsaved && this.world.tick > 600) {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  private unsub: () => void;
  private destroyed = false;
  readonly audio = new AudioEngine();
  /** guided tutorial progress, null when not running */
  tutorial: TutorialState | null = null;
  /** last copied blueprint (paste tool) */
  blueprint: Blueprint | null = null;
  /** the last scenario win set a personal best */
  newRecord = false;
  /** the player dismissed the observatory victory dialog */
  megaAck = false;
  /** the player dismissed the scenario result dialog */
  scenarioAck = false;
  private audioTimer = 0;
  private lastRevenue = 0;
  private unlockAudio = () => this.audio.unlock();

  constructor(readonly world: World, saveName: string) {
    this.sim = new Simulation(world);
    this.history = new History(world);
    this.saveName = saveName;
    this.unsub = world.on((ev) => {
      if (ev.type === 'notify') {
        this.notify(ev.level, ev.text, ev.x, ev.y);
        if (ev.level === 'warn') this.audio.play('warn');
      }
      if (ev.type === 'built' || ev.type === 'removed') this.editsSinceSave++;
      if (ev.type === 'built') this.audio.play(world.belts.has(ev.e) ? 'belt' : 'place', ev.e && world.tf.get(ev.e) ? Math.sqrt(world.tf.get(ev.e)!.w * world.tf.get(ev.e)!.h) / 2 : 1);
      if (ev.type === 'removed') this.audio.play('demolish', Math.sqrt(ev.w * ev.h) / 2);
      if (ev.type === 'milestone') this.audio.play('milestone');
      if (ev.type === 'scenario') {
        this.audio.play(ev.result === 'won' ? 'milestone' : 'warn');
        const sc = this.world.scenario;
        if (ev.result === 'won' && sc) this.newRecord = recordWin(sc.id, ((sc.endTick ?? this.world.tick) - sc.start) / TICK_RATE);
      }
      if (ev.type === 'research' && ev.done) this.audio.play('research');
      if (ev.type === 'removed' && ev.e === this.selected) this.selected = 0;
      if (ev.type === 'milestone') this.bump();
      if (ev.type === 'mega') this.audio.play(ev.done ? 'milestone' : 'research');
    });
    this.savedTick = this.world.tick;
    window.addEventListener('beforeunload', this.beforeUnload);
    this.autosaveTimer = window.setInterval(() => void this.autosave(), 15_000);
  }

  private mounting: Promise<void> | null = null;
  /** Attach to a host element. Re-mounting (e.g. after a UI error) re-parents the existing canvas. */
  async mount(host: HTMLElement): Promise<void> {
    if (this.mounting) {
      await this.mounting;
      if (this.app && this.app.canvas.parentElement !== host) {
        host.appendChild(this.app.canvas);
        this.app.resizeTo = host;
      }
      return;
    }
    this.mounting = this.init(host);
    return this.mounting;
  }

  private async init(host: HTMLElement): Promise<void> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      antialias: true,
      background: '#0b0e12',
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      powerPreference: 'high-performance',
    });
    if (this.destroyed) {
      app.destroy(true);
      return;
    }
    this.app = app;
    host.appendChild(app.canvas);
    this.renderer = new GameRenderer(app, buildAtlas(), this.world, this.sim);
    this.input = new Input(this, app.canvas as HTMLCanvasElement);
    app.ticker.add((tk) => this.frame(tk.deltaMS));
    // browsers only allow audio after a user gesture
    window.addEventListener('pointerdown', this.unlockAudio);
    window.addEventListener('keydown', this.unlockAudio);
    this.lastRevenue = this.world.stats.revenueTotal;
    if (this.wantTutorial !== false) {
      const step = this.wantTutorial === true ? 0 : this.wantTutorial;
      this.wantTutorial = false;
      this.startTutorial();
      this.tutorial!.step = Math.min(step, TUTORIAL.length - 1);
    }
    // debugging / automated browser testing hook (development builds only)
    if (import.meta.env.DEV) (window as unknown as { __forge: Game }).__forge = this;
    this.bump();
  }

  destroy(): void {
    this.destroyed = true;
    this.unsub();
    window.removeEventListener('beforeunload', this.beforeUnload);
    clearInterval(this.autosaveTimer);
    window.removeEventListener('pointerdown', this.unlockAudio);
    window.removeEventListener('keydown', this.unlockAudio);
    this.audio.destroy();
    this.input?.destroy();
    this.renderer?.destroy();
    this.app?.destroy(true, { children: true });
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = (): number => this.version;
  bump(): void {
    this.version++;
    for (const l of this.listeners) l();
  }

  private frame(dtMs: number): void {
    this.input.tick(dtMs / 1000);
    this.sim.update(dtMs);
    this.updatePreview();
    this.renderer.frame(dtMs);
    this.audioTimer += dtMs;
    if (this.audioTimer > 250) {
      this.audioTimer = 0;
      this.audio.setAmbient(this.renderer.ambientLevels());
      const rev = this.world.stats.revenueTotal;
      if (rev > this.lastRevenue + 0.5 && this.sim.speed > 0) this.audio.play('sale');
      this.lastRevenue = rev;
    }
    this.uiTimer += dtMs;
    if (this.uiTimer > 200) {
      this.uiTimer = 0;
      this.tutorialTick();
      this.bump();
    }
  }

  // ------------------------------------------------------------------ notifications
  notify(level: Note['level'], text: string, x?: number, y?: number): void {
    // collapse identical recent messages
    const recent = this.notes.find((n) => n.text === text && performance.now() - n.t < 4000);
    if (recent) {
      recent.t = performance.now();
      return;
    }
    this.notes.unshift({ id: this.noteId++, level, text, t: performance.now(), x, y, read: false });
    if (this.notes.length > 60) this.notes.pop();
    this.bump();
  }

  // ------------------------------------------------------------------ tools
  setTool(tool: Tool): void {
    this.tool = tool;
    this.input?.cancelDrag();
    if (tool.type !== 'select') this.selected = 0;
    this.bump();
  }
  /** which HUD panel is open (owned here so any part of the UI can open one) */
  panel: 'stats' | 'help' | 'notes' | 'settings' | 'research' | 'contracts' | 'save' | null = null;
  setPanel(p: Game['panel']): void {
    this.panel = p;
    this.bump();
  }
  togglePanel(p: Exclude<Game['panel'], null>): void {
    this.setPanel(this.panel === p ? null : p);
  }

  selectBuild(kind: string): void {
    if (!this.world.isBuildingUnlocked(kind)) {
      this.notify('warn', `${BUILDING[kind].name} is locked — research it first`);
      this.setPanel('research');
      return;
    }
    if (this.tool.type === 'build' && this.tool.kind === kind) this.setTool({ type: 'select' });
    else this.setTool({ type: 'build', kind });
  }
  rotate(dir: 1 | -1 = 1): void {
    if (this.tool.type === 'paste' && this.blueprint) {
      for (let k = 0; k < (dir === 1 ? 1 : 3); k++) this.blueprint = rotateBlueprint(this.blueprint);
      this.bump();
      return;
    }
    if (this.tool.type === 'select' && this.selected) {
      const t = this.world.tf.get(this.selected);
      if (t && !this.history.rotate(this.selected, ((t.rot + (dir === 1 ? 1 : 3)) & 3) as Dir)) this.notify('warn', 'Not enough room to rotate here');
    } else this.rot = ((this.rot + (dir === 1 ? 1 : 3)) & 3) as Dir;
    this.bump();
  }
  select(e: Entity): void {
    this.selected = e;
    this.bump();
  }
  copyRect(a: { x: number; y: number }, b: { x: number; y: number }): void {
    const bp = captureBlueprint(this.world, a.x, a.y, b.x, b.y);
    if (!bp) {
      this.notify('info', 'Nothing to copy there — drag over whole buildings');
      return;
    }
    this.blueprint = bp;
    this.notify('info', `Copied ${bp.items.length} buildings — click to paste, R to rotate, Esc to stop`);
    this.setTool({ type: 'paste' });
  }
  /** the blueprint's top-left tile for the current hover (the cursor sits at its centre) */
  pasteOrigin(): { x: number; y: number } | null {
    if (!this.hover || !this.blueprint) return null;
    return { x: this.hover.x - Math.floor(this.blueprint.w / 2), y: this.hover.y - Math.floor(this.blueprint.h / 2) };
  }
  pasteHere(): void {
    const o = this.pasteOrigin();
    if (!o || !this.blueprint) return;
    const cost = this.pasteCost(o.x, o.y);
    if (!this.world.canAfford(cost)) {
      this.notify('warn', `Insufficient credits (need ¢${Math.ceil(cost).toLocaleString()})`);
      this.audio.play('error');
      return;
    }
    const r = pasteBlueprint(this.world, this.history, this.blueprint, o.x, o.y);
    if (!r.placed) {
      this.notify('warn', r.reason || 'Nothing could be placed here');
      this.audio.play('error');
    } else if (r.skipped) this.notify('info', `Placed ${r.placed} buildings, skipped ${r.skipped} (${r.reason})`);
    this.bump();
  }
  private pasteCost(ox: number, oy: number): number {
    let cost = 0;
    for (const p of blueprintPlacements(this.blueprint!, ox, oy)) {
      const chk = this.world.checkPlacement(p.kind, p.wx, p.wy, p.rot);
      if (chk.tiles.every((t) => t.ok)) cost += chk.cost;
    }
    return cost;
  }

  demolishSelected(): void {
    if (this.selected) this.history.demolish(this.selected);
    this.selected = 0;
    this.bump();
  }
  setSpeed(s: number): void {
    this.sim.speed = s;
    this.bump();
  }
  togglePause(): void {
    this.sim.speed = this.sim.speed === 0 ? (this.prevSpeed || 1) : (this.prevSpeed = this.sim.speed, 0);
    this.bump();
  }
  private prevSpeed = 1;
  speedStep(d: 1 | -1): void {
    const i = SPEEDS.indexOf(this.sim.speed as (typeof SPEEDS)[number]);
    this.setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + d))]);
  }
  setOverlay(m: OverlayMode): void {
    this.renderer.overlayMode = this.renderer.overlayMode === m ? 'none' : m;
    this.bump();
  }
  undo(): void {
    if (!this.history.undo()) this.notify('info', 'Nothing to undo');
    this.bump();
  }
  redo(): void {
    if (!this.history.redo()) this.notify('info', 'Nothing to redo');
    this.bump();
  }
  focusTile(x: number, y: number): void {
    this.renderer.camera.centerOnTile(x, y);
  }

  // ------------------------------------------------------------------ tutorial
  /** start the tutorial once the view is mounted (set by the menu) */
  wantTutorial: boolean | number = false;
  startTutorial(): void {
    const c = this.renderer?.camera;
    this.tutorial = { step: 0, focus: null, camMoved: false, cam0: { x: c?.x ?? 0, y: c?.y ?? 0, zoom: c?.zoom ?? 1 } };
    this.bump();
  }
  endTutorial(completed: boolean): void {
    this.tutorial = null;
    if (completed) localStorage.setItem(TUTORIAL_DONE_KEY, '1');
    this.bump();
  }
  nextTutorialStep(): void {
    const t = this.tutorial;
    if (!t) return;
    if (t.step >= TUTORIAL.length - 1) return this.endTutorial(true);
    t.step++;
    this.audio.play('research');
    this.bump();
  }
  private tutorialTick(): void {
    const t = this.tutorial;
    if (!t || !this.renderer) return;
    const c = this.renderer.camera;
    if (!t.camMoved && (Math.hypot(c.x - t.cam0.x, c.y - t.cam0.y) > 120 || Math.abs(c.zoom / t.cam0.zoom - 1) > 0.25)) t.camMoved = true;
    // completing a later step first (e.g. selling before opening stats) skips ahead naturally, one step per tick
    const step = TUTORIAL[t.step];
    t.focus = step.focus?.(this) ?? null;
    if (!step.manual && step.check(this)) this.nextTutorialStep();
  }

  async save(name = this.saveName): Promise<void> {
    name = name.trim() || this.saveName;
    const t0 = performance.now();
    try {
      await writeSave(this.serialize(name));
    } catch (e) {
      this.notify('warn', `Save failed: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }
    this.saveName = name;
    this.lastSaved = Date.now();
    this.savedTick = this.world.tick;
    this.editsSinceSave = 0;
    this.notify('good', `Saved “${name}” (${Math.round(performance.now() - t0)} ms)`);
  }
  /** periodic background save into "<name> (autosave)"; never overwrites the player's own slot */
  async autosave(force = false): Promise<void> {
    const min = getAutosaveMinutes();
    if (this.destroyed || (!force && (!min || !this.unsaved || Date.now() - Math.max(this.lastAutosave, this.lastSaved) < min * 60_000))) return;
    if (this.world.tick < 60 * 60) return; // nothing worth keeping in the first minute
    try {
      await writeSave(this.serialize(this.saveName + AUTOSAVE_SUFFIX));
      this.lastAutosave = Date.now();
      await pruneAutosaves();
      this.bump();
    } catch {
      /* storage full or unavailable: the manual save will report it */
    }
  }
  private serialize(name: string) {
    const s = serializeWorld(this.world, name);
    s.ui = { tutorialStep: this.tutorial?.step, megaAck: this.megaAck || undefined };
    return s;
  }
  exportFile(): void {
    exportSave(this.serialize(this.saveName));
    this.notify('good', `Exported “${this.saveName}” as a file`);
  }

  // ------------------------------------------------------------------ placement preview
  /** footprint origin so the cursor sits over the building's centre */
  originFor(kind: string, x: number, y: number, rot: Dir): [number, number] {
    const { w, h } = footprint(BUILDING[kind], rot);
    return [x - Math.floor((w - 1) / 2), y - Math.floor((h - 1) / 2)];
  }

  /** A dragged belt/pipe line. For belts, dragging onto a machine means "feed it", so the trailing tiles the machine occupies are dropped. */
  linePath(kind: string, a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number; dir: Dir }[] {
    const w = this.world;
    const trim = (path: { x: number; y: number; dir: Dir }[]) => {
      let trimmed = false;
      while (isBeltKind(kind) && path.length > 1) {
        const last = path[path.length - 1], ex = w.entityAt(last.x, last.y);
        if (!ex || w.belts.has(ex) || w.tunnels.has(ex)) break;
        path.pop();
        trimmed = true;
      }
      return trimmed;
    };
    const path = this.beltPath(a, b);
    if (!trim(path)) return path;
    // ended on a machine: if the default L shape meets it away from an input, try the other corner
    const end = path[path.length - 1];
    if (!feedProblem(w, end.x, end.y, end.dir)) return path;
    const alt = this.beltPath(a, b, !(Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)));
    trim(alt);
    const e2 = alt[alt.length - 1];
    const clear = alt.every((p) => !w.entityAt(p.x, p.y) || w.belts.has(w.entityAt(p.x, p.y)));
    return clear && !feedProblem(w, e2.x, e2.y, e2.dir) ? alt : path;
  }

  /** L-shaped belt path from a to b: travel along the longer axis first. */
  beltPath(a: { x: number; y: number }, b: { x: number; y: number }, xFirst?: boolean): { x: number; y: number; dir: Dir }[] {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx === 0 && dy === 0) return [{ x: a.x, y: a.y, dir: this.rot }];
    const out: { x: number; y: number; dir: Dir }[] = [];
    xFirst ??= Math.abs(dx) >= Math.abs(dy);
    const dirX: Dir = dx >= 0 ? 0 : 2, dirY: Dir = dy >= 0 ? 1 : 3;
    let x = a.x, y = a.y;
    const legs: [Dir, number][] = xFirst ? [[dirX, Math.abs(dx)], [dirY, Math.abs(dy)]] : [[dirY, Math.abs(dy)], [dirX, Math.abs(dx)]];
    for (const [d, n] of legs) {
      for (let k = 0; k < n; k++) {
        out.push({ x, y, dir: d });
        x += DX[d];
        y += DY[d];
      }
    }
    const last = out.length ? out[out.length - 1].dir : this.rot;
    out.push({ x, y, dir: last });
    return out;
  }

  private updatePreview(): void {
    const pv = this.renderer.preview;
    const w = this.world;
    pv.hover = this.hover;
    pv.ghosts = [];
    pv.demolish = [];
    pv.copy = null;
    pv.marker = this.tutorial?.focus ?? null;
    pv.selected = this.selected;
    pv.showPorts = false;
    this.placement = null;
    const tool = this.tool;
    if (tool.type === 'build' && this.hover) {
      if (isLineKind(tool.kind)) {
        const kind = tool.kind;
        const belt = isBeltKind(kind);
        const path = this.input.dragStart ? this.linePath(kind, this.input.dragStart, this.hover) : [{ ...this.hover, dir: this.rot }];
        let cost = 0, count = 0, trees = 0, reason = '';
        const ghosts: Ghost[] = [];
        for (const p of path) {
          const ex = w.entityAt(p.x, p.y);
          if (!belt && w.tf.get(ex)?.kind === kind) {
            ghosts.push({ kind, x: p.x, y: p.y, rot: p.dir, ok: true });
            continue;
          }
          if (belt && w.belts.has(ex)) {
            // existing belt: free re-aim, or a tier swap that costs the price difference
            const swap = w.tf.get(ex)!.kind !== kind;
            const why = swap ? w.beltSwapBlocked(ex, kind) : null;
            const diff = swap ? BUILDING[kind].cost - BUILDING[w.tf.get(ex)!.kind].cost : 0;
            const ok = !why && w.canAfford(cost + Math.max(0, diff));
            if (swap && ok) {
              cost += diff;
              count++;
            } else if (why) reason ||= why;
            ghosts.push({ kind, x: p.x, y: p.y, rot: p.dir, ok: !swap || ok });
            continue;
          }
          const chk = w.checkPlacement(kind, p.x, p.y, p.dir);
          const affordable = w.canAfford(cost + chk.cost);
          const ok = chk.tiles.every((t) => t.ok) && affordable;
          if (ok) {
            cost += chk.cost;
            count++;
            trees += chk.trees;
          } else reason ||= chk.reason || 'Insufficient credits';
          ghosts.push({ kind, x: p.x, y: p.y, rot: p.dir, ok });
        }
        pv.ghosts = ghosts;
        const end = path[path.length - 1];
        const warn = belt && end ? feedProblem(w, end.x, end.y, end.dir) ?? undefined : undefined;
        this.placement = { cost, ok: count > 0 || ghosts.every((g) => g.ok), reason, count, trees, leveled: 0, warn };
      } else {
        const [x, y] = this.originFor(tool.kind, this.hover.x, this.hover.y, this.rot);
        const chk = w.checkPlacement(tool.kind, x, y, this.rot);
        pv.ghosts = [{ kind: tool.kind, x, y, rot: this.rot, ok: chk.ok }];
        pv.showPorts = true;
        this.placement = { cost: chk.cost, ok: chk.ok, reason: chk.reason, count: 1, trees: chk.trees, leveled: chk.leveled };
      }
    } else if (tool.type === 'demolish') {
      pv.demolish = this.input.demolishTargets();
    } else if (tool.type === 'copy') {
      pv.copy = this.input.rectTiles();
    } else if (tool.type === 'paste' && this.blueprint) {
      const o = this.pasteOrigin();
      if (o) {
        const ghosts: Ghost[] = [];
        let cost = 0, count = 0, reason = '';
        for (const p of blueprintPlacements(this.blueprint, o.x, o.y)) {
          const chk = w.checkPlacement(p.kind, p.wx, p.wy, p.rot);
          const ok = chk.tiles.every((t) => t.ok) && (chk.ok || chk.reason.startsWith('Insufficient'));
          if (ok) {
            cost += chk.cost;
            count++;
          } else reason ||= chk.reason;
          ghosts.push({ kind: p.kind, x: p.wx, y: p.wy, rot: p.rot, ok });
        }
        pv.ghosts = ghosts;
        const afford = w.canAfford(cost);
        this.placement = { cost, ok: count > 0 && afford, reason: afford ? reason : 'Insufficient credits', count, trees: 0, leveled: 0 };
      }
    }
  }

  milestoneList() {
    return MILESTONES;
  }
}
