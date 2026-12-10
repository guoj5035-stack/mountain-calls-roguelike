// Boot: read the seed (and any ?shot= scene), build the run, and wire keyboard
// turns to the engine. Screens: title, play, help, end. In shot mode the scene
// is staged by the autopilot, painted twice, and window.__shotReady is set.
import { createGame, applyAction } from './game.js';
import { encounterChoices } from './combat.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_END, SCREEN_HELP } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);

const canvas = document.getElementById('map');
const dom = {
  seedLine: document.getElementById('seed-line'),
  regionLine: document.getElementById('region-line'),
  regionNote: document.getElementById('region-note'),
  questTitle: document.getElementById('quest-title'),
  questObjective: document.getElementById('quest-objective'),
  clueText: document.getElementById('clue-text'),
  hpLine: document.getElementById('hp-line'),
  gearList: document.getElementById('gear-list'),
  log: document.getElementById('log'),
  banner: document.getElementById('banner'),
  encounter: document.getElementById('encounter'),
  overlay: document.getElementById('overlay'),
  status: document.getElementById('status'),
};
const renderer = createRenderer(canvas, dom);

function announce(text) {
  dom.status.textContent = text;
}

function runShot(name, seed) {
  const { state, screen } = stageShot(name, seed);
  let painted = 0;
  function paint() {
    renderer.draw(state, screen, String(seed));
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let seedText = Number.isInteger(seedParam) ? String(seedParam) : String(Math.floor(Math.random() * 900000) + 100000);
  let state = createGame(Number.parseInt(seedText, 10));
  let screen = SCREEN_TITLE;

  function paint() {
    renderer.draw(state, screen, seedText);
  }

  function startRun() {
    const seed = Number.parseInt(seedText, 10);
    state = createGame(Number.isInteger(seed) ? seed : 1);
    screen = SCREEN_PLAY;
    announce('The climb begins. Find the carved clue stone.');
    paint();
  }

  function afterAction() {
    if (state.outcome) {
      screen = SCREEN_END;
      announce(state.outcome === 'victory' ? 'Quest complete. You came home.' : 'You died on the pass.');
    }
    paint();
  }

  createInput((action) => {
    if (screen === SCREEN_TITLE) {
      if (action.type === 'confirm') startRun();
      else if (action.type === 'seedDigit' && seedText.length < 9) {
        seedText = seedText === '0' ? action.digit : seedText + action.digit;
        paint();
      } else if (action.type === 'seedBack') {
        seedText = seedText.slice(0, -1) || '0';
        paint();
      } else if (action.type === 'help') {
        screen = SCREEN_HELP;
        paint();
      }
      return;
    }
    if (screen === SCREEN_HELP) {
      if (action.type === 'help' || action.type === 'confirm') {
        screen = state.outcome ? SCREEN_END : SCREEN_PLAY;
        paint();
      }
      return;
    }
    if (screen === SCREEN_END) {
      if (action.type === 'confirm') {
        seedText = String(Math.floor(Math.random() * 900000) + 100000);
        screen = SCREEN_TITLE;
        state = createGame(Number.parseInt(seedText, 10));
        paint();
      }
      return;
    }
    // Play screen.
    if (action.type === 'help') {
      screen = SCREEN_HELP;
      paint();
      return;
    }
    if (action.type === 'choiceKey' && state.encounter) {
      const choices = encounterChoices(state, state.encounter);
      const picked =
        action.key === 'gear'
          ? choices.find((c) => ['oil', 'ward', 'snare'].includes(c.id))
          : choices.find((c) => c.id === action.key);
      if (picked) {
        applyAction(state, { type: 'choice', id: picked.id });
        afterAction();
      }
      return;
    }
    if (action.type === 'seedDigit') {
      const choices = state.encounter ? encounterChoices(state, state.encounter) : [];
      const picked = choices.find((c) => c.key === action.digit);
      if (picked) {
        applyAction(state, { type: 'choice', id: picked.id });
        afterAction();
      }
      return;
    }
    if (action.type === 'move' || action.type === 'wait') {
      applyAction(state, action);
      afterAction();
    }
  });

  announce('When the Mountain Calls. Press Enter to climb.');
  paint();
}

if (shot) runShot(shot, Number.isInteger(seedParam) ? seedParam : 1);
else runGame();
