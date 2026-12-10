// Builds one seeded mountain pass: nine regions walled off from each other except
// for pass gates, terrain scattered per region, carved trails joining the gates,
// and the quest's furniture placed where the climb can reach it in order.
import { MAP_W, MAP_H, REGION_W, REGION_H, REGIONS, SOLID, regionCell, regionAt } from './regions.js';
import { createRng } from './rng.js';

export const GEAR_KINDS = ['rope', 'lantern', 'cloak', 'ward', 'oil'];
export const GEAR_GLYPH = { rope: 'r', lantern: 'l', cloak: 'c', ward: 'w', oil: 'f' };
export const GEAR_NAME = {
  rope: 'Rope',
  lantern: 'Lantern',
  cloak: 'Warm Cloak',
  ward: 'Ward Charm',
  oil: 'Beast-bane Oil',
};
export const GEAR_EFFECT = {
  rope: 'cross chasms; snare a foe',
  lantern: 'see far in the Dark Hollow',
  cloak: 'no cold damage in snow',
  ward: 'curse turned aside; scare wraiths',
  oil: 'ignite a beast or wolf',
};
/** Regions (0-based) each gear kind may be seeded into: always before where it is needed. */
const GEAR_REGIONS = { rope: [1, 2], lantern: [2, 3], cloak: [3, 4], ward: [4, 5], oil: [5, 7] };
const CLUE_REGIONS = [2, 3, 4];

function blankTiles() {
  const tiles = [];
  for (let y = 0; y < MAP_H; y += 1) tiles.push(new Array(MAP_W).fill('#'));
  return tiles;
}

function regionOrigin(index) {
  const { col, row } = regionCell(index);
  return { x: col * REGION_W, y: row * REGION_H };
}

function carve(tiles, x, y, glyph) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
  tiles[y][x] = glyph;
}

/**
 * Carve a trail between two points along a cheapest path: open ground is free,
 * soft terrain costs a little (and is cleared), a chasm costs a lot (and becomes
 * a narrow ledge only where the trail must cross). Guarantees the trail connects.
 */
function carveTrail(tiles, from, to, ground) {
  const key = (x, y) => `${x},${y}`;
  const dist = new Map([[key(from.x, from.y), 0]]);
  const prev = new Map();
  const buckets = new Map([[0, [from]]]);
  let current = 0;
  let remaining = 1;
  const costOf = (x, y) => {
    const t = tiles[y][x];
    if (t === '~') return 40;
    if (t === '#' || t === 'T' || t === '^' || t === 'o') return 4;
    return 1;
  };
  while (remaining > 0) {
    const bucket = buckets.get(current);
    if (!bucket || bucket.length === 0) {
      current += 1;
      continue;
    }
    const cur = bucket.pop();
    remaining -= 1;
    if (dist.get(key(cur.x, cur.y)) < current) continue;
    if (cur.x === to.x && cur.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const cost = current + costOf(nx, ny);
      if (cost < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), cost);
        prev.set(key(nx, ny), cur);
        if (!buckets.has(cost)) buckets.set(cost, []);
        buckets.get(cost).push({ x: nx, y: ny });
        remaining += 1;
      }
    }
  }
  let node = to;
  while (node) {
    const t = tiles[node.y][node.x];
    if (t === '#' || t === 'T' || t === '^' || t === 'o' || t === '~') tiles[node.y][node.x] = ground;
    node = prev.get(key(node.x, node.y));
  }
}

/** Open floor tiles inside a region, away from its border. */
function openTiles(tiles, region, rng) {
  const { x: ox, y: oy } = regionOrigin(region);
  const spots = [];
  for (let y = oy + 2; y < oy + REGION_H - 2; y += 1) {
    for (let x = ox + 2; x < ox + REGION_W - 2; x += 1) {
      if (!SOLID.has(tiles[y][x]) && tiles[y][x] !== '~') spots.push({ x, y });
    }
  }
  return rng.shuffle(spots);
}

/** Gate positions: one seeded opening on each shared border between neighbour regions. */
function placeGates(tiles, rng) {
  const gates = [];
  for (let index = 0; index < 9; index += 1) {
    const { col, row } = regionCell(index);
    const { x: ox, y: oy } = regionOrigin(index);
    if (col < 2) {
      const gy = oy + rng.range(3, REGION_H - 4);
      carve(tiles, ox + REGION_W - 1, gy, '+');
      carve(tiles, ox + REGION_W, gy, '+');
      gates.push({ a: index, b: index + 1, x: ox + REGION_W - 1, y: gy });
    }
    if (row < 2) {
      const gx = ox + rng.range(3, REGION_W - 4);
      carve(tiles, gx, oy + REGION_H - 1, '+');
      carve(tiles, gx, oy + REGION_H, '+');
      gates.push({ a: index, b: index + 3, x: gx, y: oy + REGION_H - 1 });
    }
  }
  return gates;
}

function fillRegion(tiles, index, rng) {
  const region = REGIONS[index];
  const { x: ox, y: oy } = regionOrigin(index);
  for (let y = oy; y < oy + REGION_H; y += 1) {
    for (let x = ox; x < ox + REGION_W; x += 1) {
      const border = x === ox || y === oy || x === ox + REGION_W - 1 || y === oy + REGION_H - 1;
      if (border) {
        tiles[y][x] = '#';
      } else if (rng.chance(0.24)) {
        tiles[y][x] = rng.pick(region.scatter);
      } else {
        tiles[y][x] = region.ground;
      }
    }
  }
  if (region.chasm) {
    // A crack down the middle; one narrow ledge at the bottom is the rope-less way round.
    const cx = ox + Math.floor(REGION_W / 2);
    for (let y = oy + 1; y < oy + REGION_H - 2; y += 1) {
      tiles[y][cx] = '~';
      tiles[y][cx + 1] = '~';
    }
    tiles[oy + REGION_H - 2][cx] = '.';
    tiles[oy + REGION_H - 2][cx + 1] = '.';
  }
  if (index === 8) {
    // A summit crack beside the den: the shove tactic's stage.
    const cx = ox + REGION_W - 5;
    for (let y = oy + 2; y < oy + REGION_H - 3; y += 1) tiles[y][cx] = '~';
  }
}

/** BFS reachability over tiles a rope-less walker can cross. */
export function reachableFrom(tiles, start) {
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  while (queue.length > 0) {
    const { x, y } = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      const t = tiles[ny][nx];
      if (SOLID.has(t) || t === '~') continue;
      seen.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

function placeEnemies(tiles, rng) {
  const plan = [
    { kind: 'wolf', region: 1 },
    { kind: 'wolf', region: 5 },
    { kind: 'wolf', region: 7 },
    { kind: 'wolf', region: 7 },
    { kind: 'wraith', region: 4 },
    { kind: 'wraith', region: 6 },
    { kind: 'wraith', region: 6 },
  ];
  const enemies = [];
  for (const { kind, region } of plan) {
    const spot = openTiles(tiles, region, rng)[0];
    if (spot) enemies.push({ kind, x: spot.x, y: spot.y, region });
  }
  return enemies;
}

/** Build the whole pass for a seed. Pure and deterministic. */
export function buildWorld(seed) {
  const rng = createRng(`world:${seed}`);
  const tiles = blankTiles();
  for (let index = 0; index < 9; index += 1) fillRegion(tiles, index, rng);
  const gates = placeGates(tiles, rng);

  // Trails: join every gate to its region's centre so the pass always walks through.
  const centres = [];
  for (let index = 0; index < 9; index += 1) {
    const { x: ox, y: oy } = regionOrigin(index);
    centres.push({ x: ox + Math.floor(REGION_W / 2), y: oy + Math.floor(REGION_H / 2) });
  }
  for (const gate of gates) {
    carveTrail(tiles, centres[gate.a], { x: gate.x, y: gate.y }, REGIONS[gate.a].ground);
    const bx = gate.b === gate.a + 1 ? gate.x + 1 : gate.x;
    const by = gate.b === gate.a + 3 ? gate.y + 1 : gate.y;
    carveTrail(tiles, centres[gate.b], { x: bx, y: by }, REGIONS[gate.b].ground);
  }

  const quest = rng.pick(['relic', 'curse', 'beast']);

  // Fixed furniture: home, shrine, vault, den.
  const homeSpots = openTiles(tiles, 0, rng);
  const home = homeSpots[0];
  tiles[home.y][home.x] = 'H';
  const start = homeSpots[1] || { x: home.x + 1, y: home.y };
  const shrine = openTiles(tiles, 6, rng)[0];
  tiles[shrine.y][shrine.x] = 'S';
  const vault = openTiles(tiles, 8, rng)[0];
  tiles[vault.y][vault.x] = 'V';
  const denSpots = openTiles(tiles, 8, rng).filter((s) => Math.abs(s.x - vault.x) + Math.abs(s.y - vault.y) > 4);
  const den = denSpots[0] || openTiles(tiles, 8, rng)[1];
  tiles[den.y][den.x] = 'D';
  if (quest === 'relic') tiles[vault.y][vault.x] = '&';

  // Gear and the clue stone, seeded into their allowed regions.
  const gearTiles = [];
  for (const kind of GEAR_KINDS) {
    const region = rng.pick(GEAR_REGIONS[kind]);
    const spot = openTiles(tiles, region, rng).find(
      (s) => !gearTiles.some((g) => g.x === s.x && g.y === s.y),
    );
    if (spot) {
      tiles[spot.y][spot.x] = GEAR_GLYPH[kind];
      gearTiles.push({ kind, x: spot.x, y: spot.y, region });
    }
  }
  const clueRegion = rng.pick(CLUE_REGIONS);
  const clueSpot = openTiles(tiles, clueRegion, rng).find(
    (s) => !gearTiles.some((g) => g.x === s.x && g.y === s.y),
  );
  tiles[clueSpot.y][clueSpot.x] = '!';

  // Trail rations: a little healing scattered along the climb.
  const rations = [];
  for (const region of [0, 2, 4, 6, 7]) {
    const spot = openTiles(tiles, region, rng).find(
      (s) => tiles[s.y][s.x] !== '!' && !gearTiles.some((g) => g.x === s.x && g.y === s.y),
    );
    if (spot) {
      tiles[spot.y][spot.x] = 'F';
      rations.push({ x: spot.x, y: spot.y, region });
    }
  }

  const enemies = placeEnemies(tiles, rng);
  enemies.push({ kind: 'beast', x: den.x, y: den.y, region: 8 });

  // Repair: every key point must be walkable from the trailhead without a rope.
  // Home is a key point too: the run is won by stepping back onto it.
  const keyPoints = [home, shrine, vault, den, clueSpot, ...gearTiles, ...gates.map((g) => ({ x: g.x, y: g.y }))];
  let seen = reachableFrom(tiles, start);
  for (const point of keyPoints) {
    if (!seen.has(`${point.x},${point.y}`)) {
      carveTrail(tiles, start, point, '.');
      seen = reachableFrom(tiles, start);
    }
  }
  // Carving may have overwritten furniture glyphs; restamp them.
  tiles[home.y][home.x] = 'H';
  tiles[shrine.y][shrine.x] = 'S';
  tiles[den.y][den.x] = 'D';
  tiles[vault.y][vault.x] = quest === 'relic' ? '&' : 'V';
  tiles[clueSpot.y][clueSpot.x] = '!';
  for (const g of gearTiles) tiles[g.y][g.x] = GEAR_GLYPH[g.kind];
  for (const r of rations) tiles[r.y][r.x] = 'F';

  const rockslideGate = gates.find((g) => (g.a === 4 && g.b === 5) || (g.a === 5 && g.b === 4));

  return {
    seed,
    tiles,
    quest,
    start,
    home,
    shrine,
    vault,
    den,
    clue: { x: clueSpot.x, y: clueSpot.y, region: clueRegion },
    gearTiles,
    rations,
    enemies,
    gates,
    rockslideGate,
    regionOf: (x, y) => regionAt(x, y),
  };
}
