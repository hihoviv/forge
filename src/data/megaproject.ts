/** The end-game Grand Observatory: built in stages by delivering goods to the construction site. */
export interface MegaStage {
  name: string;
  description: string;
  needs: Record<string, number>;
  /** credits paid when the stage completes (career) */
  reward: number;
}

export const MEGA_STAGES: MegaStage[] = [
  { name: 'Foundations', description: 'Pour the plinth and anchor the steel ring beam.', needs: { concrete: 300, steel_plate: 200 }, reward: 15000 },
  { name: 'Superstructure', description: 'Raise the drum walls on reinforced frames clad in aluminium.', needs: { frame: 120, aluminum_sheet: 200 }, reward: 25000 },
  { name: 'Instruments', description: 'Fibre-linked sensors, control racks and the observation displays.', needs: { optical_fiber: 200, control_unit: 60, display: 40 }, reward: 40000 },
  { name: 'Telescope Drive', description: 'Servo mounts and robotic handlers to aim the great mirror.', needs: { servo: 40, robot: 10 }, reward: 100000 },
];

export interface MegaState {
  /** stages completed so far (MEGA_STAGES.length = finished) */
  stage: number;
  /** delivered toward the current stage */
  delivered: Record<string, number>;
  /** tick the observatory was completed, or -1 */
  completedAt: number;
}

export function newMegaState(): MegaState {
  return { stage: 0, delivered: {}, completedAt: -1 };
}
