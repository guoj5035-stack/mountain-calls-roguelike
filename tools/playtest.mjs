import { createGame, runSummary, playerRegion } from '../game/src/game.js';
import { playFullRun } from '../game/src/autopilot.js';
import { stageShot } from '../game/src/shots.js';

let wins = 0, deaths = 0, stuck = 0;
const byQuest = {};
for (let seed = 1; seed <= 40; seed++) {
  const s = createGame(seed);
  const q = s.quest;
  const ok = playFullRun(s);
  const sum = runSummary(s);
  byQuest[q] = byQuest[q] || {win:0, death:0, stuck:0};
  if (sum.outcome === 'victory') { wins++; byQuest[q].win++; }
  else if (sum.outcome === 'death') { deaths++; byQuest[q].death++; console.log(`seed ${seed} ${q} DEATH: ${sum.cause} turns=${sum.turns} hp=${sum.hpLeft} gear=${sum.gear}`); }
  else { stuck++; byQuest[q].stuck++; console.log(`seed ${seed} ${q} STUCK turns=${sum.turns} hp=${sum.hpLeft} clue=${s.clueFound} obj=${s.objectiveDone} region=${playerRegion(s)}`); }
}
console.log(`wins=${wins} deaths=${deaths} stuck=${stuck}`, JSON.stringify(byQuest));

// Shot staging checks on a few seeds
for (const seed of [7, 12, 21]) {
  for (const name of ['cover','encounter','return','end']) {
    const { state, screen } = stageShot(name, seed);
    const enc = state.encounter ? `${state.encounter.name} intent=${state.encounter.intent} hp=${state.encounter.hp}/${state.encounter.maxHp}` : 'none';
    console.log(`shot ${name} seed=${seed} quest=${state.quest} screen=${screen} region=${playerRegion(state)+1} turn=${state.turn} hp=${state.player.hp} gear=[${[...state.gear]}] clue=${state.clueFound} storm=${state.storm} outcome=${state.outcome} enc=${enc}`);
  }
}
