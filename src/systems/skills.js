// Skill trees. XP is earned only by doing that tree's actions.
// No generic skill points exist anywhere. Each tree has its own XP
// bar and level. Level thresholds are cumulative XP: level 1 at 0,
// 2 at 50, 3 at 150, 4 at 300, 5 at 500, 6 at 750, 7 at 1050,
// 8 at 1400, 9 at 1800, 10 at 2250. Unlocks come from tree level.
// Shape per PLAN.md: SkillTree { id, name, desc, xp, level } and
// SkillNode { id, tree, name, desc, levelRequired, effect }.
export const SKILL_TREES = [
  'building', 'hunting', 'survival', 'butchering', 'farming',
  'gathering', 'crafting', 'cooking', 'fishing', 'woodcutting', 'mining',
];

export const SKILL_TREE_INFO = {
  building: { id: 'building', name: 'Building', desc: 'Raise shelters piece by piece.' },
  hunting: { id: 'hunting', name: 'Hunting', desc: 'Track, stalk, and kill animals.' },
  survival: { id: 'survival', name: 'Survival', desc: 'Fire, water, shelter, and first aid.' },
  butchering: { id: 'butchering', name: 'Butchering', desc: 'Skin, gut, and dress a kill.' },
  farming: { id: 'farming', name: 'Farming', desc: 'Till soil, plant, water, and harvest.' },
  gathering: { id: 'gathering', name: 'Gathering', desc: 'Pick fibre, berries, herbs, and stones.' },
  crafting: { id: 'crafting', name: 'Crafting', desc: 'Turn raw material into tools and goods.' },
  cooking: { id: 'cooking', name: 'Cooking', desc: 'Cook meals and preserve food.' },
  fishing: { id: 'fishing', name: 'Fishing', desc: 'Cast, catch, and trap fish.' },
  woodcutting: { id: 'woodcutting', name: 'Woodcutting', desc: 'Punch, chop, and split wood.' },
  mining: { id: 'mining', name: 'Mining', desc: 'Pick stone, dig clay, and mine iron.' },
};

// Cumulative XP needed to reach each level, indexed by level - 1.
export const LEVEL_THRESHOLDS = [0, 50, 150, 300, 500, 750, 1050, 1400, 1800, 2250];
export const MAX_LEVEL = 10;

// XP gained per action, per tree, exactly as listed in PLAN.md.
export const XP_GAINS = {
  gathering: { fibre: 2, berry: 2, herb: 3, stone: 1 },
  woodcutting: { punch: 3, chop: 5, split: 2 },
  mining: { stone: 3, clay: 5, iron: 8 },
  crafting: { recipe: 5, tool: 10 },
  building: { place: 5, repair: 3, upgrade: 2 },
  hunting: { track: 5, hit: 10, kill: 25, trap: 5 },
  butchering: { skin: 5, meat: 3, tan: 5 },
  cooking: { cook: 3, discover: 5, boil: 2 },
  farming: { till: 3, plant: 2, water: 2, harvest: 8 },
  fishing: { cast: 3, catch: 10, bait: 2 },
  survival: { fire: 3, shelter: 2, firstaid: 5, purify: 3 },
};

// Level unlocks per tree, from PLAN.md. levelRequired is the tree
// level at which the node is learned. No points are spent.
export const SKILL_NODES = {
  'building:wood-pieces': { id: 'wood-pieces', tree: 'building', name: 'Wood Pieces', desc: 'Wood wall, wood floor, thatch roof, fence.', levelRequired: 1, effect: 'Wood wall, wood floor, thatch roof, fence' },
  'building:door-window-stairs': { id: 'door-window-stairs', tree: 'building', name: 'Door, Window, Stairs', desc: 'Wood door, window, stairs.', levelRequired: 2, effect: 'Wood door, window, stairs' },
  'building:stone-pieces': { id: 'stone-pieces', tree: 'building', name: 'Stone Pieces', desc: 'Stone wall, stone floor, chimney. Chimney also needs Mining 2.', levelRequired: 3, effect: 'Stone wall, stone floor, chimney' },
  'building:slate-roof': { id: 'slate-roof', tree: 'building', name: 'Slate Roof', desc: 'Slate roof, storage chest, workbench.', levelRequired: 4, effect: 'Slate roof, storage chest, workbench' },
  'building:fortifications': { id: 'fortifications', tree: 'building', name: 'Fortifications', desc: 'Spike wall, reinforced door, greenhouse pieces.', levelRequired: 5, effect: 'Spike wall, reinforced door, greenhouse pieces' },
  'building:large-rooms': { id: 'large-rooms', tree: 'building', name: 'Large Rooms', desc: 'Large rooms, stone stairs, advanced storage.', levelRequired: 6, effect: 'Large rooms, stone stairs, advanced storage' },
  'hunting:spear': { id: 'spear', tree: 'hunting', name: 'Spear', desc: 'Craft a wooden spear. Tracking signs are visible.', levelRequired: 1, effect: 'Wooden spear, tracking signs visible' },
  'hunting:bow': { id: 'bow', tree: 'hunting', name: 'Bow', desc: 'Craft a bow and arrows.', levelRequired: 2, effect: 'Bow and arrows' },
  'hunting:traps': { id: 'traps', tree: 'hunting', name: 'Traps', desc: 'Snares and better aim with less sway.', levelRequired: 3, effect: 'Snare traps, less sway' },
  'hunting:bestiary': { id: 'bestiary', tree: 'hunting', name: 'Animal Knowledge', desc: 'Bestiary entries show animal habits.', levelRequired: 4, effect: 'Bestiary entries show animal habits' },
  'hunting:blind': { id: 'blind', tree: 'hunting', name: 'Hunting Blind', desc: 'A blind and quieter movement. Hunts cost half stamina.', levelRequired: 5, effect: 'Hunting blind, quieter movement' },
  'hunting:master-tracking': { id: 'master-tracking', tree: 'hunting', name: 'Master Tracking', desc: 'Signs show direction and age.', levelRequired: 6, effect: 'Signs show direction and age' },
  'survival:campfire': { id: 'campfire', tree: 'survival', name: 'Campfire', desc: 'Start a campfire and carry a torch.', levelRequired: 1, effect: 'Campfire and torch' },
  'survival:bed-boil': { id: 'bed-boil', tree: 'survival', name: 'Bed and Boiling', desc: 'Sleep in a bed and purify water by boiling.', levelRequired: 2, effect: 'Bed, boiled water' },
  'survival:fire-upgrade': { id: 'fire-upgrade', tree: 'survival', name: 'Fire Upgrade', desc: 'Stone-ring campfire with a longer burn, plus a weather forecast.', levelRequired: 3, effect: 'Stone ring fire, forecast shown' },
  'survival:first-aid': { id: 'first-aid', tree: 'survival', name: 'First Aid', desc: 'Bandages and herb remedies.', levelRequired: 4, effect: 'Bandage and herb remedy' },
  'survival:cold-resistance': { id: 'cold-resistance', tree: 'survival', name: 'Cold Resistance', desc: 'Insulated shelter bonus and cold resistance.', levelRequired: 5, effect: 'Insulated shelter bonus, cold resistance' },
  'butchering:skin-gut': { id: 'skin-gut', tree: 'butchering', name: 'Skin and Gut', desc: 'Meat plus hide plus bone at 50 percent yield.', levelRequired: 1, effect: 'Skin and gut, 50 percent yield' },
  'butchering:less-waste': { id: 'less-waste', tree: 'butchering', name: 'Less Waste', desc: 'More yield at 75 percent, less waste.', levelRequired: 2, effect: '75 percent yield, less waste' },
  'butchering:leather-working': { id: 'leather-working', tree: 'butchering', name: 'Leather Working', desc: 'Tan hide into leather.', levelRequired: 3, effect: 'Leather working' },
  'butchering:bone-tools': { id: 'bone-tools', tree: 'butchering', name: 'Bone Tools', desc: 'Shape bone into tools.', levelRequired: 4, effect: 'Bone tools' },
  'butchering:full-yield': { id: 'full-yield', tree: 'butchering', name: 'Full Yield', desc: 'Full yield plus rare drops such as trophy and sinew rope.', levelRequired: 5, effect: 'Full yield, rare drops' },
  'farming:till-berries': { id: 'till-berries', tree: 'farming', name: 'Till and Berries', desc: 'Till soil and plant berries.', levelRequired: 1, effect: 'Tilling and berry planting' },
  'farming:wheat': { id: 'wheat', tree: 'farming', name: 'Wheat', desc: 'Plant wheat and use a watering can.', levelRequired: 2, effect: 'Wheat and watering can' },
  'farming:compost': { id: 'compost', tree: 'farming', name: 'Compost', desc: 'Compost for faster growth.', levelRequired: 3, effect: 'Compost, faster growth' },
  'farming:irrigation': { id: 'irrigation', tree: 'farming', name: 'Irrigation', desc: 'Irrigation and a scarecrow.', levelRequired: 4, effect: 'Irrigation and scarecrow' },
  'farming:greenhouse': { id: 'greenhouse', tree: 'farming', name: 'Greenhouse', desc: 'Greenhouse pieces and new crops such as pumpkin and herbs.', levelRequired: 5, effect: 'Greenhouse pieces, pumpkin, herbs' },
  'gathering:basics': { id: 'basics', tree: 'gathering', name: 'Gathering Basics', desc: 'Fibre, berries, and stones.', levelRequired: 1, effect: 'Gather fibre, berries, stones' },
  'gathering:herbs': { id: 'herbs', tree: 'gathering', name: 'Herbs', desc: 'Herbs and mushrooms.', levelRequired: 2, effect: 'Herbs and mushrooms' },
  'gathering:rare-plants': { id: 'rare-plants', tree: 'gathering', name: 'Rare Plants', desc: 'Rare plants and better yields.', levelRequired: 3, effect: 'Rare plants, better yields' },
  'gathering:beekeeping': { id: 'beekeeping', tree: 'gathering', name: 'Beekeeping', desc: 'Beekeeping basics.', levelRequired: 4, effect: 'Beekeeping basics' },
  'gathering:expert-foraging': { id: 'expert-foraging', tree: 'gathering', name: 'Expert Foraging', desc: 'Find more per node.', levelRequired: 5, effect: 'Expert foraging, more per node' },
  'crafting:basics': { id: 'basics', tree: 'crafting', name: 'Crafting Basics', desc: 'Rope, plank, stone axe.', levelRequired: 1, effect: 'Rope, plank, stone axe' },
  'crafting:workbench': { id: 'workbench', tree: 'crafting', name: 'Workbench', desc: 'Workbench recipes and the hammer.', levelRequired: 2, effect: 'Workbench recipes and hammer' },
  'crafting:leather-gear': { id: 'leather-gear', tree: 'crafting', name: 'Leather Gear', desc: 'Leather gear and bone tools.', levelRequired: 3, effect: 'Leather gear and bone tools' },
  'crafting:iron-tools': { id: 'iron-tools', tree: 'crafting', name: 'Iron Tools', desc: 'Iron tools. Also needs Mining 3.', levelRequired: 4, effect: 'Iron tools' },
  'crafting:advanced-gear': { id: 'advanced-gear', tree: 'crafting', name: 'Advanced Gear', desc: 'Advanced gear and repair kits.', levelRequired: 5, effect: 'Advanced gear and repair kits' },
  'cooking:cook-fire': { id: 'cook-fire', tree: 'cooking', name: 'Cook on Fire', desc: 'Cook meat and fish on the fire.', levelRequired: 1, effect: 'Cooking meat and fish' },
  'cooking:stew-bread': { id: 'stew-bread', tree: 'cooking', name: 'Stew and Bread', desc: 'Stew and bread. Bread also needs Farming 2.', levelRequired: 2, effect: 'Stew and bread' },
  'cooking:preserved': { id: 'preserved', tree: 'cooking', name: 'Preserved Food', desc: 'Smoked meat, which keeps longer.', levelRequired: 3, effect: 'Smoked meat, keeps 10 days' },
  'cooking:hearty-meals': { id: 'hearty-meals', tree: 'cooking', name: 'Hearty Meals', desc: 'Bigger hunger restore per meal.', levelRequired: 4, effect: 'Hearty meals' },
  'cooking:feasts': { id: 'feasts', tree: 'cooking', name: 'Feasts', desc: 'Feasts that buff stamina regen.', levelRequired: 5, effect: 'Feasts, stamina regen buff' },
  'fishing:rod-bait': { id: 'rod-bait', tree: 'fishing', name: 'Rod and Bait', desc: 'Fishing rod of wood plus fibre, and bait.', levelRequired: 1, effect: 'Fishing rod and bait' },
  'fishing:better-catch': { id: 'better-catch', tree: 'fishing', name: 'Better Catch', desc: 'Better catch rate.', levelRequired: 2, effect: 'Better catch rate' },
  'fishing:fish-trap': { id: 'fish-trap', tree: 'fishing', name: 'Fish Trap', desc: 'Fish traps that catch passively overnight.', levelRequired: 3, effect: 'Fish trap' },
  'fishing:rare-fish': { id: 'rare-fish', tree: 'fishing', name: 'Rare Fish', desc: 'Rare fish.', levelRequired: 4, effect: 'Rare fish' },
  'fishing:net': { id: 'net', tree: 'fishing', name: 'Net Fishing', desc: 'Net fishing.', levelRequired: 5, effect: 'Net fishing' },
  'woodcutting:punch': { id: 'punch', tree: 'woodcutting', name: 'Punch Wood', desc: 'Punch wood by hand, slow, 1 wood per 3 hits.', levelRequired: 1, effect: 'Punch wood' },
  'woodcutting:stone-axe': { id: 'stone-axe', tree: 'woodcutting', name: 'Stone Axe', desc: 'Stone axe, 3 wood per tree.', levelRequired: 1, effect: 'Stone axe, 3 wood per tree' },
  'woodcutting:iron-axe': { id: 'iron-axe', tree: 'woodcutting', name: 'Iron Axe', desc: 'Iron axe, 5 wood per tree.', levelRequired: 3, effect: 'Iron axe, 5 wood per tree' },
  'woodcutting:faster-chopping': { id: 'faster-chopping', tree: 'woodcutting', name: 'Faster Chopping', desc: 'Faster chopping with less stamina.', levelRequired: 4, effect: 'Faster chopping, less stamina' },
  'woodcutting:rare-wood': { id: 'rare-wood', tree: 'woodcutting', name: 'Rare Wood', desc: 'Rare wood types.', levelRequired: 5, effect: 'Rare wood types' },
  'mining:loose-stones': { id: 'loose-stones', tree: 'mining', name: 'Loose Stones', desc: 'Pick loose stones.', levelRequired: 1, effect: 'Pick loose stones' },
  'mining:stone-pick': { id: 'stone-pick', tree: 'mining', name: 'Stone Pick', desc: 'Stone pick to quarry stone.', levelRequired: 2, effect: 'Stone pick and quarrying' },
  'mining:clay-iron': { id: 'clay-iron', tree: 'mining', name: 'Clay and Iron', desc: 'Dig clay and mine iron ore.', levelRequired: 3, effect: 'Clay digging and iron ore' },
  'mining:better-ore': { id: 'better-ore', tree: 'mining', name: 'Better Ore', desc: 'Better ore yield.', levelRequired: 4, effect: 'Better ore yield' },
  'mining:deep-mining': { id: 'deep-mining', tree: 'mining', name: 'Deep Mining', desc: 'Deep mining and gems.', levelRequired: 5, effect: 'Deep mining and gems' },
};

// Level for a cumulative XP total. Level 1 at 0, level 2 at 50,
// level 3 at 150, and so on up to level 10 at 2250.
export function levelForXp(xp) {
  let level = 1;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (xp >= LEVEL_THRESHOLDS[i]) level = i + 1;
  }
  return level;
}

// Cumulative XP needed to reach a level. Level 1 needs 0.
export function xpForLevel(level) {
  if (level <= 1) return 0;
  if (level > MAX_LEVEL) return LEVEL_THRESHOLDS[MAX_LEVEL - 1];
  return LEVEL_THRESHOLDS[level - 1];
}

// XP still needed to reach the next level from a total, or 0 at max.
export function xpToNextLevel(xp) {
  const level = levelForXp(xp);
  if (level >= MAX_LEVEL) return 0;
  return LEVEL_THRESHOLDS[level] - xp;
}

export function createSkills(state, emit) {
  function treeState(tree) {
    return state.skills[tree];
  }

  function nodeKey(tree, nodeId) {
    return tree + ':' + nodeId;
  }

  function getNode(tree, nodeId) {
    return SKILL_NODES[nodeKey(tree, nodeId)] || null;
  }

  // A node is learned exactly when the tree level reaches its
  // levelRequired. Nothing is spent and nothing is stored.
  function has(tree, nodeId) {
    const node = getNode(tree, nodeId);
    const treeData = state.skills[tree];
    if (!node || !treeData) return false;
    return treeData.level >= node.levelRequired;
  }

  // Level a tree needs before a node is learned, or null.
  function levelRequired(tree, nodeId) {
    const node = getNode(tree, nodeId);
    return node ? node.levelRequired : null;
  }

  // Add XP to one tree. Level is derived from cumulative XP, so a
  // level-up is automatic. Returns { level, gained, unlocked } where
  // unlocked lists the node ids learned by this gain.
  function addXp(tree, amount) {
    const treeData = state.skills[tree];
    if (!treeData || !(amount > 0)) return { level: treeData ? treeData.level : 0, gained: 0, unlocked: [] };
    const before = treeData.level;
    treeData.xp += amount;
    treeData.level = levelForXp(treeData.xp);
    const gained = treeData.level - before;
    const unlocked = nodesFor(tree)
      .filter((node) => node.levelRequired > before && node.levelRequired <= treeData.level)
      .map((node) => node.id);
    emit('skills:xp', { tree, amount, level: treeData.level, xp: treeData.xp });
    if (gained > 0) emit('skills:level', { tree, level: treeData.level, unlocked });
    return { level: treeData.level, gained, unlocked };
  }

  // Grant the XP for one named action of a tree, per XP_GAINS.
  // Returns the addXp result, or a zero gain for an unknown action.
  function award(tree, action) {
    const gains = XP_GAINS[tree];
    const amount = gains ? gains[action] : undefined;
    if (amount === undefined) return { level: treeState(tree) ? treeState(tree).level : 0, gained: 0, unlocked: [] };
    return addXp(tree, amount);
  }

  // Report whether a level unlock is already earned. This is a read,
  // not a spend: unlocks come from tree level alone.
  function unlock(tree, nodeId) {
    const node = getNode(tree, nodeId);
    if (!node) return { ok: false, reason: 'unknown skill node: ' + tree + ':' + nodeId };
    const treeData = state.skills[tree];
    if (!treeData) return { ok: false, reason: 'unknown skill tree: ' + tree };
    if (treeData.level < node.levelRequired) {
      return { ok: false, reason: 'needs ' + tree + ' level ' + node.levelRequired + ', has level ' + treeData.level };
    }
    return { ok: true, reason: null };
  }

  function nodesFor(tree) {
    return Object.values(SKILL_NODES).filter((node) => node.tree === tree);
  }

  // Nodes learned at one level of a tree.
  function unlocksAt(tree, level) {
    return nodesFor(tree).filter((node) => node.levelRequired === level);
  }

  return { treeState, getNode, has, levelRequired, addXp, award, unlock, nodesFor, unlocksAt, xpForLevel, levelForXp, xpToNextLevel };
}
