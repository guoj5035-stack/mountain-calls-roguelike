// The seed's one quest, its true clue, and how the run's objective advances.
// Exactly one of the three is set per seed; the clue stone always tells the truth.

export const QUESTS = {
  relic: {
    title: 'Recover the Relic',
    brief: 'Recover the relic from the Summit Cairn vault and carry it home.',
    clue: 'The relic sleeps in the Summit Cairn vault. Wolves will scent it on the way home.',
    stages: [
      'Find the carved clue stone',
      'Take the relic from the Summit Cairn vault',
      'Carry the relic back to the Trailhead',
    ],
  },
  curse: {
    title: 'Break the Curse',
    brief: 'Break the curse on the Old Shrine, then return home.',
    clue: 'Speak the word THAW at the Old Shrine altar. A ward charm turns the curse aside.',
    stages: [
      'Find the carved clue stone',
      'Speak THAW at the Old Shrine altar',
      'Return to the Trailhead',
    ],
  },
  beast: {
    title: 'Drive Out the Beast',
    brief: 'Drive the beast from its Summit Cairn den, then return home.',
    clue: 'The beast fears fire and the drop: beast-bane oil, or a shove into the summit crack.',
    stages: [
      'Find the carved clue stone',
      'Drive out the beast of the Summit Cairn',
      'Return to the Trailhead',
    ],
  },
};

export const CURSE_WORD = 'THAW';

/** Objective line for the HUD, from the run's progress flags. */
export function objectiveText(state) {
  const quest = QUESTS[state.quest];
  if (state.objectiveDone) return quest.stages[2];
  if (state.clueFound) return quest.stages[1];
  return quest.stages[0];
}

/** What stepping onto a special tile does to quest progress. Returns a message or null. */
export function questTileEvent(state, glyph) {
  if (glyph === '!' && !state.clueFound) {
    state.clueFound = true;
    return `The carved stone reads: "${QUESTS[state.quest].clue}"`;
  }
  if (state.quest === 'relic' && glyph === '&' && !state.carryingRelic) {
    state.carryingRelic = true;
    state.objectiveDone = true;
    return 'You lift the relic. Its weight hums. Now get it home.';
  }
  if (state.quest === 'curse' && glyph === 'S' && !state.objectiveDone) {
    if (!state.clueFound) return 'The altar is cold. You do not know the word yet — find the clue.';
    state.objectiveDone = true;
    return `You speak "${CURSE_WORD}". The curse breaks like ice on the tarn.`;
  }
  return null;
}
