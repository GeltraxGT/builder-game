import { LEVEL_THRESHOLDS, SKILL_NODES as SYSTEM_SKILL_NODES } from '../systems/skills.js';
import { QUESTS as SYSTEM_QUESTS, QUEST_CHAIN } from '../systems/quests.js';
import { PIECES } from '../building/modules.js';
// Domain registries for the Builder-game UI, survival-first rewrite.
// The UI never invents a second state store. It reads GameState and, when a
// systems lane or the building lane supplies a registry, prefers that data.
// Skill levels, XP, and thresholds come from src/systems/skills.js, the
// canonical skill tables. The node entries below keep the book presentation
// (display names, merits, demerits) and are reconciled against the systems
// nodes at the bottom of this file, so a gate never drifts from systems.
export const RESOURCES = {
  wood: { id: 'wood', name: 'Wood', icon: '🪵', weight: 1, stackMax: 999 },
  stone: { id: 'stone', name: 'Stone', icon: '🪨', weight: 0.5, stackMax: 999 },
  fibre: { id: 'fibre', name: 'Fibre', icon: '🌿', weight: 1, stackMax: 999 },
  leaf: { id: 'leaf', name: 'Leaf', icon: '🍃', weight: 1, stackMax: 999 },
  food: { id: 'food', name: 'Food', icon: '🍎', weight: 1, stackMax: 999 },
  water: { id: 'water', name: 'Water', icon: '💧', weight: 1, stackMax: 999 },
  clay: { id: 'clay', name: 'Clay', icon: '🧱', weight: 2, stackMax: 999 },
  iron: { id: 'iron', name: 'Iron', icon: '⛏️', weight: 3, stackMax: 999 },
  rope: { id: 'rope', name: 'Rope', icon: '🪢', weight: 1, stackMax: 999 },
  plank: { id: 'plank', name: 'Plank', icon: '🪜', weight: 2, stackMax: 999 },
  thatch: { id: 'thatch', name: 'Thatch', icon: '🌾', weight: 1, stackMax: 999 },
  glass: { id: 'glass', name: 'Glass', icon: '🪟', weight: 2, stackMax: 999 },
  meat_raw: { id: 'meat_raw', name: 'Raw Meat', icon: '🥩', weight: 1, stackMax: 99, perishable: true, spoilDays: 2 },
  meat_cooked: { id: 'meat_cooked', name: 'Cooked Meat', icon: '🍖', weight: 1, stackMax: 99, perishable: true, spoilDays: 4 },
  hide: { id: 'hide', name: 'Hide', icon: '🦺', weight: 1, stackMax: 99 },
  leather: { id: 'leather', name: 'Leather', icon: '👜', weight: 1, stackMax: 99 },
  bone: { id: 'bone', name: 'Bone', icon: '🦴', weight: 1, stackMax: 99 },
  seed_wheat: { id: 'seed_wheat', name: 'Wheat Seed', icon: '🌾', weight: 0.1, stackMax: 99 },
  seed_berry: { id: 'seed_berry', name: 'Berry Seed', icon: '🫐', weight: 0.1, stackMax: 99 },
  crop_wheat: { id: 'crop_wheat', name: 'Wheat', icon: '🌾', weight: 1, stackMax: 99 },
  crop_berry: { id: 'crop_berry', name: 'Berries', icon: '🫐', weight: 0.5, stackMax: 99, perishable: true, spoilDays: 3 },
  fish_raw: { id: 'fish_raw', name: 'Raw Fish', icon: '🐟', weight: 1, stackMax: 99, perishable: true, spoilDays: 2 },
  fish_cooked: { id: 'fish_cooked', name: 'Cooked Fish', icon: '🍣', weight: 1, stackMax: 99, perishable: true, spoilDays: 4 },
  herb: { id: 'herb', name: 'Herb', icon: '🌿', weight: 0.1, stackMax: 99 },
  charcoal: { id: 'charcoal', name: 'Charcoal', icon: '⬛', weight: 1, stackMax: 99 },
};

// Tools. Every tool has durability. At 0 it breaks and must be repaired
// for half the craft cost or remade. Durability is shown in the hotbar.
export const TOOLS = {
  'stone-axe': { id: 'stone-axe', name: 'Stone Axe', icon: '🪓', durabilityMax: 40, repairCost: { stone: 1, wood: 1, fibre: 1 } },
  'wooden-spear': { id: 'wooden-spear', name: 'Wooden Spear', icon: '🔱', durabilityMax: 20, repairCost: { wood: 1, rope: 1 } },
  bow: { id: 'bow', name: 'Bow', icon: '🏹', durabilityMax: 60, repairCost: { wood: 2, fibre: 1 } },
  'stone-pick': { id: 'stone-pick', name: 'Stone Pick', icon: '⛏️', durabilityMax: 50, repairCost: { stone: 2, wood: 1 } },
  'fishing-rod': { id: 'fishing-rod', name: 'Fishing Rod', icon: '🎣', durabilityMax: 30, repairCost: { wood: 1, fibre: 1 } },
  hammer: { id: 'hammer', name: 'Hammer', icon: '🔨', durabilityMax: 80, repairCost: { wood: 1, stone: 1 } },
};

// XP thresholds are cumulative XP per PLAN.md. Level 1 at 0 XP.
// Canonical table lives in src/systems/skills.js. Re-exported here so the
// book and HUD read the same numbers as the systems lane.
export const XP_THRESHOLDS = LEVEL_THRESHOLDS;

export function levelFromXp(xp) {
  const total = Number(xp) || 0;
  let level = 1;
  for (let i = 0; i < XP_THRESHOLDS.length; i += 1) {
    if (total >= XP_THRESHOLDS[i]) level = i + 1;
  }
  return level;
}

export function xpToNextLevel(xp, level) {
  if (level >= XP_THRESHOLDS.length) return null;
  return XP_THRESHOLDS[level] - (Number(xp) || 0);
}

export function treeLevel(state, tree) {
  const t = state && state.skills && state.skills[tree];
  if (!t) return 1;
  // The level field can lag behind XP, so the level is the higher of the
  // stored level and the level the XP total implies.
  return Math.max(Number(t.level) || 1, levelFromXp(t.xp || 0));
}

export function treeXp(state, tree) {
  const t = state && state.skills && state.skills[tree];
  return Number((t && t.xp) || 0);
}

// Seasons are 10 days each: spring, summer, autumn, winter, then repeat.
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

export function seasonFor(day) {
  const d = Math.max(1, Number(day) || 1);
  return SEASONS[Math.floor((d - 1) / 10) % 4];
}

export function seasonLabel(day, season) {
  const s = season || seasonFor(day);
  const labels = { spring: '🌱 Spring', summer: '☀️ Summer', autumn: '🍂 Autumn', winter: '❄️ Winter' };
  return labels[s] || s;
}

// Tree catalog in PLAN.md chapter order. xpInfo states the XP gain per
// action, so the player sees why progress is slow on purpose.
export const TREE_CATALOG = [
  { id: 'building', name: 'Building', icon: '🏠', desc: 'Raising shelter piece by piece.', xpInfo: '5 XP per piece placed, 3 XP per piece repaired, 2 XP per piece upgraded.' },
  { id: 'hunting', name: 'Hunting', icon: '🏹', desc: 'Tracking, stalking, and taking animals.', xpInfo: '5 XP per track found, 10 XP per hit landed, 25 XP per kill, 5 XP per trap set.' },
  { id: 'survival', name: 'Survival', icon: '🧭', desc: 'Staying alive: fire, shelter, and reading the weather.', xpInfo: '3 XP per fire started, 2 XP per hour sheltered in bad weather, 5 XP per first aid use, 3 XP per water purified.' },
  { id: 'butchering', name: 'Butchering', icon: '🥩', desc: 'Dressing a kill into meat, hide, and bone.', xpInfo: '5 XP per animal skinned, 3 XP per meat harvested, 5 XP per hide tanned.' },
  { id: 'farming', name: 'Farming', icon: '🌾', desc: 'Growing food near home, season by season.', xpInfo: '3 XP per plot tilled, 2 XP per seed planted, 2 XP per plot watered, 8 XP per crop harvested.' },
  { id: 'gathering', name: 'Gathering', icon: '🌲', desc: 'Finding and picking what the valley offers.', xpInfo: '2 XP per fibre gathered, 2 XP per berry picked, 3 XP per herb picked, 1 XP per stone picked.' },
  { id: 'crafting', name: 'Crafting', icon: '🔨', desc: 'Turning raw material into tools and goods.', xpInfo: '5 XP per recipe crafted, 10 XP per tool crafted.' },
  { id: 'cooking', name: 'Cooking', icon: '🍲', desc: 'Turning raw food into meals that restore more.', xpInfo: '3 XP per item cooked, 5 XP per new recipe discovered, 2 XP per water boiled.' },
  { id: 'fishing', name: 'Fishing', icon: '🎣', desc: 'Catching food from the river.', xpInfo: '3 XP per cast, 10 XP per fish caught, 2 XP per bait made.' },
  { id: 'woodcutting', name: 'Woodcutting', icon: '🪓', desc: 'Felling trees and working timber.', xpInfo: '3 XP per punch harvest, 5 XP per axe chop, 2 XP per log split.' },
  { id: 'mining', name: 'Mining', icon: '⛏️', desc: 'Quarrying stone, clay, and iron from the earth.', xpInfo: '3 XP per stone mined, 5 XP per clay dug, 8 XP per iron ore mined.' },
];

// Skill nodes, level-based per the rewrite. Unlocks come from tree level,
// not generic points. A node is learned when the tree reaches its
// levelRequired. Each entry names what it unlocks and, where relevant,
// its merit and demerit.
export const SKILL_TREES = {
  building: {
    id: 'building', name: 'Building', icon: '🏠',
    nodes: [
      { id: 'wood-pieces', tree: 'building', name: 'Wood Pieces', desc: 'Wood wall, wood floor, thatch roof, fence.', levelRequired: 1, effect: 'Unlocks wood wall, wood floor, thatch roof, fence', merits: ['First shelter, cheap and fast'], demerits: ['Thatch leaks, wood burns and rots'] },
      { id: 'door-window-stairs', tree: 'building', name: 'Doors, Windows, Stairs', desc: 'Wood door, window, stairs.', levelRequired: 2, effect: 'Unlocks wood door, window, stairs', merits: ['Light, access, and an upper floor'], demerits: ['Windows are cold at night, stairs cost space'] },
      { id: 'stone-pieces', tree: 'building', name: 'Stone Pieces', desc: 'Stone wall, stone floor, chimney.', levelRequired: 3, effect: 'Unlocks stone wall, stone floor, chimney', merits: ['Durable and fireproof'], demerits: ['Slow and expensive, cold without insulation. Chimney also needs Mining 2'] },
      { id: 'slate-workbench', tree: 'building', name: 'Slate Roof and Workbench', desc: 'Slate roof, storage chest, workbench.', levelRequired: 4, effect: 'Unlocks slate roof, storage chest, workbench', merits: ['Weatherproof roof, storage, advanced crafting'], demerits: ['Slate is heavy and needs strong supports'] },
      { id: 'fortifications', tree: 'building', name: 'Fortifications', desc: 'Spike wall, reinforced door, greenhouse pieces.', levelRequired: 5, effect: 'Unlocks spike wall, reinforced door, greenhouse pieces', merits: ['Safer home, winter growing'], demerits: ['Costly iron and wood'] },
      { id: 'large-rooms', tree: 'building', name: 'Large Rooms', desc: 'Large rooms, stone stairs, advanced storage.', levelRequired: 6, effect: 'Unlocks large rooms, stone stairs, advanced storage', merits: ['A real home, room by room'], demerits: ['The longest, costliest builds'] },
    ],
  },
  hunting: {
    id: 'hunting', name: 'Hunting', icon: '🏹',
    nodes: [
      { id: 'spear-tracking', tree: 'hunting', name: 'Spear and Tracking', desc: 'Wooden spear. Tracking signs become visible.', levelRequired: 1, effect: 'Unlocks wooden spear, tracking signs visible', merits: ['First hunts, signs point to prey'], demerits: ['A spear is short range, early hunting is hard'] },
      { id: 'bow-arrows', tree: 'hunting', name: 'Bow and Arrows', desc: 'Bow and arrows.', levelRequired: 2, effect: 'Unlocks bow and arrows', merits: ['Hunt from a safe distance, bow makes hunting viable'], demerits: ['Arrows miss in wind, bow needs fibre string'] },
      { id: 'traps-aim', tree: 'hunting', name: 'Traps and Aim', desc: 'Snare traps, better aim with less sway.', levelRequired: 3, effect: 'Unlocks snare traps, less sway', merits: ['Passive catches overnight, steadier shots'], demerits: ['Traps need checking, snares catch little'] },
      { id: 'animal-knowledge', tree: 'hunting', name: 'Animal Knowledge', desc: 'Bestiary entries show habits.', levelRequired: 4, effect: 'Bestiary entries show habits', merits: ['Know where prey feeds and when'], demerits: ['Knowledge alone feeds no one'] },
      { id: 'hunting-blind', tree: 'hunting', name: 'Hunting Blind', desc: 'Hunting blind, quieter movement.', levelRequired: 5, effect: 'Unlocks hunting blind, quieter movement', merits: ['Closer approaches, fewer failed hunts'], demerits: ['A blind is fixed in one place'] },
      { id: 'master-tracking', tree: 'hunting', name: 'Master Tracking', desc: 'Signs show direction and age.', levelRequired: 6, effect: 'Signs show direction and age', merits: ['Read the valley like a book'], demerits: ['Signs still fade in rain'] },
    ],
  },
  survival: {
    id: 'survival', name: 'Survival', icon: '🧭',
    nodes: [
      { id: 'campfire-torch', tree: 'survival', name: 'Campfire and Torch', desc: 'Campfire, torch.', levelRequired: 1, effect: 'Unlocks campfire and torch', merits: ['Light, warmth, and cooking'], demerits: ['Rain puts out an unprotected fire'] },
      { id: 'bed-purify', tree: 'survival', name: 'Bed and Purification', desc: 'Bed, water purification by boiling.', levelRequired: 2, effect: 'Unlocks bed, boiled water', merits: ['Sleep restores 80, boiled water has no sickness risk'], demerits: ['Boiling takes time and firewood'] },
      { id: 'fire-upgrade-forecast', tree: 'survival', name: 'Fire Upgrade and Forecast', desc: 'Stone ring campfire with longer burn, weather forecast shown.', levelRequired: 3, effect: 'Unlocks stone ring fire, forecast shown', merits: ['Longer burn, see the weather coming'], demerits: ['A forecast does not stop the rain'] },
      { id: 'first-aid', tree: 'survival', name: 'First Aid', desc: 'Bandage, herb remedy medicine.', levelRequired: 4, effect: 'Unlocks bandage and herb remedy', merits: ['Heal wounds from boar and wolf hits'], demerits: ['Medicine needs herbs, which regrow slowly'] },
      { id: 'cold-resistance', tree: 'survival', name: 'Cold Resistance', desc: 'Insulated shelter bonus, cold resistance.', levelRequired: 5, effect: 'Insulated shelter bonus, cold resistance', merits: ['Winter hurts less'], demerits: ['Winter still stops outdoor crops'] },
    ],
  },
  butchering: {
    id: 'butchering', name: 'Butchering', icon: '🥩',
    nodes: [
      { id: 'skin-gut', tree: 'butchering', name: 'Skin and Gut', desc: 'Meat plus hide plus bone at 50 percent yield.', levelRequired: 1, effect: 'Skin and gut, 50 percent yield', merits: ['Every hunt yields something'], demerits: ['Half the animal is wasted'] },
      { id: 'better-yield', tree: 'butchering', name: 'Better Yield', desc: 'More yield at 75 percent, less waste.', levelRequired: 2, effect: '75 percent yield, less waste', merits: ['More food per hunt'], demerits: ['Still not the full animal'] },
      { id: 'leather-working', tree: 'butchering', name: 'Leather Working', desc: 'Tan hide into leather.', levelRequired: 3, effect: 'Unlocks leather working', merits: ['Leather clothing halves warmth drain'], demerits: ['Tanning takes time'] },
      { id: 'bone-tools', tree: 'butchering', name: 'Bone Tools', desc: 'Bone tools from the kill.', levelRequired: 4, effect: 'Unlocks bone tools', merits: ['Sharper, tougher tools'], demerits: ['Bone tools still wear out'] },
      { id: 'full-yield', tree: 'butchering', name: 'Full Yield', desc: 'Full yield, rare drops: trophy, sinew rope.', levelRequired: 5, effect: 'Full yield, rare drops', merits: ['Nothing wasted, rare drops'], demerits: ['Rare drops stay rare'] },
    ],
  },
  farming: {
    id: 'farming', name: 'Farming', icon: '🌾',
    nodes: [
      { id: 'till-berries', tree: 'farming', name: 'Till and Berries', desc: 'Till soil, plant berries.', levelRequired: 1, effect: 'Unlocks tilling and berry planting', merits: ['Food that regrows near home'], demerits: ['Berries take 2 days to grow'] },
      { id: 'wheat-watering', tree: 'farming', name: 'Wheat and Watering', desc: 'Wheat, watering can.', levelRequired: 2, effect: 'Unlocks wheat and watering can', merits: ['Wheat for bread, watered plots grow steady'], demerits: ['Wheat takes 4 days, plots need daily water'] },
      { id: 'compost', tree: 'farming', name: 'Compost', desc: 'Compost, faster growth.', levelRequired: 3, effect: 'Unlocks compost, faster growth', merits: ['Growth 1 day faster'], demerits: ['Compost needs scraps and time'] },
      { id: 'irrigation-scarecrow', tree: 'farming', name: 'Irrigation and Scarecrow', desc: 'Irrigation, scarecrow.', levelRequired: 4, effect: 'Unlocks irrigation and scarecrow', merits: ['Less watering, less crop loss to animals'], demerits: ['Irrigation costs clay and stone'] },
      { id: 'greenhouse-crops', tree: 'farming', name: 'Greenhouse and New Crops', desc: 'Greenhouse pieces, new crops: pumpkin, herbs.', levelRequired: 5, effect: 'Unlocks greenhouse pieces, pumpkin, herbs', merits: ['Winter growing, new crops'], demerits: ['Greenhouse needs Building 5 too'] },
    ],
  },
  gathering: {
    id: 'gathering', name: 'Gathering', icon: '🌲',
    nodes: [
      { id: 'basics', tree: 'gathering', name: 'Foraging Basics', desc: 'Fibre, berries, stones.', levelRequired: 1, effect: 'Gather fibre, berries, stones', merits: ['Food and material from day one'], demerits: ['Yields are small early'] },
      { id: 'herbs-mushrooms', tree: 'gathering', name: 'Herbs and Mushrooms', desc: 'Herbs, mushrooms.', levelRequired: 2, effect: 'Unlocks herbs and mushrooms', merits: ['Medicine and extra food'], demerits: ['Herbs regrow after 3 days'] },
      { id: 'rare-plants', tree: 'gathering', name: 'Rare Plants', desc: 'Rare plants, better yields.', levelRequired: 3, effect: 'Unlocks rare plants, better yields', merits: ['More per node'], demerits: ['Rare plants are scarce'] },
      { id: 'beekeeping', tree: 'gathering', name: 'Beekeeping Basics', desc: 'Beekeeping basics.', levelRequired: 4, effect: 'Unlocks beekeeping basics', merits: ['Honey, a food that keeps'], demerits: ['Bees sting the careless'] },
      { id: 'expert-foraging', tree: 'gathering', name: 'Expert Foraging', desc: 'Finds more per node.', levelRequired: 5, effect: 'Expert foraging, more per node', merits: ['Every node gives more'], demerits: ['The valley still sets the pace'] },
    ],
  },
  crafting: {
    id: 'crafting', name: 'Crafting', icon: '🔨',
    nodes: [
      { id: 'rope-plank-axe', tree: 'crafting', name: 'Rope, Plank, Stone Axe', desc: 'Rope, plank, stone axe.', levelRequired: 1, effect: 'Unlocks rope, plank, stone axe', merits: ['The first real tools'], demerits: ['The stone axe needs Woodcutting 1 too'] },
      { id: 'workbench-hammer', tree: 'crafting', name: 'Workbench and Hammer', desc: 'Workbench recipes, hammer.', levelRequired: 2, effect: 'Unlocks workbench recipes and hammer', merits: ['Better recipes, repairs'], demerits: ['A workbench needs shelter'] },
      { id: 'leather-bone-gear', tree: 'crafting', name: 'Leather and Bone Gear', desc: 'Leather gear, bone tools.', levelRequired: 3, effect: 'Unlocks leather gear and bone tools', merits: ['Warmer clothing, tougher tools'], demerits: ['Needs hunts and Butchering 3 to 4'] },
      { id: 'iron-tools', tree: 'crafting', name: 'Iron Tools', desc: 'Iron tools.', levelRequired: 4, effect: 'Unlocks iron tools', merits: ['The strongest tools'], demerits: ['Needs Mining 3 for iron ore'] },
      { id: 'advanced-gear', tree: 'crafting', name: 'Advanced Gear', desc: 'Advanced gear, repair kits.', levelRequired: 5, effect: 'Unlocks advanced gear and repair kits', merits: ['Top gear, fix tools in the field'], demerits: ['Repair kits cost iron'] },
    ],
  },
  cooking: {
    id: 'cooking', name: 'Cooking', icon: '🍲',
    nodes: [
      { id: 'cook-fire', tree: 'cooking', name: 'Cooking on Fire', desc: 'Cook meat and fish on fire.', levelRequired: 1, effect: 'Unlocks cooking meat and fish', merits: ['Cooked meat restores 35 hunger, raw meat harms'], demerits: ['Cooking takes time on the fire'] },
      { id: 'stew-bread', tree: 'cooking', name: 'Stew and Bread', desc: 'Stew, bread.', levelRequired: 2, effect: 'Unlocks stew and bread', merits: ['Bigger, warmer meals'], demerits: ['Bread needs Farming 2 wheat'] },
      { id: 'preserved-food', tree: 'cooking', name: 'Preserved Food', desc: 'Smoked meat, keeps longer.', levelRequired: 3, effect: 'Unlocks smoked meat, keeps 10 days', merits: ['Food stores for winter'], demerits: ['Smoking takes time and firewood'] },
      { id: 'hearty-meals', tree: 'cooking', name: 'Hearty Meals', desc: 'Bigger hunger restore.', levelRequired: 4, effect: 'Unlocks hearty meals', merits: ['Fewer meals, more restore'], demerits: ['Hearty meals need more ingredients'] },
      { id: 'feasts', tree: 'cooking', name: 'Feasts', desc: 'Buffs stamina regen.', levelRequired: 5, effect: 'Unlocks feasts, stamina regen buff', merits: ['A feast before a hard day'], demerits: ['A feast costs a hunt and a harvest'] },
    ],
  },
  fishing: {
    id: 'fishing', name: 'Fishing', icon: '🎣',
    nodes: [
      { id: 'rod-bait', tree: 'fishing', name: 'Rod and Bait', desc: 'Fishing rod from wood plus fibre, bait.', levelRequired: 1, effect: 'Unlocks fishing rod and bait', merits: ['A steady food source from the river'], demerits: ['Fish stocks are limited, 8 per stretch'] },
      { id: 'better-catch', tree: 'fishing', name: 'Better Catch Rate', desc: 'Better catch rate.', levelRequired: 2, effect: 'Better catch rate', merits: ['Fewer empty casts'], demerits: ['The river still sets the pace'] },
      { id: 'fish-trap', tree: 'fishing', name: 'Fish Trap', desc: 'Fish trap.', levelRequired: 3, effect: 'Unlocks fish trap', merits: ['Catches passively overnight'], demerits: ['Traps need checking and bait'] },
      { id: 'rare-fish', tree: 'fishing', name: 'Rare Fish', desc: 'Rare fish.', levelRequired: 4, effect: 'Unlocks rare fish', merits: ['Bigger, better meals'], demerits: ['Rare fish are rare'] },
      { id: 'net-fishing', tree: 'fishing', name: 'Net Fishing', desc: 'Net fishing.', levelRequired: 5, effect: 'Unlocks net fishing', merits: ['More fish per trip'], demerits: ['Nets cost rope and fibre'] },
    ],
  },
  woodcutting: {
    id: 'woodcutting', name: 'Woodcutting', icon: '🪓',
    nodes: [
      { id: 'punch-wood', tree: 'woodcutting', name: 'Punch Wood', desc: 'Punch wood, slow, 1 wood per 3 hits.', levelRequired: 1, effect: 'Punch wood', merits: ['Wood from bare hands'], demerits: ['Slow, 5 stamina per hit'] },
      { id: 'stone-axe-chop', tree: 'woodcutting', name: 'Stone Axe', desc: 'Stone axe, 3 wood per tree.', levelRequired: 2, effect: 'Unlocks stone axe, 3 wood per tree', merits: ['Real chopping, faster'], demerits: ['The axe has 40 uses, then it breaks'] },
      { id: 'iron-axe-chop', tree: 'woodcutting', name: 'Iron Axe', desc: 'Iron axe, 5 wood per tree.', levelRequired: 3, effect: 'Unlocks iron axe, 5 wood per tree', merits: ['The best wood yield'], demerits: ['Needs Mining 3 and Crafting 4'] },
      { id: 'faster-chopping', tree: 'woodcutting', name: 'Faster Chopping', desc: 'Faster chopping, less stamina.', levelRequired: 4, effect: 'Faster chopping, less stamina', merits: ['More wood per day'], demerits: ['Trees take 3 days to regrow'] },
      { id: 'rare-wood', tree: 'woodcutting', name: 'Rare Wood', desc: 'Rare wood types.', levelRequired: 5, effect: 'Unlocks rare wood types', merits: ['Beautiful, strong timber'], demerits: ['Rare wood grows far away'] },
    ],
  },
  mining: {
    id: 'mining', name: 'Mining', icon: '⛏️',
    nodes: [
      { id: 'loose-stones', tree: 'mining', name: 'Loose Stones', desc: 'Pick loose stones.', levelRequired: 1, effect: 'Pick loose stones', merits: ['Stone from day one'], demerits: ['Loose stones do not respawn in the same spot'] },
      { id: 'stone-pick-quarry', tree: 'mining', name: 'Stone Pick and Quarry', desc: 'Stone pick, quarry stone.', levelRequired: 2, effect: 'Unlocks stone pick and quarrying', merits: ['Real stone for walls and floors'], demerits: ['New stones appear in the quarry, 5 per day'] },
      { id: 'clay-iron', tree: 'mining', name: 'Clay and Iron', desc: 'Clay digging, iron ore.', levelRequired: 3, effect: 'Unlocks clay digging and iron ore', merits: ['Clay for walls, iron for tools'], demerits: ['Iron is on the hill, far from home'] },
      { id: 'better-ore', tree: 'mining', name: 'Better Ore Yield', desc: 'Better ore yield.', levelRequired: 4, effect: 'Better ore yield', merits: ['More iron per trip'], demerits: ['The hill is still a long walk'] },
      { id: 'deep-mining', tree: 'mining', name: 'Deep Mining', desc: 'Deep mining, gems, late.', levelRequired: 5, effect: 'Unlocks deep mining and gems', merits: ['Gems, the rarest find'], demerits: ['Deep mining is late and slow'] },
    ],
  },
};

// Reconcile the book node tables against the canonical systems nodes.
// Systems and UI name the same unlocks with different node ids, so an
// alias map pairs each systems node with the UI card that presents it.
// The paired card takes its levelRequired and effect from systems, so a
// gate never drifts. No node is appended, so the book shows each unlock
// once and the presentation is unchanged.
const SYSTEM_NODE_ALIASES = {
  'building:slate-roof': 'slate-workbench',
  'hunting:spear': 'spear-tracking',
  'hunting:bow': 'bow-arrows',
  'hunting:traps': 'traps-aim',
  'hunting:bestiary': 'animal-knowledge',
  'hunting:blind': 'hunting-blind',
  'survival:campfire': 'campfire-torch',
  'survival:bed-boil': 'bed-purify',
  'survival:fire-upgrade': 'fire-upgrade-forecast',
  'butchering:less-waste': 'better-yield',
  'farming:wheat': 'wheat-watering',
  'farming:irrigation': 'irrigation-scarecrow',
  'farming:greenhouse': 'greenhouse-crops',
  'gathering:herbs': 'herbs-mushrooms',
  'crafting:basics': 'rope-plank-axe',
  'crafting:workbench': 'workbench-hammer',
  'crafting:leather-gear': 'leather-bone-gear',
  'cooking:preserved': 'preserved-food',
  'fishing:net': 'net-fishing',
  'woodcutting:punch': 'punch-wood',
  'woodcutting:stone-axe': 'stone-axe-chop',
  'woodcutting:iron-axe': 'iron-axe-chop',
  'mining:stone-pick': 'stone-pick-quarry',
};
for (const [key, sys] of Object.entries(SYSTEM_SKILL_NODES)) {
  const uiId = SYSTEM_NODE_ALIASES[key] || sys.id;
  const node = (SKILL_TREES[sys.tree] ? SKILL_TREES[sys.tree].nodes : []).find((n) => n.id === uiId);
  if (node) {
    node.levelRequired = sys.levelRequired;
    node.effect = sys.effect;
  }
}

// Recipes. needsSkill is { tree, level } per the rewrite. needsSkills
// lists extra gates, such as the stone axe needing Woodcutting 1 too.
export const RECIPES = [
  { id: 'stone-axe', name: 'Stone Axe', needs: { stone: 1, wood: 2, fibre: 2 }, needsSkill: { tree: 'crafting', level: 1 }, needsSkills: [{ tree: 'woodcutting', level: 1 }], needsFlag: null, needsTool: null, unlocks: 'Chop trees for 3 wood, faster, less stamina', result: { flag: 'hasAxe' }, timeSec: 5 },
  { id: 'rope', name: 'Rope', needs: { fibre: 3 }, needsSkill: { tree: 'crafting', level: 1 }, needsFlag: null, needsTool: null, unlocks: 'Binds wood and thatch in building', result: { resource: 'rope', qty: 1 }, timeSec: 2 },
  { id: 'plank', name: 'Plank', needs: { wood: 2 }, needsSkill: { tree: 'crafting', level: 1 }, needsFlag: null, needsTool: null, unlocks: 'Floors, walls, and furniture', result: { resource: 'plank', qty: 1 }, timeSec: 3 },
  { id: 'campfire-kit', name: 'Campfire Kit', needs: { wood: 3, stone: 2, fibre: 1 }, needsSkill: { tree: 'survival', level: 1 }, needsFlag: null, needsTool: null, unlocks: 'Place a campfire: light, warmth in 8 metres, cook food', result: { resource: 'campfire-kit', qty: 1 }, timeSec: 4 },
  { id: 'torch', name: 'Torch', needs: { wood: 1, fibre: 1 }, needsSkill: { tree: 'survival', level: 1 }, needsFlag: 'hasFire', unlocks: 'Portable light at night', result: { resource: 'torch', qty: 1 }, timeSec: 2 },
  { id: 'wooden-spear', name: 'Wooden Spear', needs: { wood: 2, stone: 1, rope: 1 }, needsSkill: { tree: 'hunting', level: 1 }, needsFlag: null, needsTool: null, unlocks: 'First hunting weapon, short range', result: { resource: 'wooden-spear', qty: 1 }, timeSec: 8 },
  { id: 'bow', name: 'Bow', needs: { wood: 3, fibre: 2 }, needsSkill: { tree: 'hunting', level: 2 }, needsFlag: null, needsTool: null, unlocks: 'Ranged hunting, the bow makes hunting viable', result: { resource: 'bow', qty: 1 }, timeSec: 10 },
  { id: 'arrows', name: 'Arrows', needs: { wood: 1, fibre: 1 }, needsSkill: { tree: 'hunting', level: 2 }, needsFlag: null, needsTool: null, unlocks: 'Ammunition for the bow', result: { resource: 'arrows', qty: 5 }, timeSec: 4 },
  { id: 'fishing-rod', name: 'Fishing Rod', needs: { wood: 2, fibre: 2 }, needsSkill: { tree: 'fishing', level: 1 }, needsFlag: null, needsTool: null, unlocks: 'Catch fish from the river', result: { resource: 'fishing-rod', qty: 1 }, timeSec: 6 },
  { id: 'cooked-meat', name: 'Cooked Meat', needs: { meat_raw: 1, wood: 1 }, needsSkill: { tree: 'cooking', level: 1 }, needsFlag: 'hasFire', unlocks: 'Restores 35 hunger. Raw meat harms when eaten.', result: { resource: 'meat_cooked', qty: 1 }, timeSec: 6 },
  { id: 'cooked-fish', name: 'Cooked Fish', needs: { fish_raw: 1, wood: 1 }, needsSkill: { tree: 'cooking', level: 1 }, needsFlag: 'hasFire', unlocks: 'Restores hunger, a steady river meal', result: { resource: 'fish_cooked', qty: 1 }, timeSec: 6 },
  { id: 'leather', name: 'Leather', needs: {}, needsSkill: { tree: 'butchering', level: 3 }, needsFlag: null, needsTool: null, unlocks: 'Tanned hide for clothing and gear. Needs hide from a hunt.', result: { resource: 'leather', qty: 1 }, timeSec: 12 },
  { id: 'bone-tool', name: 'Bone Tool', needs: { wood: 1 }, needsSkill: { tree: 'butchering', level: 4 }, needsFlag: null, needsTool: null, unlocks: 'Sharper, tougher tools from bone', result: { resource: 'bone-tool', qty: 1 }, timeSec: 8 },
];

// Piece picker data. There is no second registry. The build menu reads
// the canonical PIECES table from src/building/modules.js, the same table
// placement checks, so ids, costs, times, and stamina can never drift.
export { PIECES as BUILD_PIECES } from '../building/modules.js';

// Kinds shown as picker categories, in the order a player builds.
const KIND_ORDER = ['foundation', 'floor', 'wall', 'window', 'door', 'roof', 'stairs', 'pillar', 'beam', 'chimney', 'porch', 'storage', 'workbench', 'fence', 'garden-bed', 'bed'];
export const BUILD_KINDS = KIND_ORDER.filter((k) => PIECES.some((p) => p.kind === k));

// Bestiary. Drops match the hunting system exactly. Rabbit, deer,
// chicken, and boar spawn in the valley. The wolf arrives by respawn
// after 2 to 4 days, never in the initial herd.
export const BESTIARY = [
  { id: 'cow', name: 'Cow', icon: '🐄', temperament: 'Passive', behaviour: 'Wanders and grazes. Flees when you get close.', drops: { meat: 2, hide: 1, bone: 1 }, inValley: true, huntable: false },
  { id: 'sheep', name: 'Sheep', icon: '🐑', temperament: 'Passive', behaviour: 'Wanders and grazes. Flees when you get close.', drops: { meat: 1, hide: 1, bone: 1 }, inValley: true, huntable: false },
  { id: 'pig', name: 'Pig', icon: '🐖', temperament: 'Passive', behaviour: 'Wanders and grazes. Flees when you get close.', drops: { meat: 2, hide: 0, bone: 1 }, inValley: true, huntable: false },
  { id: 'horse', name: 'Horse', icon: '🐎', temperament: 'Wary', behaviour: 'Fast. Flees early, and turns on you briefly when attacked.', drops: { meat: 2, hide: 1, bone: 1 }, inValley: true, huntable: false },
  { id: 'llama', name: 'Llama', icon: '🦙', temperament: 'Passive', behaviour: 'The approachable one. A slow player may come close before it flees.', drops: { meat: 1, hide: 1, bone: 1 }, inValley: true, huntable: false },
  { id: 'rabbit', name: 'Rabbit', icon: '🐇', temperament: 'Passive', behaviour: 'Small, quick, flees at the first sign of you.', drops: { meat: 1, hide: 1, bone: 1 }, inValley: true, huntable: true },
  { id: 'deer', name: 'Deer', icon: '🦌', temperament: 'Passive', behaviour: 'Wary grazer. Flees fast and far.', drops: { meat: 3, hide: 2, bone: 2 }, inValley: true, huntable: true },
  { id: 'chicken', name: 'Chicken', icon: '🐔', temperament: 'Passive', behaviour: 'Pecks and wanders. Flees when chased.', drops: { meat: 1, hide: 0, bone: 1 }, inValley: true, huntable: true },
  { id: 'boar', name: 'Boar', icon: '🐗', temperament: 'Dangerous', behaviour: 'Fights back when cornered or attacked. Risk versus reward.', drops: { meat: 3, hide: 2, bone: 2 }, inValley: true, huntable: true },
  { id: 'wolf', name: 'Wolf', icon: '🐺', temperament: 'Dangerous', behaviour: 'Hunts in the dark. Fights back. Do not chase one alone. Arrives by respawn after 2 to 4 days.', drops: { meat: 2, hide: 2, bone: 2 }, inValley: true, huntable: true },
];

export const LOCATIONS = [
  { id: 'spawn-meadow', name: 'Spawn Meadow', x: 50, y: 50, note: 'Where you wake up' },
  { id: 'forest', name: 'Forest', x: 22, y: 30, note: 'Wood and fibre' },
  { id: 'river', name: 'River', x: 68, y: 72, note: 'Water and clay' },
  { id: 'stone-field', name: 'Stone Field', x: 80, y: 28, note: 'Loose stone' },
  { id: 'quarry', name: 'Quarry', x: 88, y: 55, note: 'Stone and clay' },
  { id: 'hill', name: 'Hill', x: 45, y: 15, note: 'Iron node' },
  { id: 'clearing', name: 'Clearing', x: 30, y: 68, note: 'Open building ground' },
];

function rewardText(quest) {
  const parts = [];
  if (quest.reward && quest.reward.xp) {
    const tree = quest.reward.xp.tree;
    parts.push(tree.charAt(0).toUpperCase() + tree.slice(1) + ' ' + quest.reward.xp.amount + ' XP');
  }
  if (quest.reward && quest.reward.resources) {
    parts.push(Object.entries(quest.reward.resources).map(([id, qty]) => qty + ' ' + resourceName(id)).join(', '));
  }
  return parts.join(' and ') || '';
}

export const QUESTS = QUEST_CHAIN.map((id) => {
  const quest = SYSTEM_QUESTS[id];
  return { id, title: quest.title, steps: quest.steps.map((step) => ({ text: step.text })), reward: rewardText(quest) };
});

export function resourceName(id) {
  return RESOURCES[id] ? RESOURCES[id].name : id;
}

export function resourceIcon(id) {
  return RESOURCES[id] ? RESOURCES[id].icon : '📦';
}

export function formatCost(cost) {
  return Object.entries(cost || {}).map(([id, qty]) => `${resourceIcon(id)}\u00A0${qty}\u00A0${resourceName(id)}`).join(' \u00B7 ');
}

export function clamp01(value) {
  const n = Number(value);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

// No generic skill points exist in the rewrite. This helper only reads
// the older systems model when it is present, so old saves do not break.
export function skillPoints(state) {
  return Object.values((state && state.skills) || {}).reduce((sum, t) => sum + Number((t && t.points) || 0), 0);
}

export function unlockedSkills(state) {
  return Object.values((state && state.skills) || {}).flatMap((t) => t.unlocked || []);
}

export function hasSkill(state, tree, node) {
  const t = state && state.skills && state.skills[tree];
  return Boolean(t && (t.unlocked || []).includes(node));
}

export function hasTreeLevel(state, tree, level) {
  return treeLevel(state, tree) >= Number(level || 1);
}
