import { describe, expect, it } from 'vitest';
import { validateSave } from '../src/persistence/saves';
import { SAVE_VERSION, serializeWorld } from '../src/sim/serialize';
import { flatWorld } from './helpers';

describe('save file import validation', () => {
  it('accepts an exported save and rejects junk or other versions', () => {
    const save = JSON.parse(JSON.stringify(serializeWorld(flatWorld(32, 'career'), 'x')));
    expect(validateSave(save, SAVE_VERSION)).toBeNull();
    expect(validateSave(null, SAVE_VERSION)).toMatch(/Not a FORGE/);
    expect(validateSave({ hello: 1 }, SAVE_VERSION)).toMatch(/Not a FORGE/);
    expect(validateSave([1, 2], SAVE_VERSION)).toMatch(/Not a FORGE/);
    expect(validateSave({ ...save, version: SAVE_VERSION + 1 }, SAVE_VERSION)).toMatch(/different version/);
  });
});

describe('autosave pruning', () => {
  it('keeps the newest autosaves and never touches manual saves', async () => {
    const { excessAutosaves } = await import('../src/persistence/saves');
    const saves = [
      { name: 'My base', savedAt: 1 },
      ...Array.from({ length: 8 }, (_, i) => ({ name: `G${i} (autosave)`, savedAt: 10 + i })),
    ];
    const drop = excessAutosaves(saves, 5);
    expect(drop.sort()).toEqual(['G0 (autosave)', 'G1 (autosave)', 'G2 (autosave)']);
    expect(drop).not.toContain('My base');
  });
});
