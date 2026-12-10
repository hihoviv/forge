/// <reference lib="webworker" />
import { generateTerrain } from './worldgen';

/** Worldgen runs off the main thread so the UI stays responsive while a new map is built. */
self.onmessage = (ev: MessageEvent<{ seed: number; size: number }>) => {
  const t0 = performance.now();
  const t = generateTerrain(ev.data.seed, ev.data.size);
  const ms = performance.now() - t0;
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ terrain: t, ms }, [
    t.height.buffer,
    t.ground.buffer,
    t.tree.buffer,
    t.resource.buffer,
    t.amount.buffer,
  ]);
};
