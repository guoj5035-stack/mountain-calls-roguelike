// The run itself: state, the turn engine, movement, zone dangers, the changed
// pass, and how a run ends. DOM-free so Node can playtest whole runs.
import { buildWorld, GEAR_GLYPH, GEAR_NAME } from './worldgen.js';
import { REGIONS, SOLID } from './regions.js';
import { makeEnemy, resolveChoice, enemyTurn, ENEMY_TYPES } from './combat.js';
import { questTileEvent } from './quest.js';
import { createRng } from './rng.js';

export const PLAYER_MAX_HP = 12;

export function createGame(seed) {
  const world = buildWorld(seed);
  const state = {
    seed,
    world,
    quest: world.quest,
    rng: createRng(`combat:${seed}`),
    player: { x: world.start.x, y: world.start.y, hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP, braced: false, focus: false },
    gear: new Set(),
    oilSpent: false,
    clueFound: false,
    carryingRelic: false,
    objectiveDone: false,
    storm: false,
    turn: 0,
    log: [],
    regionsVisited: new Set([0]),
    encounter: null,
    outcome: null,
    cause: '',
    kills: 0,
    fleeing: false,
    ropeMessageShown: false,
  };
  state.enemies = world.enemies.map(makeEnemy);
  pushLog(state, 'The mountain calls. Climb the pass, do the quest, come home.');
  pushLog(state, `Quest: ${world.quest === 'relic' ? 'recover the relic' : world.quest === 'curse' ? 'break the curse' : 'drive out the beast'}. Find the carved clue stone.`);
  return state;
}

export function pushLog(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.shift();
}

export function tileAt(state, x, y) {
  return state.world.tiles[y]?.[x] ?? '#';
}

export function enemyAt(state, x, y) {
  return state.enemies.find((e) => e.alive && e.x === x && e.y === y) || null;
}

export function playerRegion(state) {
  return state.world.regionOf(state.player.x, state.player.y);
}

/** How far the player can see right now: darkness and the storm both close in. */
export function sightRadius(state) {
  const region = REGIONS[playerRegion(state)];
  let radius = 9;
  if (region.dark && !state.gear.has('lantern')) radius = 3;
  if (state.storm) radius = Math.max(3, radius - 2);
  return radius;
}

function passable(state, x, y) {
  const t = tileAt(state, x, y);
  if (SOLID.has(t)) return false;
  if (t === '~') return state.gear.has('rope');
  return true;
}

function adjacentEnemy(state) {
  const { x, y } = state.player;
  return (
    enemyAt(state, x + 1, y) || enemyAt(state, x - 1, y) || enemyAt(state, x, y + 1) || enemyAt(state, x, y - 1)
  );
}

function triggerStorm(state) {
  if (state.storm) return;
  state.storm = true;
  const gate = state.world.rockslideGate;
  if (gate) {
    state.world.tiles[gate.y][gate.x] = 'R';
    state.world.tiles[gate.y][gate.x + 1] = 'R';
  }
  // Storm wolves come down into the low regions.
  for (const region of [1, 2]) {
    const spots = [];
    for (let y = 0; y < state.world.tiles.length; y += 1) {
      for (let x = 0; x < state.world.tiles[0].length; x += 1) {
        if (state.world.regionOf(x, y) !== region) continue;
        const t = state.world.tiles[y][x];
        if (!SOLID.has(t) && t !== '~' && !enemyAt(state, x, y)) spots.push({ x, y });
      }
    }
    const spot = spots[state.rng.int(spots.length)];
    if (spot) {
      const wolf = makeEnemy({ kind: 'wolf', x: spot.x, y: spot.y, region });
      state.enemies.push(wolf);
    }
  }
  pushLog(state, 'THE PASS HAS CHANGED — a storm rises, and rockfall seals the Dark Hollow gate.');
  pushLog(state, 'Wolves are coming down. Get home to the Trailhead.');
}

function checkQuestProgress(state) {
  if (state.quest === 'beast' && !state.objectiveDone) {
    const beast = state.enemies.find((e) => e.kind === 'beast');
    if (beast && !beast.alive) {
      state.objectiveDone = true;
      pushLog(state, 'The beast is driven out. The summit is quiet.');
    }
  }
  if (state.objectiveDone) triggerStorm(state);
}

function zoneDamage(state) {
  const region = REGIONS[playerRegion(state)];
  const player = state.player;
  if (region.cold && !state.gear.has('cloak') && state.turn % 3 === 0) {
    player.hp -= 1;
    pushLog(state, 'The cold bites: 1 damage. A warm cloak would stop this.');
    if (player.hp <= 0) state.cause = 'froze in the high snow';
  }
  if (region.cursed && !state.gear.has('ward') && state.turn % 3 === 0) {
    player.hp -= 1;
    pushLog(state, 'The curse gnaws at you: 1 damage. A ward charm would turn it aside.');
    if (player.hp <= 0) state.cause = 'withered under the shrine curse';
  }
}

function onEnterTile(state) {
  const { x, y } = state.player;
  const glyph = tileAt(state, x, y);
  const gearKind = Object.keys(GEAR_GLYPH).find((k) => GEAR_GLYPH[k] === glyph);
  if (gearKind && !state.gear.has(gearKind)) {
    state.gear.add(gearKind);
    state.world.tiles[y][x] = REGIONS[playerRegion(state)].ground;
    pushLog(state, `You take the ${GEAR_NAME[gearKind]}.`);
  }
  if (glyph === 'F') {
    state.world.tiles[y][x] = REGIONS[playerRegion(state)].ground;
    const healed = Math.min(5, state.player.maxHp - state.player.hp);
    state.player.hp += healed;
    pushLog(state, healed > 0 ? `Trail rations: you eat and recover ${healed} HP.` : 'Trail rations: you eat, already hale.');
  }
  const questLine = questTileEvent(state, glyph);
  if (questLine) pushLog(state, questLine);
  if (glyph === '~' && state.gear.has('rope') && !state.ropeMessageShown) {
    state.ropeMessageShown = true;
    pushLog(state, 'Your rope takes your weight across the chasm.');
  }
  state.regionsVisited.add(playerRegion(state));
}

function enemiesAct(state) {
  for (const enemy of state.enemies) {
    if (!enemy.alive || state.player.hp <= 0) continue;
    const dist = Math.abs(enemy.x - state.player.x) + Math.abs(enemy.y - state.player.y);
    const scent = state.carryingRelic && enemy.kind === 'wolf' ? 3 : 0;
    const active = state.encounter === enemy || dist <= ENEMY_TYPES[enemy.kind].sight + scent;
    if (!active) continue;
    const before = enemy.alive;
    for (const line of enemyTurn(state, enemy, state.rng)) pushLog(state, line);
    if (before && !enemy.alive) state.kills += 1;
    if (state.player.hp <= 0 && !state.cause) state.cause = `slain by the ${enemy.name}`;
  }
}

function finishTurn(state) {
  state.turn += 1;
  enemiesAct(state);
  checkQuestProgress(state);
  zoneDamage(state);
  const previousEncounter = state.encounter;
  state.encounter = state.player.hp > 0 ? adjacentEnemy(state) : null;
  // A foe that has just closed in telegraphs its first lunge; after that its
  // intent cycles stalk -> lunge -> recover on its own turns.
  if (state.encounter && state.encounter !== previousEncounter && state.encounter.intent === 'stalk') {
    state.encounter.intent = 'lunge';
  }
  if (state.player.hp <= 0) {
    state.player.hp = 0;
    state.outcome = 'death';
    if (!state.cause) state.cause = 'lost on the pass';
    pushLog(state, 'You fall. The mountain keeps its own.');
  } else if (
    state.objectiveDone &&
    state.player.x === state.world.home.x &&
    state.player.y === state.world.home.y
  ) {
    state.outcome = 'victory';
    pushLog(state, 'Home. The trailhead shrine receives you — quest complete.');
  }
}

/**
 * Apply one player action: {type:'move',dx,dy} | {type:'wait'} | {type:'choice',id}.
 * Movement into an enemy is a strike; in an encounter, movement is a sidestep.
 */
export function applyAction(state, action) {
  if (state.outcome) return;
  const player = state.player;
  if (action.type === 'choice' && state.encounter) {
    const enemy = state.encounter;
    const wasAlive = enemy.alive;
    for (const line of resolveChoice(state, enemy, action.id, state.rng)) pushLog(state, line);
    if (wasAlive && !enemy.alive) state.kills += 1;
    if (action.id === 'flee') {
      const dx = Math.sign(player.x - enemy.x);
      const dy = Math.sign(player.y - enemy.y);
      const nx = player.x + dx;
      const ny = player.y + dy;
      if (passable(state, nx, ny) && !enemyAt(state, nx, ny)) {
        player.x = nx;
        player.y = ny;
        onEnterTile(state);
      }
      if (enemy.alive && state.rng.chance(0.5)) {
        player.hp -= 1;
        pushLog(state, `The ${enemy.name} snaps at your heels: 1 damage.`);
        if (player.hp <= 0) state.cause = `slain fleeing the ${enemy.name}`;
      }
    }
    finishTurn(state);
    return;
  }
  if (action.type === 'move') {
    const nx = player.x + action.dx;
    const ny = player.y + action.dy;
    const bumped = enemyAt(state, nx, ny);
    if (bumped) {
      state.encounter = bumped;
      const wasAlive = bumped.alive;
      for (const line of resolveChoice(state, bumped, 'strike', state.rng)) pushLog(state, line);
      if (wasAlive && !bumped.alive) state.kills += 1;
      finishTurn(state);
      return;
    }
    if (!passable(state, nx, ny)) {
      if (tileAt(state, nx, ny) === '~') pushLog(state, 'The chasm yawns. You need a rope to cross here.');
      return; // bumping a wall costs no turn
    }
    player.x = nx;
    player.y = ny;
    onEnterTile(state);
    finishTurn(state);
    return;
  }
  if (action.type === 'wait') {
    pushLog(state, 'You wait, watching the pass.');
    finishTurn(state);
  }
}

/** Run summary for the end screen. */
export function runSummary(state) {
  return {
    outcome: state.outcome,
    seed: state.seed,
    quest: state.quest,
    turns: state.turn,
    regionsVisited: state.regionsVisited.size,
    kills: state.kills,
    gear: [...state.gear],
    cause: state.cause,
    hpLeft: state.player.hp,
  };
}
