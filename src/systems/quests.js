// Quests. Guided chain from stage 0 to mansion.
// Shape per PLAN.md: Quest { id, title, steps: [{ text, check(state) }], reward }.
// Reward is { xp: { tree, amount }, resources: { id: qty } }, either part optional.
// advance() checks the first unfinished quest in chain order. When every
// step passes it marks the quest done, grants the reward, and emits.
export const QUEST_CHAIN = [
  'first-wood', 'gather-fibre', 'pick-stone', 'craft-axe', 'chop-wood',
  'discover-fire', 'craft-spear', 'track-animal', 'hunt-first', 'cook-meat',
  'craft-leather-clothing', 'hunt-dangerous',
  'catch-fish', 'plant-crop', 'sleep-through-night',
  'build-lean-to', 'build-hut', 'build-timber-house', 'build-mansion',
];

// A structure counts as built when the building lane records a placed
// module with that id, or when it sets the matching completion flag.
// The flag form exists because houses are built piece by piece, not
// bought as whole tiers, so the building lane signals a finished
// assembly with flags['built-<id>'] when its pieces are complete.
function hasBuilding(state, id) {
  if (state.flags && state.flags['built-' + id] === true) return true;
  return state.buildings.some((b) => b && b.id === id);
}

export const QUESTS = {
  'first-wood': {
    id: 'first-wood', title: 'Punch Your First Wood',
    steps: [
      { text: 'Find a tree and punch it', check: (s) => (s.inv.wood || 0) >= 1 },
    ],
    reward: { xp: { tree: 'woodcutting', amount: 20 } },
  },
  'gather-fibre': {
    id: 'gather-fibre', title: 'Gather Fibre',
    steps: [
      { text: 'Gather fibre from leaf spines and bushes', check: (s) => (s.inv.fibre || 0) >= 3 },
    ],
    reward: { xp: { tree: 'gathering', amount: 20 } },
  },
  'pick-stone': {
    id: 'pick-stone', title: 'Pick a Stone',
    steps: [
      { text: 'Pick up a loose stone', check: (s) => (s.inv.stone || 0) >= 1 },
    ],
    reward: { xp: { tree: 'gathering', amount: 20 } },
  },
  'craft-axe': {
    id: 'craft-axe', title: 'Craft a Stone Axe',
    steps: [
      { text: 'Hold 1 stone, 2 wood, 2 fibre', check: (s) => (s.inv.stone || 0) >= 1 && (s.inv.wood || 0) >= 2 && (s.inv.fibre || 0) >= 2 },
      { text: 'Craft the stone axe', check: (s) => s.flags.hasAxe === true },
    ],
    reward: { xp: { tree: 'crafting', amount: 30 } },
  },
  'chop-wood': {
    id: 'chop-wood', title: 'Chop 10 Wood',
    steps: [
      { text: 'Chop wood with your axe', check: (s) => (s.flags.woodChopped || 0) >= 10 },
    ],
    reward: { xp: { tree: 'woodcutting', amount: 30 } },
  },
  'discover-fire': {
    id: 'discover-fire', title: 'Discover Fire',
    steps: [
      { text: 'Rub wood until it catches', check: (s) => s.flags.hasFire === true },
    ],
    reward: { xp: { tree: 'crafting', amount: 40 } },
  },
  'craft-spear': {
    id: 'craft-spear', title: 'Craft a Wooden Spear',
    steps: [
      { text: 'Craft a wooden spear from wood, stone, and rope', check: (s) => s.flags.hasSpear === true },
    ],
    reward: { xp: { tree: 'hunting', amount: 30 } },
  },
  'track-animal': {
    id: 'track-animal', title: 'Track an Animal',
    steps: [
      { text: 'Follow footprints and animal signs', check: (s) => s.flags.trackedAnimal === true },
    ],
    reward: { xp: { tree: 'hunting', amount: 20 } },
  },
  'hunt-first': {
    id: 'hunt-first', title: 'Hunt Your First Animal',
    steps: [
      { text: 'Hunt an animal with your spear or bow', check: (s) => (s.flags.animalsHunted || 0) >= 1 },
    ],
    reward: { xp: { tree: 'hunting', amount: 40 } },
  },
  'cook-meat': {
    id: 'cook-meat', title: 'Cook Meat',
    steps: [
      { text: 'Cook raw meat at a campfire', check: (s) => (s.flags.meatCooked || 0) >= 1 },
    ],
    reward: { xp: { tree: 'hunting', amount: 30 } },
  },
  'craft-leather-clothing': {
    id: 'craft-leather-clothing', title: 'Craft Leather Clothing',
    steps: [
      { text: 'Tan hide into leather, then craft leather clothing', check: (s) => s.flags.hasLeatherClothing === true },
    ],
    reward: { xp: { tree: 'hunting', amount: 40 } },
  },
  'hunt-dangerous': {
    id: 'hunt-dangerous', title: 'Hunt a Dangerous Animal',
    steps: [
      { text: 'Hunt a boar or a wolf', check: (s) => (s.flags.dangerousHunted || 0) >= 1 },
    ],
    reward: { xp: { tree: 'hunting', amount: 60 } },
  },
  'catch-fish': {
    id: 'catch-fish', title: 'Catch a Fish',
    steps: [
      { text: 'Craft a fishing rod and catch a fish', check: (s) => (s.flags.fishCaught || 0) >= 1 },
    ],
    reward: { xp: { tree: 'fishing', amount: 30 } },
  },
  'plant-crop': {
    id: 'plant-crop', title: 'Plant a Crop',
    steps: [
      { text: 'Till a plot and plant a seed', check: (s) => (s.flags.cropsPlanted || 0) >= 1 },
    ],
    reward: { xp: { tree: 'farming', amount: 30 } },
  },
  'sleep-through-night': {
    id: 'sleep-through-night', title: 'Sleep Through the Night',
    steps: [
      { text: 'Sleep in a bed through the night', check: (s) => s.flags.sleptInBed === true },
    ],
    reward: { xp: { tree: 'survival', amount: 30 } },
  },
  'build-lean-to': {
    id: 'build-lean-to', title: 'Build a Lean-to',
    steps: [
      { text: 'Place a lean-to shelter', check: (s) => hasBuilding(s, 'lean-to') },
    ],
    reward: { xp: { tree: 'building', amount: 30 } },
  },
  'build-hut': {
    id: 'build-hut', title: 'Build a Hut',
    steps: [
      { text: 'Place a hut with wood and thatch', check: (s) => hasBuilding(s, 'hut') },
    ],
    reward: { xp: { tree: 'building', amount: 40 } },
  },
  'build-timber-house': {
    id: 'build-timber-house', title: 'Build a Timber House',
    steps: [
      { text: 'Place a timber house', check: (s) => hasBuilding(s, 'timber-house') },
    ],
    reward: { xp: { tree: 'building', amount: 60 } },
  },
  'build-mansion': {
    id: 'build-mansion', title: 'Build a Mansion',
    steps: [
      { text: 'Assemble a mansion piece by piece', check: (s) => hasBuilding(s, 'mansion') },
      { text: 'Reach building level 4', check: (s) => (s.skills.building && s.skills.building.level >= 4) },
    ],
    reward: { xp: { tree: 'building', amount: 100 }, resources: { glass: 2 } },
  },
};

export function createQuests(state, emit, inventory, skills) {
  function questState(id) {
    if (!state.quests[id]) state.quests[id] = { stage: 0, done: false };
    return state.quests[id];
  }

  function getQuest(id) {
    return QUESTS[id] || null;
  }

  function isDone(id) {
    return !!(state.quests[id] && state.quests[id].done);
  }

  // Steps passed so far for one quest. Returns a count.
  function stepsPassed(id) {
    const quest = getQuest(id);
    if (!quest) return 0;
    let passed = 0;
    for (const step of quest.steps) {
      if (step.check(state)) passed += 1;
      else break;
    }
    return passed;
  }

  function current() {
    for (const id of QUEST_CHAIN) {
      if (!isDone(id)) return id;
    }
    return null;
  }

  function grantReward(quest) {
    if (!quest.reward) return;
    if (quest.reward.xp) skills.addXp(quest.reward.xp.tree, quest.reward.xp.amount);
    if (quest.reward.resources) {
      for (const id of Object.keys(quest.reward.resources)) {
        inventory.add(id, quest.reward.resources[id]);
      }
    }
  }

  // Check one quest. Completes it and grants its reward when every step
  // passes. Returns { done, advanced } where advanced is true only when
  // this call completed the quest.
  function check(id) {
    const quest = getQuest(id);
    if (!quest) return { done: false, advanced: false };
    const qs = questState(id);
    if (qs.done) return { done: true, advanced: false };
    qs.stage = stepsPassed(id);
    if (qs.stage >= quest.steps.length) {
      qs.done = true;
      grantReward(quest);
      emit('quest:complete', { quest: id, title: quest.title });
      return { done: true, advanced: true };
    }
    return { done: false, advanced: false };
  }

  // Check the current quest in the chain. Returns the id advanced, or null.
  function advance() {
    const id = current();
    if (!id) return null;
    const result = check(id);
    return result.advanced ? id : null;
  }

  function list() {
    return QUEST_CHAIN.map((id) => ({
      id,
      title: QUESTS[id].title,
      done: isDone(id),
      stage: questState(id).stage,
      steps: QUESTS[id].steps.length,
    }));
  }

  return { questState, getQuest, isDone, stepsPassed, current, check, advance, list };
}
