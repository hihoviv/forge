/**
 * Challenge scenarios: a fixed world, a starting budget, one measurable goal and a time limit.
 * Progress is always read from real simulation counters (Stats) — never estimated.
 */
export type ScenarioGoal =
  | { type: 'produce'; item: string; amount: number }
  | { type: 'revenue'; amount: number }
  | { type: 'credits'; amount: number };

export interface ScenarioDef {
  id: string;
  name: string;
  description: string;
  seed: number;
  credits: number;
  /** in-game seconds */
  timeLimit: number;
  goal: ScenarioGoal;
  /** research projects already completed at the start */
  research?: string[];
  difficulty: 1 | 2 | 3;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'first_shift',
    name: 'First Shift',
    description: 'A small budget and an order book to fill: press 300 iron plates before the end of the shift.',
    seed: 1207,
    credits: 9000,
    timeLimit: 20 * 60,
    goal: { type: 'produce', item: 'iron_plate', amount: 300 },
    difficulty: 1,
  },
  {
    id: 'cash_flow',
    name: 'Cash Flow',
    description: 'The bank wants to see sales. Earn ¢25,000 in revenue within 30 minutes.',
    seed: 52031,
    credits: 12000,
    timeLimit: 30 * 60,
    goal: { type: 'revenue', amount: 25000 },
    difficulty: 2,
  },
  {
    id: 'circuit_rush',
    name: 'Circuit Rush',
    description: 'You start with the grid and assembly researched. Produce 150 circuit boards in 35 minutes.',
    seed: 88412,
    credits: 22000,
    timeLimit: 35 * 60,
    goal: { type: 'produce', item: 'circuit', amount: 150 },
    research: ['logistics', 'electrification', 'assembly'],
    difficulty: 2,
  },
  {
    id: 'bootstrap',
    name: 'Bootstrap',
    description: 'Almost no money. Grow ¢4,000 into a ¢60,000 balance within 45 minutes.',
    seed: 30307,
    credits: 4000,
    timeLimit: 45 * 60,
    goal: { type: 'credits', amount: 60000 },
    difficulty: 3,
  },
];

export const SCENARIO_BY_ID: Record<string, ScenarioDef> = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));
