// Encounters: turn-based fights where the enemy telegraphs its intent and the
// player answers with a real choice — strike, brace, shove toward a hazard,
// spend gear, sidestep, or flee. Ordinary wolves use the same rules as the beast.
import { HAZARD_FALL, SOLID } from './regions.js';

export const ENEMY_TYPES = {
  wolf: { name: 'Pass Wolf', glyph: 'W', hp: 6, sight: 6, lungeDamage: 3, biteDamage: 2 },
  wraith: { name: 'Shrine Wraith', glyph: 'X', hp: 7, sight: 6, lungeDamage: 3, biteDamage: 2 },
  beast: { name: 'Summit Beast', glyph: 'B', hp: 18, sight: 8, lungeDamage: 5, biteDamage: 3 },
};

/** Intents cycle: stalk (close in) -> lunge (telegraphed heavy hit) -> recover (vulnerable). */
export const INTENTS = ['stalk', 'lunge', 'recover'];

export function makeEnemy(spec) {
  const type = ENEMY_TYPES[spec.kind];
  return {
    kind: spec.kind,
    name: type.name,
    glyph: type.glyph,
    x: spec.x,
    y: spec.y,
    hp: type.hp,
    maxHp: type.hp,
    intent: 'stalk',
    snared: 0,
    burning: 0,
    alive: true,
    homeRegion: spec.region,
  };
}

export function intentText(enemy) {
  if (enemy.snared > 0) return 'snared — it will lose its next turn';
  if (enemy.intent === 'lunge') return `LUNGE next turn (${ENEMY_TYPES[enemy.kind].lungeDamage} dmg) — sidestep, brace, or shove it first`;
  if (enemy.intent === 'recover') return 'recovering — vulnerable: strikes deal +2';
  return 'stalking — closing in for a lunge';
}

/** The choices an encounter offers right now, gear and terrain included. */
export function encounterChoices(state, enemy) {
  const choices = [
    { key: '1', id: 'strike', label: enemy.intent === 'recover' ? 'Strike (vulnerable: +2)' : 'Strike' },
    { key: '2', id: 'brace', label: 'Brace (halve the lunge, gain focus)' },
    { key: '3', id: 'shove', label: shoveLabel(state, enemy) },
  ];
  if (state.gear.has('oil') && !state.oilSpent) {
    choices.push({ key: '4', id: 'oil', label: 'Ignite beast-bane oil (6 dmg + burn)' });
  } else if (state.gear.has('ward') && enemy.kind === 'wraith') {
    choices.push({ key: '4', id: 'ward', label: 'Raise the ward charm (banish the wraith)' });
  } else if (state.gear.has('rope') && !enemy.snaredOnce) {
    choices.push({ key: '4', id: 'snare', label: 'Snare with rope (it loses a turn, once per fight)' });
  }
  choices.push({ key: 'F', id: 'flee', label: 'Flee (it may snap at you)' });
  choices.push({ key: 'move', id: 'sidestep', label: 'Move: sidestep the lunge' });
  return choices;
}

function shoveLabel(state, enemy) {
  const beyond = tileBeyond(state, enemy);
  if (beyond && HAZARD_FALL.has(beyond)) return 'Shove — THE CHASM IS BEHIND IT!';
  if (beyond && SOLID.has(beyond)) return 'Shove — slam it into the rock (stun)';
  return 'Shove (push it back a step)';
}

/** The tile directly behind the enemy, away from the player. */
export function tileBeyond(state, enemy) {
  const dx = Math.sign(enemy.x - state.player.x);
  const dy = Math.sign(enemy.y - state.player.y);
  const bx = enemy.x + dx;
  const by = enemy.y + dy;
  if (bx < 0 || by < 0 || bx >= state.world.tiles[0].length || by >= state.world.tiles.length) return '#';
  return state.world.tiles[by][bx];
}

function enemyAt(state, x, y) {
  return state.enemies.find((e) => e.alive && e.x === x && e.y === y);
}

/** Resolve one player combat choice. Returns log lines; enemy response happens in game.js. */
export function resolveChoice(state, enemy, choiceId, rng) {
  const log = [];
  const player = state.player;
  if (choiceId === 'strike') {
    let dmg = rng.range(2, 4) + (player.focus ? 2 : 0) + (enemy.intent === 'recover' ? 2 : 0);
    player.focus = false;
    enemy.hp -= dmg;
    log.push(`You strike the ${enemy.name} for ${dmg}.`);
  } else if (choiceId === 'brace') {
    player.braced = true;
    player.focus = true;
    log.push('You brace, feet planted, watching for the lunge.');
  } else if (choiceId === 'shove') {
    const dx = Math.sign(enemy.x - player.x);
    const dy = Math.sign(enemy.y - player.y);
    const bx = enemy.x + dx;
    const by = enemy.y + dy;
    const beyond = tileBeyond(state, enemy);
    if (HAZARD_FALL.has(beyond)) {
      enemy.hp = 0;
      log.push(`You shove the ${enemy.name} — it falls screaming into the chasm!`);
    } else if (SOLID.has(beyond) || enemyAt(state, bx, by)) {
      enemy.hp -= 2;
      enemy.snared = Math.max(enemy.snared, 1);
      log.push(`You slam the ${enemy.name} into the rock. It is stunned.`);
    } else {
      enemy.x = bx;
      enemy.y = by;
      log.push(`You shove the ${enemy.name} back a step.`);
    }
  } else if (choiceId === 'oil') {
    state.oilSpent = true;
    enemy.hp -= 6;
    enemy.burning = 2;
    log.push(`Beast-bane oil ignites! The ${enemy.name} burns for 6.`);
  } else if (choiceId === 'ward') {
    enemy.hp -= 5;
    log.push(`The ward charm flares — the ${enemy.name} recoils for 5.`);
  } else if (choiceId === 'snare') {
    enemy.snared = Math.max(enemy.snared, 1);
    enemy.snaredOnce = true;
    log.push(`Your rope snares the ${enemy.name}. It loses its next turn.`);
  } else if (choiceId === 'flee') {
    state.fleeing = true;
    log.push('You break away and run.');
  }
  if (enemy.hp <= 0 && enemy.alive) {
    enemy.alive = false;
    log.push(`The ${enemy.name} is down.`);
  }
  return log;
}

/** One enemy's action after the player's move. Returns log lines. */
export function enemyTurn(state, enemy, rng) {
  const log = [];
  const player = state.player;
  if (!enemy.alive) return log;
  if (enemy.burning > 0) {
    enemy.burning -= 1;
    enemy.hp -= 2;
    log.push(`The ${enemy.name} burns for 2.`);
    if (enemy.hp <= 0) {
      enemy.alive = false;
      log.push(`The ${enemy.name} collapses, burning.`);
      return log;
    }
  }
  if (enemy.snared > 0) {
    enemy.snared -= 1;
    enemy.intent = 'recover';
    return log;
  }
  const dist = Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y);
  const adjacent = dist === 1;
  if (enemy.intent === 'lunge') {
    if (adjacent) {
      let dmg = ENEMY_TYPES[enemy.kind].lungeDamage;
      if (player.braced) dmg = Math.ceil(dmg / 2);
      player.hp -= dmg;
      log.push(`The ${enemy.name} lunges — ${dmg} damage${player.braced ? ' (braced)' : ''}!`);
    } else {
      log.push(`The ${enemy.name} lunges at empty air — your sidestep worked.`);
      moveToward(state, enemy);
    }
    enemy.intent = 'recover';
  } else if (enemy.intent === 'recover') {
    enemy.intent = 'stalk';
    log.push(`The ${enemy.name} shakes itself, recovering.`);
  } else {
    if (adjacent) {
      const dmg = ENEMY_TYPES[enemy.kind].biteDamage;
      player.hp -= dmg;
      log.push(`The ${enemy.name} snaps at you — ${dmg} damage.`);
      enemy.intent = 'lunge';
    } else if (dist <= ENEMY_TYPES[enemy.kind].sight) {
      moveToward(state, enemy);
      if (Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y) === 1) enemy.intent = 'lunge';
    }
  }
  player.braced = false;
  return log;
}

function moveToward(state, enemy) {
  const player = state.player;
  const options = [
    { x: enemy.x + Math.sign(player.x - enemy.x), y: enemy.y },
    { x: enemy.x, y: enemy.y + Math.sign(player.y - enemy.y) },
    { x: enemy.x + Math.sign(player.x - enemy.x), y: enemy.y + Math.sign(player.y - enemy.y) },
  ];
  for (const spot of options) {
    if (spot.x === enemy.x && spot.y === enemy.y) continue;
    if (spot.x === player.x && spot.y === player.y) continue;
    const t = state.world.tiles[spot.y]?.[spot.x];
    if (t === undefined || SOLID.has(t) || t === '~') continue;
    if (enemyAt(state, spot.x, spot.y)) continue;
    enemy.x = spot.x;
    enemy.y = spot.y;
    return;
  }
}
