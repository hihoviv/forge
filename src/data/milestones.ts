/** Career objectives. Progress is read from real simulation counters. */
export type MilestoneGoal =
  | { type: 'built'; building: string; count: number }
  | { type: 'produced'; item: string; count: number }
  | { type: 'sold'; amount: number }
  | { type: 'research'; count: number };

export interface MilestoneDef {
  id: string;
  title: string;
  hint: string;
  goal: MilestoneGoal;
  reward: number;
}

export const MILESTONES: MilestoneDef[] = [
  { id: 'm_drill', title: 'Break Ground', hint: 'Place an Excavator Drill on an iron deposit (key 3).', goal: { type: 'built', building: 'drill', count: 1 }, reward: 300 },
  { id: 'm_furnace', title: 'Light the Furnace', hint: 'Build a Blast Furnace and feed it ore and coal by belt.', goal: { type: 'built', building: 'furnace', count: 1 }, reward: 300 },
  { id: 'm_iron20', title: 'First Melt', hint: 'Smelt 20 iron ingots.', goal: { type: 'produced', item: 'iron_ingot', count: 20 }, reward: 800 },
  { id: 'm_sell1k', title: 'Open for Business', hint: 'Earn 1,000 credits from shipments at the Freight Terminal.', goal: { type: 'sold', amount: 1000 }, reward: 1000 },
  { id: 'm_lab', title: 'Applied Science', hint: 'Build an R&D Lab (K), start a project in Research (T) and deliver its samples.', goal: { type: 'research', count: 1 }, reward: 1500 },
  { id: 'm_plates', title: 'Pressing Matters', hint: 'Press 100 iron plates.', goal: { type: 'produced', item: 'iron_plate', count: 100 }, reward: 1500 },
  { id: 'm_copper', title: 'Conductive', hint: 'Smelt 100 copper ingots.', goal: { type: 'produced', item: 'copper_ingot', count: 100 }, reward: 1500 },
  { id: 'm_gears', title: 'Gear Train', hint: 'Produce 50 iron gears.', goal: { type: 'produced', item: 'iron_gear', count: 50 }, reward: 2500 },
  { id: 'm_steel', title: 'Forged in Fire', hint: 'Produce 25 steel ingots.', goal: { type: 'produced', item: 'steel_ingot', count: 25 }, reward: 3000 },
  { id: 'm_power', title: 'Spark of Industry', hint: 'Build a Coal Generator (key 8) and wire it with Power Poles (key 9).', goal: { type: 'built', building: 'generator', count: 1 }, reward: 1500 },
  { id: 'm_circuit', title: 'Integrated', hint: 'Assemble 50 circuit boards in an Assembly Plant (key 0).', goal: { type: 'produced', item: 'circuit', count: 50 }, reward: 4000 },
  { id: 'm_sell25k', title: 'Industrial Concern', hint: 'Earn 25,000 credits from shipments.', goal: { type: 'sold', amount: 25000 }, reward: 5000 },
  { id: 'm_motor', title: 'Prime Mover', hint: 'Assemble 25 electric motors.', goal: { type: 'produced', item: 'motor', count: 25 }, reward: 6000 },
  { id: 'm_display', title: 'High Technology', hint: 'Assemble 10 display panels.', goal: { type: 'produced', item: 'display', count: 10 }, reward: 10000 },
  { id: 'm_robot', title: 'Automaton', hint: 'Assemble a Robotic Unit — frame, two servos and a control unit.', goal: { type: 'produced', item: 'robot', count: 1 }, reward: 25000 },
];
