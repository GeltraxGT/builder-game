// Domain registries for the Builder-game UI.
// The UI never invents a second state store. It reads GameState and, when a
// systems lane or the building lane supplies a registry, prefers that data.
// These tables are fallbacks that mirror the real systems tables
// (src/systems/skills.js, crafting.js, quests.js, src/building/modules.js)
// so every panel renders before those lanes are wired into main.js.
export const RESOURCES = {
  wood: { id: 'wood', name: 'Wood', icon: '🪵', weight: 1, stackMax: 999 },
  stone: { id: 'stone', name: 'Stone', icon: '🪨', weight: 2, stackMax: 999 },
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
};

// Mirrors src/systems/crafting.js RECIPES. needsSkill is { tree, node }.
export const RECIPES = [
  { id: 'stone-axe', name: 'Stone Axe', needs: { stone: 1, wood: 2, fibre: 2 }, needsSkill: null, needsFlag: null, unlocks: 'Chop trees for 3 wood, faster, less stamina', result: { flag: 'hasAxe' }, timeSec: 5 },
  { id: 'rope', name: 'Rope', needs: { fibre: 3 }, needsSkill: null, needsFlag: null, unlocks: 'Binds wood and thatch in building', result: { resource: 'rope', qty: 1 }, timeSec: 2 },
  { id: 'plank', name: 'Plank', needs: { wood: 2 }, needsSkill: { tree: 'crafting', node: 'woodworking' }, needsFlag: null, unlocks: 'Floors, walls, and furniture', result: { resource: 'plank', qty: 1 }, timeSec: 3 },
  { id: 'campfire-kit', name: 'Campfire Kit', needs: { wood: 3, stone: 2, fibre: 1 }, needsSkill: null, needsFlag: 'hasFire', unlocks: 'Light, warmth radius, cook food', result: { resource: 'campfire-kit', qty: 1 }, timeSec: 4 },
  { id: 'torch', name: 'Torch', needs: { wood: 1, fibre: 1 }, needsSkill: { tree: 'crafting', node: 'fire-keeping' }, needsFlag: 'hasFire', unlocks: 'Portable light at night', result: { resource: 'torch', qty: 1 }, timeSec: 2 },
  { id: 'lean-to-kit', name: 'Lean-to Kit', needs: { wood: 4, fibre: 2 }, needsSkill: { tree: 'building', node: 'shelter-basics' }, needsFlag: null, unlocks: 'First shelter, place it with the build menu', result: { resource: 'lean-to-kit', qty: 1 }, timeSec: 6 },
  // Hunting recipes from PLAN.md. The systems crafting lane has not landed
  // these yet, so they are fallback-only until it does.
  { id: 'wooden-spear', name: 'Wooden Spear', needs: { wood: 2, stone: 1, rope: 1 }, needsSkill: null, needsFlag: null, unlocks: 'First hunting weapon, short range', result: { resource: 'wooden-spear', qty: 1 }, timeSec: 8 },
  { id: 'bow', name: 'Bow', needs: { wood: 3, fibre: 2 }, needsSkill: { tree: 'hunting', node: 'bow' }, needsFlag: null, unlocks: 'Ranged hunting, the bow makes hunting viable', result: { resource: 'bow', qty: 1 }, timeSec: 10 },
  { id: 'arrows', name: 'Arrows', needs: { wood: 1, fibre: 1 }, needsSkill: { tree: 'hunting', node: 'bow' }, needsFlag: null, unlocks: 'Ammunition for the bow', result: { resource: 'arrows', qty: 5 }, timeSec: 4 },
  { id: 'cooked-meat', name: 'Cooked Meat', needs: { food: 1, wood: 1 }, needsSkill: null, needsFlag: 'hasFire', unlocks: 'Restores hunger. Raw meat harms when eaten.', result: { resource: 'cooked-meat', qty: 1 }, timeSec: 6 },
  { id: 'leather', name: 'Leather', needs: {}, needsSkill: { tree: 'hunting', node: 'butchery' }, needsFlag: null, unlocks: 'Tanned hide for clothing and gear. Needs hide from a hunt.', result: { resource: 'leather', qty: 1 }, timeSec: 12 },
  { id: 'bone-tool', name: 'Bone Tool', needs: { wood: 1 }, needsSkill: { tree: 'hunting', node: 'butchery' }, needsFlag: null, unlocks: 'Sharper, tougher tools from bone', result: { resource: 'bone-tool', qty: 1 }, timeSec: 8 },
];

// Tree catalog for the slow-survival rewrite. XP is earned by doing,
// per tree, and each tree levels up on its own. Only Gathering,
// Crafting, Building, and Hunting have designed nodes so far. The rest
// are chapters the coordinator designs next, so the book shows them as
// preview pages, never as invented unlockables.
export const TREE_CATALOG = [
  { id: 'gathering', name: 'Gathering', icon: '🌲', desc: 'Finding and picking what the valley offers.' },
  { id: 'crafting', name: 'Crafting', icon: '🔨', desc: 'Turning raw material into tools and goods.' },
  { id: 'building', name: 'Building', icon: '🏠', desc: 'Raising shelter piece by piece.' },
  { id: 'hunting', name: 'Hunting', icon: '🏹', desc: 'Tracking, stalking, and taking animals.' },
  { id: 'survival', name: 'Survival', icon: '🧭', desc: 'Staying alive: fire, shelter, and reading the weather.' },
  { id: 'butchering', name: 'Butchering', icon: '🥩', desc: 'Dressing a kill into meat, hide, and bone.' },
  { id: 'farming', name: 'Farming', icon: '🌾', desc: 'Growing food near home, season by season.' },
  { id: 'cooking', name: 'Cooking', icon: '🍲', desc: 'Turning raw food into meals that restore more.' },
  { id: 'fishing', name: 'Fishing', icon: '🎣', desc: 'Catching food from the river.' },
  { id: 'woodcutting', name: 'Woodcutting', icon: '🪓', desc: 'Felling trees and working timber.' },
  { id: 'mining', name: 'Mining', icon: '⛏️', desc: 'Quarrying stone, clay, and iron from the earth.' },
];

// Mirrors src/systems/skills.js SKILL_NODES. Node ids are short per tree.
export const SKILL_TREES = {
  gathering: {
    id: 'gathering', name: 'Gathering', icon: '🌲',
    nodes: [
      { id: 'keen-eye', tree: 'gathering', name: 'Keen Eye', desc: 'Spot loose stones and fibre bushes more easily.', cost: 1, requires: [], effect: 'spot-bonus' },
      { id: 'strong-arms', tree: 'gathering', name: 'Strong Arms', desc: 'Punching and chopping cost less stamina.', cost: 1, requires: ['keen-eye'], effect: 'stamina-discount' },
      { id: 'forager', tree: 'gathering', name: 'Forager', desc: 'Gather extra fibre and food from bushes.', cost: 1, requires: [], effect: 'gather-bonus' },
      { id: 'stone-sense', tree: 'gathering', name: 'Stone Sense', desc: 'Find clay and iron deposits in the field.', cost: 2, requires: ['forager'], effect: 'deposit-sense' },
      { id: 'master-gatherer', tree: 'gathering', name: 'Master Gatherer', desc: 'Double yield from every gathering action.', cost: 3, requires: ['strong-arms', 'stone-sense'], effect: 'double-yield' },
    ],
  },
  crafting: {
    id: 'crafting', name: 'Crafting', icon: '🔨',
    nodes: [
      { id: 'knot-tying', tree: 'crafting', name: 'Knot Tying', desc: 'Tie fibre into sturdy rope without waste.', cost: 1, requires: [], effect: 'rope-bonus' },
      { id: 'woodworking', tree: 'crafting', name: 'Woodworking', desc: 'Saw logs into planks. Unlocks the plank recipe.', cost: 1, requires: ['knot-tying'], effect: 'unlock-plank' },
      { id: 'toolcraft', tree: 'crafting', name: 'Toolcraft', desc: 'Shape stone and wood into reliable tools.', cost: 1, requires: ['woodworking'], effect: 'tool-bonus' },
      { id: 'fire-keeping', tree: 'crafting', name: 'Fire Keeping', desc: 'Keep a campfire burning through the night.', cost: 2, requires: ['toolcraft'], effect: 'fire-bonus' },
      { id: 'master-crafter', tree: 'crafting', name: 'Master Crafter', desc: 'Craft twice as fast with fewer materials.', cost: 3, requires: ['fire-keeping'], effect: 'craft-bonus' },
    ],
  },
  building: {
    id: 'building', name: 'Building', icon: '🏠',
    nodes: [
      { id: 'shelter-basics', tree: 'building', name: 'Shelter Basics', desc: 'Lash together a lean-to. Unlocks the lean-to kit.', cost: 1, requires: [], effect: 'unlock-lean-to' },
      { id: 'sturdy-walls', tree: 'building', name: 'Sturdy Walls', desc: 'Raise walls that stand through storms.', cost: 1, requires: ['shelter-basics'], effect: 'wall-bonus' },
      { id: 'roofing', tree: 'building', name: 'Roofing', desc: 'Frame and thatch a watertight roof.', cost: 2, requires: ['shelter-basics'], effect: 'roof-bonus' },
      { id: 'stonework', tree: 'building', name: 'Stonework', desc: 'Cut and lay stone walls and floors.', cost: 2, requires: ['sturdy-walls'], effect: 'stone-bonus', merits: ['Unlocks durable, fireproof stone pieces'], demerits: ['Stone pieces are slow and expensive to place'] },
      { id: 'master-builder', tree: 'building', name: 'Master Builder', desc: 'Design and raise large houses piece by piece.', cost: 3, requires: ['roofing', 'stonework'], effect: 'mansion-bonus', merits: ['Unlocks slate roofs, large windows, and iron doors'], demerits: ['Needs the most skill points of any building node'] },
    ],
  },
  // Hunting tree from PLAN.md. The systems skills lane has not landed a
  // hunting tree yet, so these nodes are fallback-only until it does.
  hunting: {
    id: 'hunting', name: 'Hunting', icon: '🏹',
    nodes: [
      { id: 'tracking', tree: 'hunting', name: 'Tracking', desc: 'Read footprints and animal signs in the world.', cost: 1, requires: [], effect: 'tracking', merits: ['Find animals before they find you'], demerits: ['Signs fade in rain'] },
      { id: 'stealth', tree: 'hunting', name: 'Stealth', desc: 'Crouch and move quietly. Approach closer before prey flees.', cost: 1, requires: ['tracking'], effect: 'stealth', merits: ['Closer shots, fewer failed hunts'], demerits: ['Moving slow costs time and stamina'] },
      { id: 'bow', tree: 'hunting', name: 'Bow', desc: 'Craft and use a bow. Ranged hunting becomes viable.', cost: 2, requires: ['stealth'], effect: 'unlock-bow', merits: ['Hunt from a safe distance', 'Arrows are cheap to make'], demerits: ['Arrows miss in wind', 'Bow needs fibre string'] },
      { id: 'butchery', tree: 'hunting', name: 'Butchery', desc: 'Dress a kill cleanly. More meat, hide, and bone per animal.', cost: 2, requires: ['bow'], effect: 'butchery', merits: ['More drops per hunt', 'Unlocks leather and bone tools'], demerits: ['Butchery takes time at the kill site'] },
    ],
  },
  // Preview chapters. No nodes yet. The coordinator designs these trees.
  survival: { id: 'survival', name: 'Survival', icon: '🧭', nodes: [] },
  butchering: { id: 'butchering', name: 'Butchering', icon: '🥩', nodes: [] },
  farming: { id: 'farming', name: 'Farming', icon: '🌾', nodes: [] },
  cooking: { id: 'cooking', name: 'Cooking', icon: '🍲', nodes: [] },
  fishing: { id: 'fishing', name: 'Fishing', icon: '🎣', nodes: [] },
  woodcutting: { id: 'woodcutting', name: 'Woodcutting', icon: '🪓', nodes: [] },
  mining: { id: 'mining', name: 'Mining', icon: '⛏️', nodes: [] },
};

// Piece picker data. Every entry is ONE placeable piece, never a house.
// Houses are assembled by the player from these pieces on the grid.
// unlockSkill is { tree, node } or null. unlockText names the gate in
// plain words. staminaCost is stamina spent to place one piece.
// Every piece carries merits and demerits. No exception.
export const BUILD_MODULES = [
  { id: 'foundation', tier: 1, kind: 'foundation', name: 'Foundation', cost: { stone: 4, clay: 1 }, timeSec: 30, staminaCost: 15, durability: 95, insulation: 10, fireRisk: 'None', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Stable base, needed on slopes', 'Fireproof'], demerits: ['Costs stone and time', 'Heavy to place'] },
  { id: 'wood-floor', tier: 1, kind: 'floor', name: 'Wood Floor', cost: { wood: 3 }, timeSec: 8, staminaCost: 5, durability: 45, insulation: 20, fireRisk: 'Medium', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Dry footing off the ground', 'Cheap'], demerits: ['Wood floor rots', 'Cold underfoot'] },
  { id: 'stone-floor', tier: 3, kind: 'floor', name: 'Stone Floor', cost: { stone: 4, clay: 1 }, timeSec: 30, staminaCost: 15, durability: 95, insulation: 10, fireRisk: 'None', upkeepPerDay: 0, unlockSkill: { tree: 'building', node: 'stonework' }, unlockText: 'Unlocks after quarrying stone and learning Stonework', merits: ['Durable', 'Fireproof', 'No upkeep'], demerits: ['Cold underfoot', 'Slow to lay'] },
  { id: 'wood-wall', tier: 1, kind: 'wall', name: 'Wood Wall', cost: { wood: 4 }, timeSec: 10, staminaCost: 8, durability: 40, insulation: 30, fireRisk: 'High', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Warm and cheap', 'Quick to raise'], demerits: ['Burns easily', 'Rots in damp'] },
  { id: 'stone-wall', tier: 3, kind: 'wall', name: 'Stone Wall', cost: { stone: 8, clay: 2 }, timeSec: 60, staminaCost: 20, durability: 95, insulation: 20, fireRisk: 'None', upkeepPerDay: 0, unlockSkill: { tree: 'building', node: 'stonework' }, unlockText: 'Unlocks after quarrying stone and learning Stonework', merits: ['Durable', 'Fireproof', 'Almost no upkeep'], demerits: ['Slow to build', 'Expensive', 'Cold without insulation'] },
  { id: 'plaster-wall', tier: 2, kind: 'wall', name: 'Plaster Wall', cost: { clay: 2, wood: 2 }, timeSec: 20, staminaCost: 10, durability: 50, insulation: 45, fireRisk: 'Low', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Warm', 'Smooth bright finish'], demerits: ['Cracks without upkeep', 'Needs river clay'] },
  { id: 'small-window', tier: 2, kind: 'window', name: 'Small Window', cost: { wood: 2, glass: 1 }, timeSec: 8, staminaCost: 4, durability: 30, insulation: 15, fireRisk: 'Low', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Lets light in', 'Cheap glass'], demerits: ['Cold at night', 'Fragile'] },
  { id: 'large-window', tier: 4, kind: 'window', name: 'Large Window', cost: { wood: 2, glass: 4 }, timeSec: 15, staminaCost: 6, durability: 30, insulation: 5, fireRisk: 'None', upkeepPerDay: 0, unlockSkill: { tree: 'building', node: 'master-builder' }, unlockText: 'Unlocks with the Master Builder skill', merits: ['Bright interior', 'Prestige'], demerits: ['Costly glass', 'Cold at night', 'Fragile'] },
  { id: 'wood-door', tier: 1, kind: 'door', name: 'Wood Door', cost: { wood: 3 }, timeSec: 8, staminaCost: 5, durability: 40, insulation: 25, fireRisk: 'Medium', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Keeps animals out', 'Easy to build'], demerits: ['Wood door warps', 'Lets draughts in'] },
  { id: 'iron-door', tier: 4, kind: 'door', name: 'Iron Door', cost: { iron: 3, wood: 1 }, timeSec: 30, staminaCost: 12, durability: 95, insulation: 30, fireRisk: 'None', upkeepPerDay: 0, unlockSkill: { tree: 'building', node: 'master-builder' }, unlockText: 'Unlocks with the Master Builder skill, needs hill iron', merits: ['Very durable', 'Fireproof'], demerits: ['Needs iron', 'Heavy'] },
  { id: 'thatch-roof', tier: 1, kind: 'roof', name: 'Thatch Roof', cost: { wood: 4, thatch: 6 }, timeSec: 15, staminaCost: 10, durability: 30, insulation: 25, fireRisk: 'High', upkeepPerDay: 0, unlockSkill: { tree: 'building', node: 'roofing' }, unlockText: 'Unlocks with the Roofing skill', merits: ['Cheap and fast', 'Keeps rain off when supported'], demerits: ['Thatch is flammable', 'Leaks in rain', 'Collapses without a wall or beam below'] },
  { id: 'wood-roof', tier: 2, kind: 'roof', name: 'Wood Shingle Roof', cost: { wood: 4, plank: 2 }, timeSec: 25, staminaCost: 12, durability: 60, insulation: 45, fireRisk: 'Medium', upkeepPerDay: 1, unlockSkill: { tree: 'building', node: 'roofing' }, unlockText: 'Unlocks with the Roofing skill', merits: ['Warm and sturdy', 'Sheds rain well'], demerits: ['Burns', 'Needs a wall, pillar, or beam below'] },
  { id: 'stone-roof', tier: 3, kind: 'roof', name: 'Stone Roof', cost: { stone: 10, clay: 2 }, timeSec: 70, staminaCost: 25, durability: 100, insulation: 25, fireRisk: 'None', upkeepPerDay: 0, unlockSkill: { tree: 'building', node: 'stonework' }, unlockText: 'Unlocks after quarrying stone and learning Stonework', merits: ['Fireproof', 'Never leaks', 'Very durable'], demerits: ['Heavy, needs strong support', 'Slow and expensive', 'Cold without insulation'] },
  { id: 'slate-roof', tier: 5, kind: 'roof', name: 'Slate Roof', cost: { stone: 8, clay: 2 }, timeSec: 60, staminaCost: 22, durability: 100, insulation: 35, fireRisk: 'None', upkeepPerDay: 0, unlockSkill: { tree: 'building', node: 'master-builder' }, unlockText: 'Unlocks with the Master Builder skill, a later skill', merits: ['Durable', 'Weatherproof', 'Prestige blue slate'], demerits: ['Heavy, needs strong supports', 'Late unlock', 'Slow to place'] },
  { id: 'stairs', tier: 2, kind: 'stairs', name: 'Stairs', cost: { wood: 6, plank: 2 }, timeSec: 20, staminaCost: 10, durability: 50, insulation: 0, fireRisk: 'Medium', upkeepPerDay: 0, unlockSkill: { tree: 'building', node: 'sturdy-walls' }, unlockText: 'Unlocks with the Sturdy Walls skill', merits: ['Reach upper floors', 'Opens two-storey builds'], demerits: ['Costs wood and space', 'No insulation'] },
  { id: 'wood-pillar', tier: 1, kind: 'pillar', name: 'Wood Pillar', cost: { wood: 3 }, timeSec: 10, staminaCost: 6, durability: 45, insulation: 0, fireRisk: 'High', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Supports a roof above it', 'Cheap'], demerits: ['Burns', 'Takes floor space'] },
  { id: 'stone-pillar', tier: 3, kind: 'pillar', name: 'Stone Pillar', cost: { stone: 6 }, timeSec: 40, staminaCost: 18, durability: 95, insulation: 0, fireRisk: 'None', upkeepPerDay: 0, unlockSkill: { tree: 'building', node: 'stonework' }, unlockText: 'Unlocks after quarrying stone and learning Stonework', merits: ['Strong support, fireproof', 'Holds heavy roofs'], demerits: ['Slow and expensive', 'Takes floor space'] },
  { id: 'wood-beam', tier: 1, kind: 'beam', name: 'Wood Beam', cost: { wood: 3 }, timeSec: 12, staminaCost: 6, durability: 45, insulation: 0, fireRisk: 'High', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Supports a roof above it', 'Spans a room'], demerits: ['Burns', 'No insulation on its own'] },
  { id: 'chimney', tier: 3, kind: 'chimney', name: 'Chimney', cost: { stone: 8, clay: 2 }, timeSec: 40, staminaCost: 15, durability: 90, insulation: 5, fireRisk: 'Low', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Smoke out, warmth in', 'Fireproof stone'], demerits: ['Heavy stone cost', 'Needs a fire below'] },
  { id: 'porch', tier: 3, kind: 'porch', name: 'Porch', cost: { wood: 8, plank: 4 }, timeSec: 30, staminaCost: 12, durability: 50, insulation: 5, fireRisk: 'Medium', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Dry entry in rain', 'A place to sit outside'], demerits: ['Extra wood cost', 'Its little roof needs support too'] },
  { id: 'fence', tier: 1, kind: 'fence', name: 'Fence', cost: { wood: 2 }, timeSec: 5, staminaCost: 3, durability: 25, insulation: 0, fireRisk: 'Medium', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Keeps animals out of the garden', 'Cheap'], demerits: ['Burns', 'Rots and needs replacing'] },
  { id: 'garden-bed', tier: 1, kind: 'garden-bed', name: 'Garden Bed', cost: { wood: 2, water: 2 }, timeSec: 10, staminaCost: 5, durability: 30, insulation: 0, fireRisk: 'None', upkeepPerDay: 0, unlockSkill: null, unlockText: null, merits: ['Grows food near home', 'Easy to tend'], demerits: ['Needs water every day', 'Animals eat the crop without a fence'] },
];

// Kinds shown as picker categories, in the order a player builds.
export const BUILD_KINDS = ['foundation', 'floor', 'wall', 'window', 'door', 'roof', 'stairs', 'pillar', 'beam', 'chimney', 'porch', 'fence', 'garden-bed'];

// Bestiary. The first five species are the animals lane herd
// (src/animals/species.js) with its real drops. The last five are planned
// by PLAN.md and are not in the valley yet, so the book says so plainly.
export const BESTIARY = [
  { id: 'cow', name: 'Cow', icon: '🐄', temperament: 'Passive', behaviour: 'Wanders and grazes. Flees when you get close.', drops: { meat: 2, hide: 1, bone: 1 }, inValley: true },
  { id: 'sheep', name: 'Sheep', icon: '🐑', temperament: 'Passive', behaviour: 'Wanders and grazes. Flees when you get close.', drops: { meat: 1, hide: 1, bone: 1 }, inValley: true },
  { id: 'pig', name: 'Pig', icon: '🐖', temperament: 'Passive', behaviour: 'Wanders and grazes. Flees when you get close.', drops: { meat: 2, hide: 0, bone: 1 }, inValley: true },
  { id: 'horse', name: 'Horse', icon: '🐎', temperament: 'Wary', behaviour: 'Fast. Flees early, and turns on you briefly when attacked.', drops: { meat: 2, hide: 1, bone: 1 }, inValley: true },
  { id: 'llama', name: 'Llama', icon: '🦙', temperament: 'Passive', behaviour: 'The approachable one. A slow player may come close before it flees.', drops: { meat: 1, hide: 1, bone: 1 }, inValley: true },
  { id: 'rabbit', name: 'Rabbit', icon: '🐇', temperament: 'Passive', behaviour: 'Small, quick, flees at the first sign of you.', drops: { meat: 1, hide: 0, bone: 0 }, inValley: false },
  { id: 'deer', name: 'Deer', icon: '🦌', temperament: 'Passive', behaviour: 'Wary grazer. Flees fast and far.', drops: { meat: 2, hide: 1, bone: 1 }, inValley: false },
  { id: 'chicken', name: 'Chicken', icon: '🐔', temperament: 'Passive', behaviour: 'Pecks and wanders. Flees when chased.', drops: { meat: 1, hide: 0, bone: 1 }, inValley: false },
  { id: 'boar', name: 'Boar', icon: '🐗', temperament: 'Dangerous', behaviour: 'Fights back when cornered or attacked. Risk versus reward.', drops: { meat: 2, hide: 1, bone: 1 }, inValley: false },
  { id: 'wolf', name: 'Wolf', icon: '🐺', temperament: 'Dangerous', behaviour: 'Hunts in the dark. Fights back. Do not chase one alone.', drops: { meat: 1, hide: 1, bone: 1 }, inValley: false },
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

// Mirrors src/systems/quests.js QUEST_CHAIN. Step text only; the systems
// lane owns the check functions and the live stage.
export const QUESTS = [
  { id: 'first-wood', title: 'Punch Your First Wood', steps: [{ text: 'Find a tree and punch it' }], reward: 'Gathering XP' },
  { id: 'gather-fibre', title: 'Gather Fibre', steps: [{ text: 'Gather fibre from leaf spines and bushes' }], reward: 'Gathering XP' },
  { id: 'pick-stone', title: 'Pick a Stone', steps: [{ text: 'Pick up a loose stone' }], reward: 'Gathering XP' },
  { id: 'craft-axe', title: 'Craft a Stone Axe', steps: [{ text: 'Hold 1 stone, 2 wood, 2 fibre' }, { text: 'Craft the stone axe' }], reward: 'Crafting XP' },
  { id: 'chop-wood', title: 'Chop 10 Wood', steps: [{ text: 'Chop wood with your axe' }], reward: 'Gathering XP' },
  { id: 'discover-fire', title: 'Discover Fire', steps: [{ text: 'Rub wood until it catches' }], reward: 'Crafting XP' },
  { id: 'build-lean-to', title: 'Build a Lean-to', steps: [{ text: 'Assemble a lean-to from pieces' }], reward: 'Building XP' },
  { id: 'build-hut', title: 'Build a Hut', steps: [{ text: 'Assemble a hut from wood and thatch pieces' }], reward: 'Building XP' },
  { id: 'build-timber-house', title: 'Build a Timber House', steps: [{ text: 'Assemble a timber house from pieces' }], reward: 'Building XP' },
  { id: 'build-mansion', title: 'Build a Mansion', steps: [{ text: 'Assemble a mansion from pieces' }, { text: 'Reach building level 3' }], reward: 'Building XP and glass' },
];

export function resourceName(id) {
  return RESOURCES[id] ? RESOURCES[id].name : id;
}

export function resourceIcon(id) {
  return RESOURCES[id] ? RESOURCES[id].icon : '📦';
}

export function formatCost(cost) {
  return Object.entries(cost || {}).map(([id, qty]) => `${resourceIcon(id)} ${qty} ${resourceName(id)}`).join(' · ');
}

export function clamp01(value) {
  const n = Number(value);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

// Skill points live per tree in state.skills[tree].points.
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
