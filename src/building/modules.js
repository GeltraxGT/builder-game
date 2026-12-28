// Building data registry for the builder-game.
// Freeform modular construction. No whole house is bought.
// The player places individual pieces. House tiers emerge from what is built.
// The table is the domain model. Placement logic reads it, never re-derives it.
// Every piece carries at least one merit and one demerit. No exception.
//
// Unlocks come from skill tree LEVELS, not generic points and not an unlocked
// skill-id list. Each piece carries `requires`, an array of {tree, level}
// gates. An empty array means free from the start. PLAN.md sets the levels:
// level 1 wood wall, wood floor, thatch roof, fence; level 2 door, window,
// stairs; level 3 stone wall, stone floor, chimney (plus Mining 2); level 4
// slate roof, storage chest, workbench; level 5 fortifications and greenhouse
// pieces; level 6 plus stone stairs and large rooms.

export const GRID_SIZE = 1;

// An unsupported roof, wall, window, door, or upper floor collapses this long
// after validateSupport flags it. The delay is 10 seconds.
export const COLLAPSE_DELAY_MS = 10000;

// XP granted by building actions, per PLAN.md. XP is earned only by doing.
export const XP_PER_PLACE = 5;
export const XP_PER_REPAIR = 3;
export const XP_PER_UPGRADE = 2;

// Support rule per piece.
// ground: sits on the ground, always supported.
// below: storey 0 rests on the ground. Above that it needs a support piece in
//   the same cell one storey below.
// below-or-adjacent: storey 0 rests on the ground. Above that it needs a
//   support piece in the same cell or an adjacent cell one storey below.
// beam-ends: needs a pillar or wall at an adjacent cell, same storey or one below.
export const SUPPORT_RULES = ['ground', 'below', 'below-or-adjacent', 'beam-ends'];

// Kinds that can hold another piece up.
export const SUPPORT_KINDS = new Set(['foundation', 'floor', 'wall', 'window', 'door', 'pillar', 'beam', 'stairs']);

// Kinds that collapse when unsupported. Other kinds only warn.
export const COLLAPSE_KINDS = new Set(['roof', 'wall', 'window', 'door', 'floor']);

// Upgrade map: a piece swaps to a better material where valid. A piece with
// no entry here cannot be upgraded.
export const UPGRADES = {
  wall: 'wall-stone',
  floor: 'floor-stone',
  'roof-thatch': 'roof-wood',
  'roof-wood': 'roof-slate',
  'roof-stone': 'roof-slate',
  door: 'door-reinforced',
  stairs: 'stairs-stone',
  fence: 'spike-wall',
  window: 'window-large',
};

export const PIECE_DATA = {
  foundation: { id: 'foundation', name: 'Foundation', summary: 'A stone base that steadies walls and keeps damp out.', unlock: 'Free from the start.' },
  floor: { id: 'floor', name: 'Wood Floor', summary: 'Walkable boards that keep feet off the damp ground.', unlock: 'Building level 1.' },
  'floor-stone': { id: 'floor-stone', name: 'Stone Floor', summary: 'Cold, hard, fireproof slabs.', unlock: 'Building level 3.' },
  wall: { id: 'wall', name: 'Wood Wall', summary: 'Warm timber boards. The basic wall of every early house.', unlock: 'Building level 1.' },
  'wall-stone': { id: 'wall-stone', name: 'Stone Wall', summary: 'Heavy stone blocks. Slow to raise, hard to burn.', unlock: 'Building level 3.' },
  'spike-wall': { id: 'spike-wall', name: 'Spike Wall', summary: 'A timber wall topped with sharpened spikes.', unlock: 'Building level 5.' },
  'greenhouse-wall': { id: 'greenhouse-wall', name: 'Greenhouse Wall', summary: 'A glass wall that lets light in for winter crops.', unlock: 'Building level 5.' },
  window: { id: 'window', name: 'Window', summary: 'A small glazed opening that lets light in.', unlock: 'Building level 2.' },
  'window-large': { id: 'window-large', name: 'Large Window', summary: 'A wide glazed opening. Bright inside, fragile glass.', unlock: 'Building level 2.' },
  door: { id: 'door', name: 'Door', summary: 'Access and security for one wall slot.', unlock: 'Building level 2.' },
  'door-reinforced': { id: 'door-reinforced', name: 'Reinforced Door', summary: 'Iron-banded door. Hard to break through.', unlock: 'Building level 5.' },
  'roof-thatch': { id: 'roof-thatch', name: 'Thatch Roof', summary: 'Straw over a timber frame. Cheap and fast.', unlock: 'Building level 1.' },
  'roof-wood': { id: 'roof-wood', name: 'Wood Roof', summary: 'Shingled boards that shed rain better than thatch.', unlock: 'Building level 2.' },
  'roof-stone': { id: 'roof-stone', name: 'Stone Roof', summary: 'Stone slabs. Fireproof and heavy.', unlock: 'Building level 3.' },
  'roof-slate': { id: 'roof-slate', name: 'Slate Roof', summary: 'Blue slate tiles. Durable, weatherproof, prestigious.', unlock: 'Building level 4.' },
  'greenhouse-roof': { id: 'greenhouse-roof', name: 'Greenhouse Roof', summary: 'Sloped glass that sheds rain while crops grow.', unlock: 'Building level 5.' },
  stairs: { id: 'stairs', name: 'Stairs', summary: 'Wooden steps to the upper floor.', unlock: 'Building level 2.' },
  'stairs-stone': { id: 'stairs-stone', name: 'Stone Stairs', summary: 'Stone steps to the upper floor. Fireproof and heavy.', unlock: 'Building level 6.' },
  pillar: { id: 'pillar', name: 'Pillar', summary: 'A timber post that holds roofs and beams up.', unlock: 'Building level 1.' },
  beam: { id: 'beam', name: 'Beam', summary: 'A long timber that spans gaps and carries floors and roofs.', unlock: 'Building level 1.' },
  chimney: { id: 'chimney', name: 'Chimney', summary: 'Stone flue that vents campfire smoke and keeps warmth in.', unlock: 'Building level 3 and Mining level 2.' },
  fence: { id: 'fence', name: 'Fence', summary: 'Posts and rails that mark land and keep animals out.', unlock: 'Building level 1.' },
  porch: { id: 'porch', name: 'Porch', summary: 'A covered entry with posts and a little roof.', unlock: 'Building level 2.' },
  'garden-bed': { id: 'garden-bed', name: 'Garden Bed', summary: 'A tended bed that grows food near home.', unlock: 'Building level 1.' },
  bed: { id: 'bed', name: 'Bed', summary: 'A straw mattress on a timber frame. Sleep restores 80 sleep.', unlock: 'Survival level 2.' },
  'storage-chest': { id: 'storage-chest', name: 'Storage Chest', summary: 'A sturdy chest that stores resources near home.', unlock: 'Building level 4.' },
  workbench: { id: 'workbench', name: 'Workbench', summary: 'A solid bench that unlocks advanced crafting.', unlock: 'Building level 4.' },
};

// Roof colour tints for roof pieces. Visual only, no resource cost.
export const ROOF_COLOURS = {
  thatch: 0xc9a86a,
  terracotta: 0xb4552d,
  'blue-slate': 0x4a6b8a,
  wood: 0x8a6b4a,
};

export const WALL_MATERIALS = {
  timber: { label: 'Timber', color: 0x9a7b4f, cost: { wood: 2 } },
  stone: { label: 'Stone', color: 0x8d8d8d, cost: { stone: 4 } },
  plaster: { label: 'Plaster', color: 0xe8ddc8, cost: { clay: 2 } },
};

export const WINDOW_SIZES = {
  small: { label: 'Small', cost: { glass: 1 } },
  medium: { label: 'Medium', cost: { glass: 2 } },
  large: { label: 'Large', cost: { glass: 4 } },
};

export const DOOR_STYLES = {
  plain: { label: 'Plain', cost: {} },
  arched: { label: 'Arched', cost: { wood: 1 } },
  double: { label: 'Double', cost: { wood: 3 } },
};

// Extra resource cost for optional features attached to a placement.
export const OPTION_COSTS = {
  porch: { wood: 4 },
  chimney: { stone: 6 },
  fence: { wood: 2 },
  garden: { fibre: 2, water: 2 },
};

// BuildPiece shape: cost, timeSec, staminaCost, durability, insulation,
// fireRisk, upkeepPerDay, merits, demerits, requires [{tree, level}].
// Level 1 is the starting level, so a piece requiring level 1 is placeable
// by a fresh player. A piece with no requires entry is free from the start.
export const PIECES = [
  {
    id: 'foundation', kind: 'foundation', support: 'ground',
    cost: { stone: 4 }, timeSec: 15, staminaCost: 10,
    durability: 95, insulation: 0, fireRisk: 0, upkeepPerDay: 0,
    requires: [],
    merits: ['Stable base for walls', 'Stops damp rising'],
    demerits: ['Costs stone and time', 'Needs quarried stone'],
  },
  {
    id: 'floor', kind: 'floor', support: 'below',
    cost: { wood: 3 }, timeSec: 8, staminaCost: 5,
    durability: 45, insulation: 20, fireRisk: 40, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 1 }],
    merits: ['Walkable, keeps out damp', 'Cheap'],
    demerits: ['Wood floors rot in rain without a roof', 'Cold underfoot'],
  },
  {
    id: 'floor-stone', kind: 'floor', support: 'below',
    cost: { stone: 4 }, timeSec: 15, staminaCost: 8,
    durability: 90, insulation: 10, fireRisk: 0, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 3 }],
    merits: ['Durable and fireproof', 'Cool in summer'],
    demerits: ['Cold underfoot', 'Slow and heavy to lay'],
  },
  {
    id: 'wall', kind: 'wall', support: 'below',
    cost: { wood: 4 }, timeSec: 10, staminaCost: 6,
    durability: 40, insulation: 30, fireRisk: 50, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 1 }],
    merits: ['Warm and cheap', 'Quick to raise'],
    demerits: ['Burns easily', 'Rots in damp', 'Low durability'],
  },
  {
    id: 'wall-stone', kind: 'wall', support: 'below',
    cost: { stone: 6 }, timeSec: 25, staminaCost: 12,
    durability: 90, insulation: 20, fireRisk: 0, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 3 }],
    merits: ['Durable and fireproof', 'Stands for seasons'],
    demerits: ['Slow and expensive to build', 'Cold without insulation'],
  },
  {
    id: 'spike-wall', kind: 'wall', support: 'below',
    cost: { wood: 6, plank: 2 }, timeSec: 20, staminaCost: 10,
    durability: 70, insulation: 25, fireRisk: 40, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 5 }],
    merits: ['Deters animals and raiders', 'Tougher than a plain wood wall'],
    demerits: ['Costs planks as well as wood', 'Spikes block your own shortcut over the wall'],
  },
  {
    id: 'greenhouse-wall', kind: 'wall', support: 'below',
    cost: { wood: 2, glass: 4 }, timeSec: 15, staminaCost: 6,
    durability: 35, insulation: 40, fireRisk: 10, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 5 }],
    merits: ['Lets light in for winter crops', 'Warm inside'],
    demerits: ['Fragile glass', 'Cold at night without a heat source'],
  },
  {
    id: 'window', kind: 'window', support: 'below',
    cost: { wood: 2, glass: 2 }, timeSec: 8, staminaCost: 5,
    durability: 30, insulation: 15, fireRisk: 20, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 2 }],
    merits: ['Lets light in', 'Cheap glass'],
    demerits: ['Fragile', 'Draughty'],
  },
  {
    id: 'window-large', kind: 'window', support: 'below',
    cost: { wood: 3, glass: 5 }, timeSec: 12, staminaCost: 6,
    durability: 20, insulation: 5, fireRisk: 20, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 2 }],
    merits: ['Bright interior', 'Adds prestige'],
    demerits: ['Costly glass', 'Cold at night', 'Fragile'],
  },
  {
    id: 'door', kind: 'door', support: 'below',
    cost: { wood: 3 }, timeSec: 8, staminaCost: 5,
    durability: 40, insulation: 25, fireRisk: 40, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 2 }],
    merits: ['Access and security', 'Easy to build'],
    demerits: ['Wood doors burn', 'Lets draughts in'],
  },
  {
    id: 'door-reinforced', kind: 'door', support: 'below',
    cost: { wood: 4, iron: 3 }, timeSec: 20, staminaCost: 8,
    durability: 85, insulation: 25, fireRisk: 20, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 5 }],
    merits: ['Hard to break through', 'Locks securely'],
    demerits: ['Costs iron', 'Heavy, slow to open'],
  },
  {
    id: 'roof-thatch', kind: 'roof', support: 'below-or-adjacent',
    cost: { wood: 2, thatch: 6 }, timeSec: 15, staminaCost: 8,
    durability: 30, insulation: 25, fireRisk: 70, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 1 }],
    merits: ['Cheap and fast', 'Light to carry'],
    demerits: ['Flammable', 'Leaks in rain', 'Collapses without a wall, pillar, or beam below'],
  },
  {
    id: 'roof-wood', kind: 'roof', support: 'below-or-adjacent',
    cost: { wood: 6, plank: 2 }, timeSec: 20, staminaCost: 8,
    durability: 55, insulation: 30, fireRisk: 45, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 2 }],
    merits: ['Sturdy', 'Sheds rain better than thatch'],
    demerits: ['Burns', 'Rots in damp'],
  },
  {
    id: 'roof-stone', kind: 'roof', support: 'below-or-adjacent',
    cost: { stone: 8 }, timeSec: 35, staminaCost: 14,
    durability: 90, insulation: 20, fireRisk: 0, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 3 }],
    merits: ['Fireproof and durable', 'Never leaks'],
    demerits: ['Very heavy, needs strong supports', 'Slow to build'],
  },
  {
    id: 'roof-slate', kind: 'roof', support: 'below-or-adjacent',
    cost: { stone: 6, clay: 2 }, timeSec: 40, staminaCost: 14,
    durability: 95, insulation: 35, fireRisk: 0, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 4 }],
    merits: ['Durable and weatherproof', 'Prestigious look'],
    demerits: ['Heavy, needs strong supports', 'Late unlock, costly materials'],
  },
  {
    id: 'greenhouse-roof', kind: 'roof', support: 'below-or-adjacent',
    cost: { wood: 2, glass: 4 }, timeSec: 20, staminaCost: 8,
    durability: 35, insulation: 40, fireRisk: 10, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 5 }],
    merits: ['Lets light in for winter crops', 'Sheds rain while crops grow'],
    demerits: ['Fragile glass', 'Needs a wall, pillar, or beam below'],
  },
  {
    id: 'stairs', kind: 'stairs', support: 'below-or-adjacent',
    cost: { wood: 6, plank: 2 }, timeSec: 20, staminaCost: 8,
    durability: 50, insulation: 0, fireRisk: 40, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 2 }],
    merits: ['Reaches upper floors', 'Sturdy underfoot'],
    demerits: ['Costs wood and floor space', 'Wood burns'],
  },
  {
    id: 'stairs-stone', kind: 'stairs', support: 'below-or-adjacent',
    cost: { stone: 8 }, timeSec: 30, staminaCost: 12,
    durability: 90, insulation: 0, fireRisk: 0, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 6 }],
    merits: ['Fireproof and durable', 'Carries heavy loads'],
    demerits: ['Slow and expensive', 'Cold underfoot'],
  },
  {
    id: 'pillar', kind: 'pillar', support: 'below',
    cost: { wood: 4 }, timeSec: 10, staminaCost: 6,
    durability: 45, insulation: 0, fireRisk: 45, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 1 }],
    merits: ['Holds roofs and beams up', 'Cheap'],
    demerits: ['Burns', 'Takes floor space'],
  },
  {
    id: 'beam', kind: 'beam', support: 'beam-ends',
    cost: { wood: 4, plank: 2 }, timeSec: 12, staminaCost: 6,
    durability: 50, insulation: 0, fireRisk: 45, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 1 }],
    merits: ['Spans gaps', 'Carries floors and roofs'],
    demerits: ['Burns', 'Sags under stone'],
  },
  {
    id: 'chimney', kind: 'chimney', support: 'below-or-adjacent',
    cost: { stone: 8, clay: 2 }, timeSec: 40, staminaCost: 12,
    durability: 90, insulation: 5, fireRisk: 5, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 3 }, { tree: 'mining', level: 2 }],
    merits: ['Vents campfire smoke', 'Keeps warmth in'],
    demerits: ['Costs stone and clay', 'Needs a fire below'],
  },
  {
    id: 'fence', kind: 'fence', support: 'ground',
    cost: { wood: 2 }, timeSec: 5, staminaCost: 3,
    durability: 25, insulation: 0, fireRisk: 40, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 1 }],
    merits: ['Keeps animals out', 'Marks your land'],
    demerits: ['Wood fences rot and burn', 'Low durability'],
  },
  {
    id: 'porch', kind: 'porch', support: 'below-or-adjacent',
    cost: { wood: 8, plank: 4 }, timeSec: 30, staminaCost: 10,
    durability: 50, insulation: 5, fireRisk: 40, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 2 }],
    merits: ['Dry entry in rain', 'A place to sit outside'],
    demerits: ['Extra wood cost', 'Its little roof needs support too'],
  },
  {
    id: 'garden-bed', kind: 'garden-bed', support: 'ground',
    cost: { wood: 2, water: 2 }, timeSec: 10, staminaCost: 4,
    durability: 30, insulation: 0, fireRisk: 0, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 1 }],
    merits: ['Grows food near home', 'Easy to tend'],
    demerits: ['Needs water every day', 'Animals eat the crop without a fence'],
  },
  {
    id: 'bed', kind: 'bed', support: 'ground',
    cost: { wood: 4, fibre: 2 }, timeSec: 10, staminaCost: 5,
    durability: 50, insulation: 40, fireRisk: 20, upkeepPerDay: 0,
    requires: [{ tree: 'survival', level: 2 }],
    merits: ['Sleep restores 80 sleep', 'Warm, off the cold ground'],
    demerits: ['Needs shelter from rain', 'Straw needs replacing after seasons'],
  },
  {
    id: 'storage-chest', kind: 'storage', support: 'ground',
    cost: { wood: 6, iron: 2 }, timeSec: 20, staminaCost: 8,
    durability: 60, insulation: 0, fireRisk: 30, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 4 }],
    merits: ['Stores resources near home', 'Keeps supplies dry'],
    demerits: ['Costs wood and iron', 'Can be raided by animals if outside'],
  },
  {
    id: 'workbench', kind: 'workbench', support: 'ground',
    cost: { wood: 8, stone: 4 }, timeSec: 30, staminaCost: 10,
    durability: 70, insulation: 0, fireRisk: 30, upkeepPerDay: 0,
    requires: [{ tree: 'building', level: 4 }],
    merits: ['Unlocks advanced crafting', 'A sturdy work surface'],
    demerits: ['Costs wood and stone', 'Needs shelter from rain'],
  },
];

export const PIECE_MAP = new Map(PIECES.map((p) => [p.id, p]));

export function getPiece(pieceId) {
  return PIECE_MAP.get(pieceId) || null;
}

// Full placement cost: base cost plus customisation deltas. Pure function.
export function placementCost(pieceId, options = {}) {
  const def = getPiece(pieceId);
  if (!def) return null;
  const cost = { ...def.cost };
  const add = (delta) => {
    for (const [res, qty] of Object.entries(delta || {})) {
      cost[res] = (cost[res] || 0) + qty;
    }
  };
  if (options.wallMaterial && WALL_MATERIALS[options.wallMaterial]) add(WALL_MATERIALS[options.wallMaterial].cost);
  if (options.windowSize && WINDOW_SIZES[options.windowSize]) add(WINDOW_SIZES[options.windowSize].cost);
  if (options.doorStyle && DOOR_STYLES[options.doorStyle]) add(DOOR_STYLES[options.doorStyle].cost);
  if (options.porch) add(OPTION_COSTS.porch);
  if (options.chimney) add(OPTION_COSTS.chimney);
  if (options.fence) add(OPTION_COSTS.fence);
  if (options.garden) add(OPTION_COSTS.garden);
  return cost;
}

// Repair cost is half the base placement cost, rounded up per resource.
export function repairCost(pieceId) {
  const def = getPiece(pieceId);
  if (!def) return null;
  const cost = {};
  for (const [res, qty] of Object.entries(def.cost)) {
    cost[res] = Math.ceil(qty / 2);
  }
  return cost;
}

// Repair stamina is half the placement stamina, rounded up, at least 1.
export function repairStamina(pieceId) {
  const def = getPiece(pieceId);
  if (!def) return null;
  return Math.max(1, Math.ceil(def.staminaCost / 2));
}

// The piece this piece upgrades to, or null when it cannot be upgraded.
export function upgradeTarget(pieceId) {
  return UPGRADES[pieceId] || null;
}

// Upgrade cost is the extra material over what the current piece already
// used: the target cost minus the current cost, floored at zero per resource.
export function upgradeCost(pieceId) {
  const targetId = upgradeTarget(pieceId);
  if (!targetId) return null;
  const from = getPiece(pieceId);
  const to = getPiece(targetId);
  if (!from || !to) return null;
  const cost = {};
  for (const [res, qty] of Object.entries(to.cost)) {
    const extra = qty - (from.cost[res] || 0);
    if (extra > 0) cost[res] = extra;
  }
  return cost;
}

// describe() returns the numbers and tradeoffs the build menu shows for one piece.
export function describe(pieceId) {
  const def = getPiece(pieceId);
  if (!def) return null;
  const info = PIECE_DATA[pieceId] || {};
  return {
    id: def.id,
    name: info.name || def.id,
    kind: def.kind,
    support: def.support,
    unlock: info.unlock || '',
    requires: def.requires.map((r) => ({ ...r })),
    repairCost: repairCost(pieceId),
    repairStamina: repairStamina(pieceId),
    upgradeTo: upgradeTarget(pieceId),
    upgradeCost: upgradeCost(pieceId),
    cost: { ...def.cost },
    timeSec: def.timeSec,
    staminaCost: def.staminaCost,
    durability: def.durability,
    insulation: def.insulation,
    fireRisk: def.fireRisk,
    upkeepPerDay: def.upkeepPerDay,
    merits: [...def.merits],
    demerits: [...def.demerits],
  };
}

// The house tier emerges from what the player assembled. Pure function.
export function assessBuild(placed) {
  const pieces = placed.length;
  let storeys = 0;
  let hasStone = false;
  let hasGlass = false;
  for (const p of placed) {
    const def = getPiece(p.pieceId);
    if (!def) continue;
    storeys = Math.max(storeys, (p.grid?.y ?? 0) + 1);
    if (def.id.includes('stone') || def.id.includes('slate')) hasStone = true;
    if (def.kind === 'window') hasGlass = true;
  }
  let label = 'empty plot';
  if (pieces === 0) label = 'empty plot';
  else if (pieces < 6) label = 'lean-to';
  else if (pieces < 15) label = 'hut';
  else if (pieces < 40) label = 'house';
  else if (pieces < 80) label = 'grand house';
  else label = hasStone && hasGlass ? 'mansion' : 'grand house';
  return { pieces, storeys, hasStone, hasGlass, label };
}
