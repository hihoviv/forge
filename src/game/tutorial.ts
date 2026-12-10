import { RESOURCES } from '../data/resources';
import type { Game } from './game';

/** One guided step. `check` reads real game state; the step completes as soon as it returns true. */
export interface TutStep {
  id: string;
  title: string;
  body: string;
  /** CSS selector of UI elements to glow (first match that exists) */
  highlight?: string;
  /** world tiles to mark and the "Show me" target */
  focus?: (g: Game) => { x: number; y: number; w: number; h: number } | null;
  check: (g: Game) => boolean;
  /** steps the player finishes by reading: show a Next button */
  manual?: boolean;
}

const resIndex = (id: string) => RESOURCES.find((r) => r.id === id)!.index;

/** nearest 3x3 drill spot fully on a resource and free to build, else the nearest tile of it */
export function nearestDeposit(g: Game, res: string): { x: number; y: number } | null {
  const w = g.world, T = w.terrain, ri = resIndex(res);
  const on = (x: number, y: number) => w.inBounds(x, y) && T.resource[w.idx(x, y)] === ri && T.amount[w.idx(x, y)] > 0;
  type P = { x: number; y: number; d: number } | null;
  let best: P = null as P, any: P = null as P;
  for (let i = 0; i < T.resource.length; i++) {
    if (T.resource[i] !== ri || T.amount[i] <= 0) continue;
    const x = i % w.size, y = (i / w.size) | 0;
    const d = Math.abs(x - T.spawnX) + Math.abs(y - T.spawnY);
    if (!any || d < any.d) any = { x, y, d };
    if (best && d >= best.d) continue;
    let full = true;
    for (let dy = -1; dy <= 1 && full; dy++) for (let dx = -1; dx <= 1 && full; dx++) full = on(x + dx, y + dy) && !w.entityAt(x + dx, y + dy);
    if (full) best = { x, y, d };
  }
  return best ?? any;
}

/** does a built drill sit on this resource? */
export function drillOn(g: Game, res: string): boolean {
  const w = g.world, T = w.terrain, ri = resIndex(res);
  for (const e of w.drills.keys()) {
    const t = w.tf.get(e)!;
    for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) if (T.resource[w.idx(t.x + dx, t.y + dy)] === ri) return true;
  }
  return false;
}

const around = (p: { x: number; y: number } | null) => (p ? { x: p.x - 1, y: p.y - 1, w: 3, h: 3 } : null);
const count = (g: Game, kind: string) => [...g.world.tf.values()].filter((t) => t.kind === kind).length;

function terminalBox(g: Game) {
  for (const t of g.world.tf.values()) if (t.kind === 'terminal') return { x: t.x, y: t.y, w: t.w, h: t.h };
  return null;
}

export const TUTORIAL: TutStep[] = [
  {
    id: 'camera',
    title: 'Look around',
    body: 'Drag with the left (or right) mouse button to move the camera, and scroll to zoom. WASD and the arrow keys pan too.',
    check: (g) => g.tutorial!.camMoved,
  },
  {
    id: 'pick_drill',
    title: 'Pick a drill',
    body: 'Everything starts with raw material. Open the Extraction tab in the build bar and choose the Excavator Drill (hotkey 3).',
    highlight: '[data-kind="drill"], [data-cat="extraction"]',
    check: (g) => g.tool.type === 'build' && g.tool.kind === 'drill',
  },
  {
    id: 'iron_drill',
    title: 'Mine iron ore',
    body: 'Place the drill on the reddish-brown iron deposit marked in blue. Press R to rotate it first: the arrow on the ghost shows where ore will come out.',
    focus: (g) => around(nearestDeposit(g, 'iron')),
    check: (g) => drillOn(g, 'iron'),
  },
  {
    id: 'coal_drill',
    title: 'Mine coal',
    body: 'Furnaces burn coal. Place a second drill on the dark coal deposit.',
    focus: (g) => around(nearestDeposit(g, 'coal')),
    check: (g) => drillOn(g, 'coal'),
  },
  {
    id: 'furnace',
    title: 'Build a Blast Furnace',
    body: 'Open the Production tab and place a Blast Furnace (hotkey 4) between your two drills. It smelts ore into ingots.',
    highlight: '[data-kind="furnace"], [data-cat="production"]',
    check: (g) => count(g, 'furnace') > 0,
  },
  {
    id: 'belts',
    title: 'Connect them with belts',
    body: 'Choose the Conveyor Belt (hotkey 1) and drag from each drill’s output arrow to the furnace. Belts follow your drag in an L shape. Click any building to see its ports and what it is waiting for.',
    highlight: '[data-kind="belt"], [data-cat="logistics"]',
    check: (g) => (g.world.stats.producedTotal.iron_ingot ?? 0) > 0,
  },
  {
    id: 'ship',
    title: 'Sell your ingots',
    body: 'Belt the furnace output into the Freight Terminal (marked) — it buys everything delivered to it. Income is how you pay for expansion.',
    focus: terminalBox,
    check: (g) => g.world.stats.revenueTotal > 0,
  },
  {
    id: 'stats',
    title: 'Read the numbers',
    body: 'Open Statistics (P) to see production, income and where every item goes. All figures come from the running simulation.',
    highlight: '[data-panel="stats"]',
    check: (g) => g.panel === 'stats',
  },
  {
    id: 'research',
    title: 'Plan ahead with research',
    body: 'Open Research (T). Build an R&D Lab (K), pick a project and deliver its samples to unlock new machines like the Hydraulic Press and power generators.',
    highlight: '[data-panel="research"]',
    check: (g) => g.panel === 'research',
  },
  {
    id: 'done',
    title: 'Your factory, your rules',
    body: 'Follow the Objectives panel for rewards, take Contracts for bonus pay, and use Statistics → Planner to size new lines. The final goal is the Grand Observatory, unlocked by Robotics research. Press ? any time for controls. Good luck!',
    check: () => false,
    manual: true,
  },
];

export interface TutorialState {
  step: number;
  /** current step's world target, refreshed a few times a second */
  focus: { x: number; y: number; w: number; h: number } | null;
  camMoved: boolean;
  cam0: { x: number; y: number; zoom: number };
}

export const TUTORIAL_DONE_KEY = 'forge.tutorialDone';
