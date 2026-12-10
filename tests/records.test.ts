import { describe, expect, it } from 'vitest';
import { loadRecords, recordWin } from '../src/game/records';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('scenario personal bests', () => {
  it('keeps the fastest win', () => {
    const s = mem();
    expect(recordWin('first_shift', 900, s)).toBe(true);
    expect(recordWin('first_shift', 950, s)).toBe(false);
    expect(recordWin('first_shift', 700.4, s)).toBe(true);
    expect(loadRecords(s)).toEqual({ first_shift: 700 });
  });
  it('ignores corrupt storage', () => {
    const s = mem();
    s.setItem('forge.scenarioBest', '[1,2]');
    expect(loadRecords(s)).toEqual({});
    s.setItem('forge.scenarioBest', '{"a":"x","b":5}');
    expect(loadRecords(s)).toEqual({ b: 5 });
  });
});
