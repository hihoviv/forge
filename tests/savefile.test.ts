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
