// GameState factory and normalizer.
// Shape per PLAN.md: { seed, timeOfDay, day, season, weather,
//   player: { pos, stamina, hunger, thirst, warmth, health, sleep },
//   inv: { resourceId: qty }, tools: { toolId: { durability } },
//   skills: { treeId: { xp, level } },
//   quests: { questId: { stage, done } },
//   buildings: [placedPiece], farm: [plot], spoil: { id: day },
//   flags: { hasFire, hasAxe, ... } }.
// Skills carry xp and level only. No generic skill points exist.
// Core owns this shape once the scaffold lane lands. Until then this
// module is the fallback so systems and tests can run standalone.
import { SKILL_TREES, levelForXp } from './skills.js';

export const DEFAULT_SEED = 1337;

export function defaultState(seed = DEFAULT_SEED) {
  const skills = {};
  for (const tree of SKILL_TREES) skills[tree] = { xp: 0, level: 1 };
  return {
    seed,
    timeOfDay: 8,
    day: 1,
    season: 'spring',
    weather: 'clear',
    player: {
      pos: { x: 0, y: 0, z: 0 },
      stamina: 100,
      hunger: 100,
      thirst: 100,
      warmth: 100,
      health: 100,
      sleep: 100,
    },
    inv: {},
    tools: {},
    skills,
    quests: {},
    buildings: [],
    farm: [],
    spoil: {},
    hunted: {},
    huntedDrops: {},
    flags: {
      hasFire: false,
      hasAxe: false,
      hasBed: false,
      hasSpear: false,
      hasBow: false,
      hasFishingRod: false,
      hasLeatherClothing: false,
      hasBoneKnife: false,
      hasRoof: false,
      trackedAnimal: false,
      animalsHunted: 0,
      dangerousHunted: 0,
      meatCooked: 0,
      fishCaught: 0,
      cropsPlanted: 0,
      sleptInBed: false,
      trapsSet: 0,
      woodChopped: 0,
      treesPunched: 0,
      sick: false,
    },
  };
}

// Fill missing sub-objects on a caller supplied state so systems never
// crash on a partial state. Mutates and returns the same object.
// Old saves and core-shaped states may carry a points or unlocked
// field on a tree; both are deleted here, since no generic skill
// points exist. A core level 0 tree normalizes to level 1.
export function ensureState(state) {
  const base = defaultState(state && state.seed !== undefined ? state.seed : DEFAULT_SEED);
  const out = state && typeof state === 'object' ? state : {};
  for (const key of Object.keys(base)) {
    if (out[key] === undefined) out[key] = base[key];
  }
  out.player = Object.assign({}, base.player, out.player);
  out.flags = Object.assign({}, base.flags, out.flags);
  if (!out.skills || typeof out.skills !== 'object') out.skills = {};
  for (const tree of SKILL_TREES) {
    const saved = out.skills && out.skills[tree] ? out.skills[tree] : {};
    const xp = saved.xp >= 0 ? saved.xp : 0;
    let level = saved.level >= 1 ? saved.level : 1;
    level = Math.max(level, levelForXp(xp));
    out.skills[tree] = { xp, level };
  }
  if (!out.inv || typeof out.inv !== 'object') out.inv = {};
  if (!out.tools || typeof out.tools !== 'object') out.tools = {};
  if (!out.quests || typeof out.quests !== 'object') out.quests = {};
  if (!Array.isArray(out.buildings)) out.buildings = [];
  if (!Array.isArray(out.farm)) out.farm = [];
  if (!out.spoil || typeof out.spoil !== 'object') out.spoil = {};
  if (!out.hunted || typeof out.hunted !== 'object') out.hunted = {};
  if (!out.huntedDrops || typeof out.huntedDrops !== 'object') out.huntedDrops = {};
  return out;
}
