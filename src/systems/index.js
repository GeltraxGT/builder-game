// Systems entry point. Wires inventory, crafting, skills, quests,
// survival, hunting, and save/load around one shared GameState and one event bus.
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
import { createSaveLoad } from './save.js';
import { debugGrant, enableDebug, disableDebug, isDebugEnabled } from './debug.js';

export { defaultState, debugGrant, enableDebug, disableDebug, isDebugEnabled };
export { RESOURCES, getResource, resourceIds } from './resources.js';
export { RECIPES } from './crafting.js';
export { SKILL_NODES, SKILL_TREES } from './skills.js';
export { ANIMALS, HUNT_STAMINA_COST } from './hunting.js';
export { MEAT_EFFECTS } from './survival.js';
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
  const crafting = createCrafting(live, emit, inventory, skills);
  const quests = createQuests(live, emit, inventory, skills);
  const survival = createSurvival(live, emit, inventory);
  const hunting = createHunting(live, emit, inventory, skills);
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
    save: persistence.save,
    load: persistence.load,
  };
}
