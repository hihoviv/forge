import { useSyncExternalStore } from 'react';
import type { Game } from '../game/game';

/** Re-render when the game bumps its version (≈5 Hz + discrete events). */
export function useGame(game: Game): number {
  return useSyncExternalStore(game.subscribe, game.getVersion);
}
