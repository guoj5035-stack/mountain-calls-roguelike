// The four screenshot scenes. Each one plays the real game forward with the
// autopilot from a fresh run and stops at a moment real play reaches:
// cover (clue read, gear in hand, meadow view), encounter (a wolf mid-lunge),
// return (the changed pass in the storm), end (the run's outcome).
import { createGame, applyAction, playerRegion, tileAt } from './game.js';
import { drive, findPath, combatAction } from './autopilot.js';

function walkTo(state, target, maxSteps = 800) {
  let path = null;
  for (let i = 0; i < maxSteps; i += 1) {
    if (state.player.x === target.x && state.player.y === target.y) return true;
    if (state.outcome) return false;
    if (state.encounter) {
      path = null;
      applyAction(state, combatAction(state));
      continue;
    }
    if (!path || path.length === 0) path = findPath(state, target);
    if (!path || path.length === 0) return false;
    const step = path.shift();
    applyAction(state, { type: 'move', dx: step.x - state.player.x, dy: step.y - state.player.y });
  }
  return false;
}

function stageCover(state) {
  drive(state, (s) => s.clueFound && s.gear.has('rope') && s.gear.has('lantern'), 2500);
  // Stand in the High Meadow with the summit in view, out of any fight.
  walkTo(state, { x: 45, y: 5 });
  // Eat before posing, from a ration reachable without crossing snow again:
  // the cover should show a climber in good shape.
  for (let i = 0; i < 3 && state.player.hp < 11; i += 1) {
    const ration = state.world.rations.find(
      (r) => tileAt(state, r.x, r.y) === 'F' && (r.region === 0 || r.region === 2),
    );
    if (!ration) break;
    walkTo(state, ration);
    walkTo(state, { x: 45, y: 5 });
  }
  drive(state, (s) => !s.encounter && playerRegion(s) === 2, 400);
  return 'play';
}

function stageEncounter(state) {
  // Engage a wolf one action at a time, and stop with its lunge telegraphed
  // and damage already shown on both sides. Gear up first so the walk to the
  // wolf survives wraiths and snow.
  drive(
    state,
    (s) => s.clueFound && s.gear.has('rope') && s.gear.has('lantern') && s.gear.has('cloak') && s.gear.has('ward'),
    3000,
  );
  for (let i = 0; i < 4000; i += 1) {
    const enemy = state.encounter;
    if (enemy && enemy.kind === 'wolf' && enemy.intent === 'lunge' && enemy.hp < enemy.maxHp) return 'play';
    if (state.outcome) return 'play';
    if (enemy && enemy.kind === 'beast') {
      // Not the staged fight: break off and head back down the pass.
      applyAction(state, { type: 'choice', id: 'flee' });
      continue;
    }
    if (enemy) {
      // Trade blows but stay in the fight, and damage the wolf without killing
      // it: brace the lunge, snare through its recovery, strike on the stalk —
      // its bite then telegraphs the next lunge with damage already shown.
      if (enemy.intent === 'lunge') applyAction(state, { type: 'choice', id: 'brace' });
      else if (enemy.intent === 'recover' && state.gear.has('rope') && !enemy.snaredOnce) {
        applyAction(state, { type: 'choice', id: 'snare' });
      } else if (enemy.intent === 'recover') applyAction(state, { type: 'wait' });
      else applyAction(state, { type: 'choice', id: 'strike' });
      continue;
    }
    if (state.player.hp <= 9) {
      const ration = state.world.rations.find((r) => tileAt(state, r.x, r.y) === 'F' && r.region !== 6);
      if (ration) {
        walkTo(state, ration);
        continue;
      }
    }
    const wolves = state.enemies.filter((e) => e.kind === 'wolf' && e.alive);
    if (wolves.length === 0) break;
    let wolf = null;
    let bestPath = null;
    for (const w of wolves) {
      const path = findPath(state, { x: w.x, y: w.y });
      if (path && (!bestPath || path.length < bestPath.length)) {
        bestPath = path;
        wolf = w;
      }
    }
    if (!wolf || !bestPath || bestPath.length === 0) break;
    const step = bestPath[0];
    applyAction(state, { type: 'move', dx: step.x - state.player.x, dy: step.y - state.player.y });
  }
  return 'play';
}

function stageReturn(state) {
  // Play until the quest is done and the storm has risen, then walk a few steps
  // homeward so the frame shows the changed pass mid-return.
  let stormTurn = -1;
  drive(
    state,
    (s) => {
      if (s.storm && stormTurn < 0) stormTurn = s.turn;
      return stormTurn >= 0 && s.turn >= stormTurn + 6 && !s.encounter;
    },
    6000,
  );
  return 'play';
}

function stageEnd(state) {
  drive(state, (s) => s.outcome !== null, 6000);
  return 'end';
}

/** Build the named scene from a fresh run; returns {state, screen}. */
export function stageShot(name, seed) {
  const state = createGame(seed);
  if (name === 'encounter') return { state, screen: stageEncounter(state) };
  if (name === 'return') return { state, screen: stageReturn(state) };
  if (name === 'end') return { state, screen: stageEnd(state) };
  return { state, screen: stageCover(state) };
}
