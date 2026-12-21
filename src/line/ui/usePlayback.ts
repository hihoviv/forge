import { useEffect, useState } from 'react';
import { SLICES } from '../engine/simulate';

/** Steps through the slices of a simulated run and stops at the end. */
export function usePlayback(start: number, autoplay = false) {
  const [slice, setSlice] = useState(start);
  const [playing, setPlaying] = useState(() => autoplay && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setSlice((i) => Math.min(SLICES - 1, i + 1)), 80);
    return () => clearInterval(t);
  }, [playing]);
  useEffect(() => { if (slice >= SLICES - 1) setPlaying(false); }, [slice]);
  return {
    slice, playing,
    toggle: () => { if (!playing && slice >= SLICES - 1) setSlice(0); setPlaying(!playing); },
    seek: (i: number) => { setPlaying(false); setSlice(i); },
    restart: () => { setSlice(0); setPlaying(true); },
  };
}
