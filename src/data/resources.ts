/** Natural resource deposits that can appear in the world. */
export interface ResourceDef {
  /** 1-based index stored in terrain.resource */
  index: number;
  id: string;
  name: string;
  /** item produced when mined (null = cannot be mined by drills, e.g. oil) */
  item: string | null;
  color: string;
  color2: string;
  /** deposits per 256x256 map */
  deposits: number;
  /** tile richness range (units per tile at deposit centre) */
  richness: [number, number];
  radius: [number, number];
}

export const RESOURCES: ResourceDef[] = [
  { index: 1, id: 'iron', name: 'Iron Ore', item: 'iron_ore', color: '#7a5a4e', color2: '#c48a6c', deposits: 14, richness: [900, 2200], radius: [5, 9] },
  { index: 2, id: 'copper', name: 'Copper Ore', item: 'copper_ore', color: '#b0643a', color2: '#4fc7a6', deposits: 12, richness: [800, 2000], radius: [4, 8] },
  { index: 3, id: 'coal', name: 'Coal', item: 'coal', color: '#1e1e22', color2: '#4a4a55', deposits: 12, richness: [800, 2000], radius: [4, 8] },
  { index: 4, id: 'stone', name: 'Stone', item: 'stone', color: '#8f8b82', color2: '#c9c4b6', deposits: 10, richness: [700, 1600], radius: [4, 7] },
  { index: 5, id: 'sand', name: 'Sand', item: 'sand', color: '#cdb57a', color2: '#f0e2b2', deposits: 8, richness: [600, 1400], radius: [4, 8] },
  { index: 6, id: 'bauxite', name: 'Bauxite', item: 'bauxite', color: '#a24d33', color2: '#e5a476', deposits: 6, richness: [600, 1500], radius: [3, 6] },
  { index: 7, id: 'quartz', name: 'Quartz', item: 'quartz', color: '#c9d8e4', color2: '#ffffff', deposits: 6, richness: [500, 1200], radius: [3, 5] },
  { index: 8, id: 'rare', name: 'Rare Minerals', item: 'rare_ore', color: '#6a3fa0', color2: '#d4a6ff', deposits: 4, richness: [300, 800], radius: [2, 4] },
  { index: 9, id: 'oil', name: 'Crude Oil Seep', item: null, color: '#111015', color2: '#3b2e4a', deposits: 7, richness: [5000, 12000], radius: [1, 2] },
];

export const RESOURCE_BY_INDEX: (ResourceDef | undefined)[] = [];
for (const r of RESOURCES) RESOURCE_BY_INDEX[r.index] = r;
export const RESOURCE_BY_ID: Record<string, ResourceDef> = Object.fromEntries(RESOURCES.map((r) => [r.id, r]));
