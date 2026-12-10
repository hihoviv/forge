import { describe, expect, it } from 'vitest';
import { deleteFromLibrary, loadLibrary, sanitizeLibrary, saveToLibrary, suggestName } from '../src/game/blueprintLibrary';
import { captureBlueprint } from '../src/sim/blueprint';
import { flatWorld, must } from './helpers';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('blueprint library', () => {
  it('saves, replaces by name, loads and deletes', () => {
    const w = flatWorld(32, 'sandbox');
    must(w.build('furnace', 4, 4, 0));
    must(w.build('furnace', 4, 8, 0));
    must(w.build('belt', 3, 5, 0));
    const bp = captureBlueprint(w, 0, 0, 12, 12)!;
    expect(suggestName(bp)).toBe('Blast Furnace ×2');
    const s = mem();
    saveToLibrary('Smelters', bp, s);
    saveToLibrary('Other', bp, s);
    expect(loadLibrary(s).map((x) => x.name)).toEqual(['Other', 'Smelters']);
    saveToLibrary('Smelters', bp, s); // replace, moves to front
    expect(loadLibrary(s).map((x) => x.name)).toEqual(['Smelters', 'Other']);
    expect(loadLibrary(s)[0].bp.items.length).toBe(3);
    deleteFromLibrary('Other', s);
    expect(loadLibrary(s).length).toBe(1);
  });

  it('drops junk and unknown buildings', () => {
    expect(sanitizeLibrary('nope')).toEqual([]);
    const out = sanitizeLibrary([
      { name: 'ok', bp: { w: 2, h: 1, items: [{ kind: 'belt', x: 0, y: 0 }, { kind: 'warp_drive', x: 1, y: 0 }] } },
      { name: 'empty', bp: { w: 1, h: 1, items: [{ kind: 'warp_drive', x: 0, y: 0 }] } },
      { bp: {} },
    ]);
    expect(out.length).toBe(1);
    expect(out[0].bp.items.length).toBe(1);
    const s = mem();
    s.setItem('forge.blueprints', '{not json');
    expect(loadLibrary(s)).toEqual([]);
  });
});
