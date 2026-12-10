// A deterministic autopilot that plays by the real rules: BFS pathfinding to each
// objective and a combat policy that braces, sidesteps, shoves and spends gear.
// The screenshot scenes and the Node playtest both drive the game through it, so
// every staged frame is a state real play reaches.
import { applyAction, enemyAt, tileAt } from './game.js';
import { tileBeyond } from './combat.js';
import { HAZARD_FALL, SOLID } from './regions.js';

const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

function passable(state, x, y) {
  const t = tileAt(state, x, y);
  if (SOLID.has(t)) return false;
  if (t === '~') return state.gear.has('rope');
  return true;
}

function nearEnemy(state, x, y) {
  return DIRS.some((d) => enemyAt(state, x + d.dx, y + d.dy));
}

/** Tiles within the beast's hunting range are dear, unless the beast is the target. */
function beastDanger(state, x, y, target) {
  const beast = state.enemies.find((e) => e.kind === 'beast' && e.alive);
  if (!beast) return 0;
  if (target.x === beast.x && target.y === beast.y) return 0;
  const dist = Math.abs(x - beast.x) + Math.abs(y - beast.y);
  return dist <= 8 ? 30 : 0;
}

/** Dijkstra path from the player to a target tile; tiles beside foes cost extra. */
export function findPath(state, target) {
  const start = { x: state.player.x, y: state.player.y };
  const key = (x, y) => `${x},${y}`;
  const dist = new Map([[key(start.x, start.y), 0]]);
  const prev = new Map();
  // Bucket queue (Dial's algorithm): edge costs are 1 or 7, so buckets stay small.
  const buckets = new Map([[0, [start]]]);
  let currentDist = 0;
  let remaining = 1;
  while (remaining > 0) {
    const bucket = buckets.get(currentDist);
    if (!bucket || bucket.length === 0) {
      currentDist += 1;
      continue;
    }
    const cur = bucket.pop();
    remaining -= 1;
    if (dist.get(key(cur.x, cur.y)) < currentDist) continue;
    if (cur.x === target.x && cur.y === target.y) {
      const path = [];
      let node = cur;
      while (node && !(node.x === start.x && node.y === start.y)) {
        path.unshift(node);
        node = prev.get(key(node.x, node.y));
      }
      return path;
    }
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (!passable(state, nx, ny)) continue;
      if (enemyAt(state, nx, ny) && !(nx === target.x && ny === target.y)) continue;
      const cost = currentDist + 1 + (nearEnemy(state, nx, ny) ? 20 : 0) + beastDanger(state, nx, ny, target);
      if (cost < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), cost);
        prev.set(key(nx, ny), cur);
        if (!buckets.has(cost)) buckets.set(cost, []);
        buckets.get(cost).push({ x: nx, y: ny });
        remaining += 1;
      }
    }
  }
  return null;
}

function moveToward(state, target) {
  const path = findPath(state, target);
  if (!path || path.length === 0) return false;
  const step = path[0];
  applyAction(state, { type: 'move', dx: step.x - state.player.x, dy: step.y - state.player.y });
  return true;
}

function findSidestep(state, enemy) {
  let best = null;
  for (const d of DIRS) {
    const nx = state.player.x + d.dx;
    const ny = state.player.y + d.dy;
    if (!passable(state, nx, ny) || enemyAt(state, nx, ny)) continue;
    const dist = Math.abs(nx - enemy.x) + Math.abs(ny - enemy.y);
    if (dist > 1) return { type: 'move', dx: d.dx, dy: d.dy };
    if (!best) best = { type: 'move', dx: d.dx, dy: d.dy };
  }
  return best;
}

/** A move that lines the enemy up with a chasm behind it, ready for a shove. */
function alignForShove(state, enemy) {
  for (const d of DIRS) {
    const behindX = enemy.x + d.dx;
    const behindY = enemy.y + d.dy;
    if (!HAZARD_FALL.has(tileAt(state, behindX, behindY))) continue;
    const standX = enemy.x - d.dx;
    const standY = enemy.y - d.dy;
    if (state.player.x === standX && state.player.y === standY) return null;
    if (!passable(state, standX, standY) || enemyAt(state, standX, standY)) continue;
    const step = DIRS.find(
      (s) => state.player.x + s.dx === standX && state.player.y + s.dy === standY,
    );
    if (step) return { type: 'move', dx: step.dx, dy: step.dy };
  }
  return null;
}

/** The autopilot's answer to an encounter: use terrain and gear, respect the lunge. */
export function combatAction(state) {
  const enemy = state.encounter;
  const player = state.player;
  if (HAZARD_FALL.has(tileBeyond(state, enemy))) return { type: 'choice', id: 'shove' };
  if (player.hp <= 3 && enemy.hp > 5 && enemy.kind !== 'beast') return { type: 'choice', id: 'flee' };
  if (enemy.kind === 'beast' && state.gear.has('oil') && !state.oilSpent) return { type: 'choice', id: 'oil' };
  if (enemy.kind === 'wraith' && state.gear.has('ward')) return { type: 'choice', id: 'ward' };
  if (enemy.intent === 'lunge') {
    if (player.hp <= 6) return { type: 'choice', id: 'brace' };
    const sidestep = findSidestep(state, enemy);
    if (sidestep) return sidestep;
    return { type: 'choice', id: 'brace' };
  }
  if (enemy.kind === 'beast') {
    const align = alignForShove(state, enemy);
    if (align) return align;
  }
  if (enemy.intent === 'stalk' && state.gear.has('rope') && !enemy.snaredOnce && enemy.hp > 6) {
    return { type: 'choice', id: 'snare' };
  }
  return { type: 'choice', id: 'strike' };
}

/** Current objective tile for the autopilot, in climb order. */
export function currentObjective(state) {
  const world = state.world;
  const safeRation = () =>
    world.rations.find(
      (r) => tileAt(state, r.x, r.y) === 'F' && (state.gear.has('ward') || r.region !== 6),
    );
  if (state.player.hp <= 7) {
    const ration = safeRation();
    if (ration) return { x: ration.x, y: ration.y, why: 'ration' };
  }
  if (!state.clueFound) return { x: world.clue.x, y: world.clue.y, why: 'clue' };
  const wanted = ['rope', 'lantern', 'cloak', 'ward', 'oil'];
  for (const kind of wanted) {
    if (state.gear.has(kind)) continue;
    const tile = world.gearTiles.find((g) => g.kind === kind);
    if (tile) return { x: tile.x, y: tile.y, why: `gear:${kind}` };
  }
  if (!state.objectiveDone) {
    if (state.quest === 'relic') return { x: world.vault.x, y: world.vault.y, why: 'relic' };
    if (state.quest === 'curse') return { x: world.shrine.x, y: world.shrine.y, why: 'shrine' };
    const beast = state.enemies.find((e) => e.kind === 'beast');
    if (beast && beast.alive) {
      if (state.player.hp < 10) {
        const ration = safeRation();
        if (ration) return { x: ration.x, y: ration.y, why: 'ration' };
      }
      return { x: beast.x, y: beast.y, why: 'beast' };
    }
  }
  return { x: world.home.x, y: world.home.y, why: 'home' };
}

/**
 * Drive the game until `done(state)` holds or the step cap runs out. Follows a
 * cached path to the current objective (replanning only when the objective
 * changes or the way is blocked), so a foe pacing by a gate cannot make the
 * pilot flip-flop instead of walking in and fighting.
 */
export function drive(state, done, maxSteps = 3000) {
  let path = null;
  let pathKey = '';
  for (let step = 0; step < maxSteps; step += 1) {
    if (done(state)) return true;
    if (state.outcome) return done(state);
    if (state.encounter) {
      path = null;
      applyAction(state, combatAction(state));
      continue;
    }
    const objective = currentObjective(state);
    if (state.player.x === objective.x && state.player.y === objective.y) {
      applyAction(state, { type: 'wait' });
      continue;
    }
    const key = `${objective.x},${objective.y}`;
    if (!path || pathKey !== key || path.length === 0) {
      path = findPath(state, objective);
      pathKey = key;
    }
    let moved = false;
    if (path && path.length > 0) {
      const next = path[0];
      if (passable(state, next.x, next.y)) {
        path.shift();
        applyAction(state, { type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
        moved = true;
      } else {
        path = null;
      }
    }
    if (!moved) {
      // No path (a foe holds the corridor, most likely): step toward it to engage.
      const before = { x: state.player.x, y: state.player.y, turn: state.turn };
      const dx = Math.sign(objective.x - state.player.x);
      const dy = Math.sign(objective.y - state.player.y);
      if (dx !== 0) applyAction(state, { type: 'move', dx, dy: 0 });
      if (state.player.x === before.x && state.turn === before.turn && dy !== 0) {
        applyAction(state, { type: 'move', dx: 0, dy });
      }
      if (state.player.x === before.x && state.player.y === before.y && state.turn === before.turn) {
        applyAction(state, { type: 'wait' });
      }
      path = null;
    }
  }
  return done(state);
}

/** Play a whole run to its end. Used by the Node playtest. */
export function playFullRun(state) {
  return drive(state, (s) => s.outcome !== null, 6000);
}
