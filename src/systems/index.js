// Systems entry point. Wires inventory, skills, crafting, quests,
// survival, hunting, farming, fishing, tools, spoilage, and save/load
// around one shared GameState and one event bus.
// No DOM in this lane. The UI lane renders state and listens to bus events.
// Usage: const systems = createSystems(state, bus);
//   bus is any object with emit(event, payload) and on(event, fn).
//   When bus is null a local emitter is used instead.
import { ensureState, defaultState } from './state.js';
import { createInventory } from './inventory.js';
import { createSkills } from './skills.js';
import { createCrafting } from './crafting.js';
import { createQuests } from './quests.js';
import { createSurvival } from './survival.js';
import { createHunting } from './hunting.js';
import { createFarming } from './farming.js';
import { createFishing } from './fishing.js';
import { createTools } from './tools.js';
import { createSpoilage } from './spoilage.js';
import { createSaveLoad } from './save.js';
import { debugGrant, enableDebug, disableDebug, isDebugEnabled } from './debug.js';

export { defaultState, debugGrant, enableDebug, disableDebug, isDebugEnabled };
export { RESOURCES, getResource, resourceIds } from './resources.js';
export { RECIPES } from './crafting.js';
export { SKILL_NODES, SKILL_TREES, SKILL_TREE_INFO, LEVEL_THRESHOLDS, XP_GAINS, levelForXp, xpForLevel, xpToNextLevel } from './skills.js';
export { ANIMALS, HUNT_STAMINA_COST, TRACK_XP, KILL_XP, TRAP_XP, butcheringYield } from './hunting.js';
export { MEAT_EFFECTS, FOOD_EFFECTS, RATES, GAME_HOURS_PER_SEC } from './survival.js';
export { TOOLS, getTool } from './tools.js';
export { SPOIL_DAYS, spoilDaysFor } from './spoilage.js';
export { CROP_GROWTH_DAYS } from './farming.js';
export { QUESTS, QUEST_CHAIN } from './quests.js';
export { SAVE_KEY, SAVE_VERSION } from './save.js';

function localEmitter() {
  const handlers = {};
  return {
    emit(event, payload) {
      const list = handlers[event] || [];
      for (const fn of list) fn(payload);
    },
    on(event, fn) {
      if (!handlers[event]) handlers[event] = [];
      handlers[event].push(fn);
    },
  };
}

export function createSystems(state, bus, storage) {
  const live = ensureState(state);
  const emitter = bus && typeof bus.emit === 'function' ? bus : localEmitter();
  const emit = (event, payload) => emitter.emit(event, payload);
  const inventory = createInventory(live, emit);
  const skills = createSkills(live, emit);
  const tools = createTools(live, emit, inventory, skills);
  const crafting = createCrafting(live, emit, inventory, skills, tools);
  const quests = createQuests(live, emit, inventory, skills);
  const survival = createSurvival(live, emit, inventory);
  const hunting = createHunting(live, emit, inventory, skills, tools);
  const farming = createFarming(live, emit, inventory, skills);
  const fishing = createFishing(live, emit, inventory, skills, tools);
  const spoilage = createSpoilage(live, emit, inventory);
  const persistence = createSaveLoad(live, emit, storage);
  return {
    state: live,
    bus: emitter,
    inventory,
    crafting,
    skills,
    quests,
    survival,
    hunting,
    farming,
    fishing,
    tools,
    spoilage,
    save: persistence.save,
    load: persistence.load,
  };
}
