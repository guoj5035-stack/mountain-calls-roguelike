import { createGame, runSummary, playerRegion } from '../game/src/game.js';
import { playFullRun } from '../game/src/autopilot.js';
import { stageShot } from '../game/src/shots.js';

let wins=0, deaths=0, stuck=0;
for (let seed=1; seed<=40; seed++){
  const s=createGame(seed); playFullRun(s); const sum=runSummary(s);
  if(sum.outcome==='victory')wins++; else if(sum.outcome==='death')deaths++; else stuck++;
}
console.log(`full runs: wins=${wins} deaths=${deaths} stuck=${stuck}`);

function shotOk(name, seed){
  const {state, screen} = stageShot(name, seed);
  if (name==='cover') return state.clueFound && state.gear.has('rope') && state.gear.has('lantern') && playerRegion(state)===2 && !state.encounter && !state.outcome;
  if (name==='encounter') return state.encounter?.kind==='wolf' && state.encounter.intent==='lunge' && state.encounter.hp<state.encounter.maxHp && !state.outcome;
  if (name==='return') return state.storm && !state.outcome;
  if (name==='end') return state.outcome==='victory';
}
for (let seed=1; seed<=80; seed++){
  const probe = createGame(seed);
  if (probe.quest!=='beast') continue;
  const ok = ['cover','encounter','return','end'].map(n=>shotOk(n,seed));
  if (ok.every(Boolean)) console.log(`SEED ${seed} beast: ALL SHOTS OK`);
  else console.log(`seed ${seed} beast: cover=${ok[0]} enc=${ok[1]} ret=${ok[2]} end=${ok[3]}`);
}
