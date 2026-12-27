// GameState factory and normalizer.
// Shape per PLAN.md: { seed, timeOfDay, day, weather,
//   player: { pos, stamina, hunger, thirst, warmth, health },
//   inv: { resourceId: qty },
//   skills: { treeId: { xp, level, points, unlocked: [] } },
//   quests: { questId: { stage, done } },
//   buildings: [placedModule], flags: { hasFire, hasAxe, ... } }.
// Core owns this shape once the scaffold lane lands. Until then this
// module is the fallback so systems and tests can run standalone.
export const DEFAULT_SEED = 1337;

export function defaultState(seed = DEFAULT_SEED) {
  return {
    seed,
    timeOfDay: 8,
    day: 1,
    weather: 'clear',
    player: {
      pos: { x: 0, y: 0, z: 0 },
      stamina: 100,
      hunger: 100,
      thirst: 100,
      warmth: 100,
      health: 100,
    },
    inv: {},
    skills: {
      gathering: { xp: 0, level: 1, points: 0, unlocked: [] },
      crafting: { xp: 0, level: 1, points: 0, unlocked: [] },
      building: { xp: 0, level: 1, points: 0, unlocked: [] },
      hunting: { xp: 0, level: 1, points: 0, unlocked: [] },
    },
    quests: {},
    buildings: [],
    flags: {
      hasFire: false,
      hasAxe: false,
      hasSpear: false,
      hasBow: false,
      hasLeatherClothing: false,
      hasBoneKnife: false,
      trackedAnimal: false,
      animalsHunted: 0,
      dangerousHunted: 0,
      meatCooked: 0,
      woodChopped: 0,
      treesPunched: 0,
    },
  };
}

// Fill missing sub-objects on a caller supplied state so systems never
// crash on a partial state. Mutates and returns the same object.
export function ensureState(state) {
  const base = defaultState(state && state.seed !== undefined ? state.seed : DEFAULT_SEED);
  const out = state && typeof state === 'object' ? state : {};
  for (const key of Object.keys(base)) {
    if (out[key] === undefined) out[key] = base[key];
  }
  out.player = Object.assign({}, base.player, out.player);
  out.flags = Object.assign({}, base.flags, out.flags);
  for (const tree of Object.keys(base.skills)) {
    out.skills[tree] = Object.assign({}, base.skills[tree], out.skills[tree] || {});
    if (!Array.isArray(out.skills[tree].unlocked)) out.skills[tree].unlocked = [];
    // Core starts trees at level 0 with no points field. Systems treat
    // level as 1-based and spend points, so normalize here.
    if (!(out.skills[tree].level >= 1)) out.skills[tree].level = 1;
    if (!(out.skills[tree].points >= 0)) out.skills[tree].points = 0;
    if (!(out.skills[tree].xp >= 0)) out.skills[tree].xp = 0;
  }
  if (!out.inv || typeof out.inv !== 'object') out.inv = {};
  if (!out.quests || typeof out.quests !== 'object') out.quests = {};
  if (!Array.isArray(out.buildings)) out.buildings = [];
  return out;
}
