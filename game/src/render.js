// Drawing: the ASCII pass on a canvas (bright inside sight, dim beyond it) and
// the HUD as DOM panels, so quest, clue and gear stay readable at any size.
import { MAP_W, MAP_H, REGIONS, GLYPH_COLORS, STORM_TINT, REGION_W, REGION_H } from './regions.js';
import { sightRadius, playerRegion, runSummary } from './game.js';
import { QUESTS, objectiveText } from './quest.js';
import { GEAR_NAME, GEAR_EFFECT, GEAR_KINDS } from './worldgen.js';
import { encounterChoices, intentText } from './combat.js';

export const CELL = 15;
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_END = 'end';
export const SCREEN_HELP = 'help';

const CREDITS = 'Art: ASCII glyphs drawn in code — no external assets. An original game; no libraries.';

export function createRenderer(canvas, dom) {
  const ctx = canvas.getContext('2d');
  canvas.width = MAP_W * CELL;
  canvas.height = MAP_H * CELL;

  function drawMap(state) {
    const { player } = state;
    const radius = sightRadius(state);
    ctx.fillStyle = state.storm ? '#141a2c' : '#171c28';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = `bold ${CELL - 1}px "DejaVu Sans Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const glyph = state.world.tiles[y][x];
        const dist = Math.max(Math.abs(x - player.x), Math.abs(y - player.y));
        const seen = dist <= radius;
        ctx.globalAlpha = seen ? 1 : 0.45;
        ctx.fillStyle = GLYPH_COLORS[glyph] || '#c8cfd8';
        ctx.fillText(glyph, x * CELL + CELL / 2, y * CELL + CELL / 2 + 1);
      }
    }
    // Region borders, faint, so the nine regions read at a glance.
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = '#e8b34b';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * REGION_W * CELL, 0);
      ctx.lineTo(i * REGION_W * CELL, canvas.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * REGION_H * CELL);
      ctx.lineTo(canvas.width, i * REGION_H * CELL);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Region numbers in each region's corner, so the nine read at a glance.
    ctx.font = `bold 11px "DejaVu Sans Mono", ui-monospace, monospace`;
    ctx.fillStyle = '#e8b34b';
    for (let index = 0; index < 9; index += 1) {
      const col = index % 3;
      const row = Math.floor(index / 3);
      ctx.fillText(String(index + 1), col * REGION_W * CELL + CELL / 2, row * REGION_H * CELL + CELL / 2 + 1);
    }
    ctx.font = `bold ${CELL - 1}px "DejaVu Sans Mono", ui-monospace, monospace`;
    // Enemies inside sight.
    for (const enemy of state.enemies) {
      if (!enemy.alive) continue;
      const dist = Math.max(Math.abs(enemy.x - player.x), Math.abs(enemy.y - player.y));
      if (dist > radius + 1) continue;
      ctx.fillStyle = 'rgba(229,83,75,0.25)';
      ctx.fillRect(enemy.x * CELL, enemy.y * CELL, CELL, CELL);
      ctx.fillStyle = GLYPH_COLORS[enemy.glyph];
      ctx.fillText(enemy.glyph, enemy.x * CELL + CELL / 2, enemy.y * CELL + CELL / 2 + 1);
    }
    // The adventurer, highlighted.
    ctx.fillStyle = 'rgba(255,215,94,0.30)';
    ctx.fillRect(player.x * CELL, player.y * CELL, CELL, CELL);
    ctx.fillStyle = GLYPH_COLORS['@'];
    ctx.fillText('@', player.x * CELL + CELL / 2, player.y * CELL + CELL / 2 + 1);
    if (state.storm) {
      ctx.fillStyle = STORM_TINT;
      ctx.globalAlpha = 0.18;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
    }
  }

  function hpBar(hp, maxHp) {
    const filled = Math.max(0, Math.round((hp / maxHp) * 12));
    return '█'.repeat(filled) + '░'.repeat(12 - filled);
  }

  function drawHud(state) {
    const regionIndex = playerRegion(state);
    const region = REGIONS[regionIndex];
    const quest = QUESTS[state.quest];
    dom.seedLine.textContent = `SEED ${state.seed} · TURN ${state.turn}`;
    dom.regionLine.textContent = `REGION ${regionIndex + 1}/9 — ${region.name}`;
    dom.regionNote.textContent = region.note;
    dom.questTitle.textContent = `QUEST: ${quest.title}`;
    dom.questObjective.textContent = objectiveText(state);
    dom.clueText.textContent = state.clueFound ? quest.clue : 'Not yet found — seek the carved stone (!).';
    dom.hpLine.textContent = `HP ${hpBar(state.player.hp, state.player.maxHp)} ${state.player.hp}/${state.player.maxHp}`;
    dom.gearList.innerHTML = GEAR_KINDS.map((kind) => {
      const have = state.gear.has(kind);
      const spent = kind === 'oil' && state.oilSpent;
      const label = have ? `${GEAR_NAME[kind]}${spent ? ' (spent)' : ''} — ${GEAR_EFFECT[kind]}` : `${GEAR_NAME[kind]} — not found`;
      return `<div class="gear ${have ? 'have' : 'missing'}">${have ? '▣' : '▢'} ${label}</div>`;
    }).join('');
    dom.log.innerHTML = state.log.slice(-3).map((line) => `<div>${line}</div>`).join('');
    dom.banner.style.display = state.storm ? 'block' : 'none';
    if (state.storm) dom.banner.textContent = '⚠ THE PASS HAS CHANGED — storm rising, rockfall below. Get home.';
    drawEncounter(state);
  }

  function drawEncounter(state) {
    const enemy = state.encounter;
    if (!enemy) {
      dom.encounter.style.display = 'none';
      return;
    }
    dom.encounter.style.display = 'block';
    const choices = `<div class="choices">${encounterChoices(state, enemy)
      .map((c) => `<div class="choice">[${c.key}] ${c.label}</div>`)
      .join('')}</div>`;
    dom.encounter.innerHTML =
      `<div class="enc-title">ENCOUNTER — ${enemy.name} · HP ${hpBar(enemy.hp, enemy.maxHp)} ${enemy.hp}/${enemy.maxHp}</div>` +
      `<div class="enc-intent">Intent: ${intentText(enemy)}</div>` +
      choices;
  }

  function drawTitle(seedText) {
    dom.overlay.style.display = 'flex';
    dom.overlay.innerHTML =
      `<div class="panel">` +
      `<div class="game-title">WHEN THE MOUNTAIN CALLS</div>` +
      `<div class="subtitle">An ASCII roguelike of one seeded pass, nine regions, one quest.</div>` +
      `<div class="title-lines">Climb from the Trailhead Pines to the Summit Cairn.<br>` +
      `Find the true clue. Let the gear you carry open the way.<br>` +
      `Do the quest — then come home through the changed pass.</div>` +
      `<div class="seed-line">SEED <span class="seed-value">${seedText}</span> — type digits to change it</div>` +
      `<div class="title-keys">ENTER climb · Arrows/WASD move · 1–4 &amp; F in a fight · ? help</div>` +
      `<div class="credits">${CREDITS}</div>` +
      `</div>`;
  }

  function drawEnd(state) {
    const summary = runSummary(state);
    const won = summary.outcome === 'victory';
    dom.overlay.style.display = 'flex';
    dom.overlay.innerHTML =
      `<div class="panel">` +
      `<div class="game-title">${won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU'}</div>` +
      `<div class="subtitle">${won ? 'Quest complete — you came home.' : `Death ends the run: ${summary.cause}.`}</div>` +
      `<div class="end-stats">` +
      `<div>Outcome: <b>${won ? 'VICTORY' : 'DEATH'}</b></div>` +
      `<div>Seed: ${summary.seed} · Quest: ${QUESTS[summary.quest].title}</div>` +
      `<div>Turns: ${summary.turns} · Regions visited: ${summary.regionsVisited}/9 · Foes felled: ${summary.kills}</div>` +
      `<div>Gear carried: ${summary.gear.length ? summary.gear.map((k) => GEAR_NAME[k]).join(', ') : 'none'}</div>` +
      `<div>Health left: ${summary.hpLeft}/${state.player.maxHp}</div>` +
      `</div>` +
      `<div class="title-keys">ENTER — climb a new pass</div>` +
      `<div class="credits">${CREDITS}</div>` +
      `</div>`;
  }

  function drawHelp() {
    dom.overlay.style.display = 'flex';
    dom.overlay.innerHTML =
      `<div class="panel">` +
      `<div class="game-title">HOW TO CLIMB</div>` +
      `<div class="title-lines">Move: Arrows, WASD or HJKL · Wait: . or Space<br>` +
      `In a fight: 1 strike · 2 brace · 3 shove · 4 use gear · F flee · move to sidestep<br>` +
      `Step on gear (r l c w f) to take it; step on ! to read the clue.<br>` +
      `Enemies telegraph a LUNGE: sidestep it, brace it, or shove them into a chasm (~).<br>` +
      `Finish the quest, then return to the Trailhead (H). Death ends the run.</div>` +
      `<div class="title-keys">? or ENTER — back to the pass</div>` +
      `<div class="credits">${CREDITS}</div>` +
      `</div>`;
  }

  function draw(state, screen, seedText) {
    drawMap(state);
    drawHud(state);
    if (screen === SCREEN_TITLE) drawTitle(seedText);
    else if (screen === SCREEN_END) drawEnd(state);
    else if (screen === SCREEN_HELP) drawHelp();
    else dom.overlay.style.display = 'none';
  }

  return { draw };
}
