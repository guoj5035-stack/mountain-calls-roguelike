// The nine regions of the pass: names, terrain flavour, hazards and colours.
// The pass is a 3x3 grid of regions; region 1 (top left) is the trailhead you start
// from and must return to, region 9 (bottom right) is the summit.

export const REGION_W = 18;
export const REGION_H = 11;
export const MAP_W = REGION_W * 3;
export const MAP_H = REGION_H * 3;

/** Region index 0..8 -> its cell in the 3x3 grid. */
export function regionCell(index) {
  return { col: index % 3, row: Math.floor(index / 3) };
}

/** Which region a map tile belongs to. */
export function regionAt(x, y) {
  const col = Math.min(2, Math.max(0, Math.floor(x / REGION_W)));
  const row = Math.min(2, Math.max(0, Math.floor(y / REGION_H)));
  return row * 3 + col;
}

export const REGIONS = [
  {
    name: 'Trailhead Pines',
    ground: '.',
    scatter: ['T', 'T', ',', 'o'],
    groundColor: '#7fae6e',
    note: 'Home. The trailhead shrine marks where a run begins and ends.',
  },
  {
    name: 'Scree Slope',
    ground: ':',
    scatter: ['^', 'o', ':', ':'],
    groundColor: '#b8a888',
    note: 'Loose stone underfoot. Wolves den among the crags.',
  },
  {
    name: 'High Meadow',
    ground: ',',
    scatter: [',', 'T', ',', 'o'],
    groundColor: '#a8c686',
    note: 'Open grass and a long view of the summit.',
  },
  {
    name: 'Chasm Edge',
    ground: '.',
    scatter: ['^', 'o', '.', ':'],
    groundColor: '#9a8f7a',
    chasm: true,
    note: 'A crack splits the pass. A rope crosses it; the ledge is the slow way.',
  },
  {
    name: 'Dark Hollow',
    ground: '.',
    scatter: ['^', '^', 'o', '.'],
    groundColor: '#6b7a8f',
    dark: true,
    note: 'Light dies here. Without a lantern you see only a few steps.',
  },
  {
    name: 'Frozen Tarn',
    ground: '*',
    scatter: ['*', '*', '^', 'o'],
    groundColor: '#cfe8f5',
    cold: true,
    note: 'Bitter cold. A warm cloak keeps the frost off your bones.',
  },
  {
    name: 'Old Shrine',
    ground: '.',
    scatter: ['T', 'o', '.', '^'],
    groundColor: '#8f7fae',
    cursed: true,
    note: 'A curse hangs over the old shrine. A ward charm turns it aside.',
  },
  {
    name: 'Thorn Scrub',
    ground: ',',
    scatter: ['T', 'T', ',', '^'],
    groundColor: '#7d9b5e',
    note: 'Thorn scrub and wolf tracks, thickening toward the den.',
  },
  {
    name: 'Summit Cairn',
    ground: '*',
    scatter: ['^', '*', 'o', '^'],
    groundColor: '#d8e6f0',
    cold: true,
    note: 'The summit: a vault, a den, and the end of the climb.',
  },
];

/** Tile glyphs that block movement outright. */
export const SOLID = new Set(['#', 'T', '^', 'o', 'R']);

/** Glyphs a shoved enemy can be pushed into for a fall. */
export const HAZARD_FALL = new Set(['~']);

/** Colours per glyph, calm pass and storm pass. */
export const GLYPH_COLORS = {
  '@': '#ffd75e',
  '#': '#5a6274',
  T: '#3f7d44',
  '^': '#8b93a3',
  o: '#a9b2c1',
  '~': '#4a2c5a',
  '*': '#eaf6ff',
  ':': '#c9b896',
  ',': '#9dc08b',
  '.': '#c8cfd8',
  '+': '#e8b34b',
  '!': '#ffe27a',
  H: '#ffd75e',
  S: '#c9a7ff',
  V: '#f2c94c',
  D: '#e5534b',
  '&': '#ffe27a',
  r: '#e8b34b',
  l: '#ffe9a3',
  c: '#7fd4c1',
  w: '#c9a7ff',
  f: '#ff9d5c',
  W: '#ff7a6e',
  X: '#b18cff',
  B: '#ff4d4d',
  R: '#9a6a4a',
  F: '#a3e635',
};

export const STORM_TINT = '#2a3550';
