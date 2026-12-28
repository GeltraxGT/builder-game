// Resource registry. Single source of truth for every resource id.
// Shape per PLAN.md: { id, name, icon, weight, stackMax, perishable, spoilDays }.
// Weight is in arbitrary carry units. stackMax caps one inventory slot.
// spoilDays is the number of in-game days before the food spoils.
export const RESOURCES = {
  wood: { id: 'wood', name: 'Wood', icon: 'wood', weight: 1.0, stackMax: 99 },
  stone: { id: 'stone', name: 'Stone', icon: 'stone', weight: 0.5, stackMax: 99 },
  fibre: { id: 'fibre', name: 'Fibre', icon: 'fibre', weight: 0.2, stackMax: 99 },
  leaf: { id: 'leaf', name: 'Leaf', icon: 'leaf', weight: 0.1, stackMax: 99 },
  food: { id: 'food', name: 'Food', icon: 'food', weight: 0.5, stackMax: 50 },
  water: { id: 'water', name: 'Water', icon: 'water', weight: 1.0, stackMax: 20 },
  water_boiled: { id: 'water_boiled', name: 'Boiled Water', icon: 'water_boiled', weight: 1.0, stackMax: 20 },
  clay: { id: 'clay', name: 'Clay', icon: 'clay', weight: 1.5, stackMax: 99 },
  iron: { id: 'iron', name: 'Iron', icon: 'iron', weight: 3.0, stackMax: 99 },
  rope: { id: 'rope', name: 'Rope', icon: 'rope', weight: 0.5, stackMax: 50 },
  sinew: { id: 'sinew', name: 'Sinew', icon: 'sinew', weight: 0.2, stackMax: 50 },
  plank: { id: 'plank', name: 'Plank', icon: 'plank', weight: 1.5, stackMax: 99 },
  thatch: { id: 'thatch', name: 'Thatch', icon: 'thatch', weight: 0.8, stackMax: 99 },
  glass: { id: 'glass', name: 'Glass', icon: 'glass', weight: 1.0, stackMax: 50 },
  meat_raw: { id: 'meat_raw', name: 'Raw Meat', icon: 'meat_raw', weight: 0.5, stackMax: 50, perishable: true, spoilDays: 2 },
  meat_cooked: { id: 'meat_cooked', name: 'Cooked Meat', icon: 'meat_cooked', weight: 0.5, stackMax: 50, perishable: true, spoilDays: 4 },
  meat_smoked: { id: 'meat_smoked', name: 'Smoked Meat', icon: 'meat_smoked', weight: 0.5, stackMax: 50, perishable: true, spoilDays: 10 },
  hide: { id: 'hide', name: 'Hide', icon: 'hide', weight: 1.0, stackMax: 50 },
  leather: { id: 'leather', name: 'Leather', icon: 'leather', weight: 0.8, stackMax: 50 },
  bone: { id: 'bone', name: 'Bone', icon: 'bone', weight: 0.5, stackMax: 99 },
  arrow: { id: 'arrow', name: 'Arrow', icon: 'arrow', weight: 0.1, stackMax: 50 },
  bait: { id: 'bait', name: 'Bait', icon: 'bait', weight: 0.1, stackMax: 50 },
  fish_raw: { id: 'fish_raw', name: 'Raw Fish', icon: 'fish_raw', weight: 0.5, stackMax: 50, perishable: true, spoilDays: 2 },
  fish_cooked: { id: 'fish_cooked', name: 'Cooked Fish', icon: 'fish_cooked', weight: 0.5, stackMax: 50, perishable: true, spoilDays: 4 },
  seed_wheat: { id: 'seed_wheat', name: 'Wheat Seed', icon: 'seed_wheat', weight: 0.1, stackMax: 99 },
  seed_berry: { id: 'seed_berry', name: 'Berry Seed', icon: 'seed_berry', weight: 0.1, stackMax: 99 },
  crop_wheat: { id: 'crop_wheat', name: 'Wheat', icon: 'crop_wheat', weight: 0.5, stackMax: 99 },
  crop_berry: { id: 'crop_berry', name: 'Berries', icon: 'crop_berry', weight: 0.3, stackMax: 50, perishable: true, spoilDays: 3 },
  compost: { id: 'compost', name: 'Compost', icon: 'compost', weight: 0.5, stackMax: 50 },
  herb: { id: 'herb', name: 'Herb', icon: 'herb', weight: 0.1, stackMax: 50 },
  bandage: { id: 'bandage', name: 'Bandage', icon: 'bandage', weight: 0.1, stackMax: 20 },
  charcoal: { id: 'charcoal', name: 'Charcoal', icon: 'charcoal', weight: 0.5, stackMax: 50 },
  stew: { id: 'stew', name: 'Stew', icon: 'stew', weight: 0.8, stackMax: 20, perishable: true, spoilDays: 4 },
  bread: { id: 'bread', name: 'Bread', icon: 'bread', weight: 0.5, stackMax: 20, perishable: true, spoilDays: 4 },
  'campfire-kit': { id: 'campfire-kit', name: 'Campfire Kit', icon: 'campfire-kit', weight: 2.0, stackMax: 5 },
  torch: { id: 'torch', name: 'Torch', icon: 'torch', weight: 0.5, stackMax: 10 },
  'lean-to-kit': { id: 'lean-to-kit', name: 'Lean-to Kit', icon: 'lean-to-kit', weight: 4.0, stackMax: 5 },
};

// Total weight the player can carry. Stone weighs 0.5, so the 50-stone
// Mining level 2 path weighs 25 and fits under the cap with room to craft.
export const MAX_CARRY_WEIGHT = 60;

export function getResource(id) {
  return RESOURCES[id] || null;
}

export function resourceIds() {
  return Object.keys(RESOURCES);
}
