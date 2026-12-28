// Crafting recipes. Data table per PLAN.md:
import { getResource, MAX_CARRY_WEIGHT } from './resources.js';
// Recipe { id, name, needs, needsSkill, needsFlag, result, timeSec }.
// needsSkill is { tree, level }, or an array of them, or null. A
// recipe is learned when every listed tree reaches its level. A
// result with isTool grants a tool at full durability. A result
// with xp grants that tree XP instead of the default crafting XP:
// 5 XP per recipe crafted, 10 XP per tool crafted.
// craft() checks skill gates, flag gate, then materials, in that
// order, and fails cleanly with a reason without consuming anything.
export const RECIPES = {
  'stone-axe': {
    id: 'stone-axe', name: 'Stone Axe',
    needs: { stone: 1, wood: 2, fibre: 2 },
    needsSkill: [{ tree: 'crafting', level: 1 }, { tree: 'woodcutting', level: 1 }],
    needsFlag: null,
    unlocks: 'chop trees for 3 wood, faster, less stamina',
    result: { flag: 'hasAxe', tool: 'stone-axe', isTool: true }, timeSec: 5,
  },
  rope: {
    id: 'rope', name: 'Rope',
    needs: { fibre: 3 },
    needsSkill: { tree: 'crafting', level: 1 }, needsFlag: null,
    unlocks: 'binds wood and thatch in building',
    result: { resource: 'rope', qty: 1 }, timeSec: 2,
  },
  plank: {
    id: 'plank', name: 'Plank',
    needs: { wood: 2 },
    needsSkill: { tree: 'crafting', level: 1 }, needsFlag: null,
    unlocks: 'floors, walls, and furniture',
    result: { resource: 'plank', qty: 1 }, timeSec: 3,
  },
  'campfire-kit': {
    id: 'campfire-kit', name: 'Campfire Kit',
    needs: { wood: 3, stone: 2, fibre: 1 },
    needsSkill: { tree: 'survival', level: 1 }, needsFlag: null,
    unlocks: 'place a campfire: light, warmth in 8 metres, cook food',
    result: { resource: 'campfire-kit', qty: 1, placesFire: true }, timeSec: 4,
  },
  torch: {
    id: 'torch', name: 'Torch',
    needs: { wood: 1, fibre: 1 },
    needsSkill: { tree: 'survival', level: 1 }, needsFlag: 'hasFire',
    unlocks: 'portable light at night',
    result: { resource: 'torch', qty: 1 }, timeSec: 2,
  },
  'wooden-spear': {
    id: 'wooden-spear', name: 'Wooden Spear',
    needs: { wood: 2, stone: 1, rope: 1 },
    needsSkill: { tree: 'hunting', level: 1 }, needsFlag: null,
    unlocks: 'hunt animals at close range, costs 10 stamina per hunt',
    result: { flag: 'hasSpear', tool: 'wooden-spear', isTool: true }, timeSec: 4,
  },
  bow: {
    id: 'bow', name: 'Bow',
    needs: { wood: 2, fibre: 3 },
    needsSkill: { tree: 'hunting', level: 2 }, needsFlag: null,
    unlocks: 'hunt animals at range, costs 5 stamina per hunt',
    result: { flag: 'hasBow', tool: 'bow', isTool: true }, timeSec: 5,
  },
  arrows: {
    id: 'arrows', name: 'Arrows',
    needs: { wood: 1, fibre: 1 },
    needsSkill: { tree: 'hunting', level: 2 }, needsFlag: 'hasBow',
    unlocks: 'ammunition for the bow, 3 arrows per craft',
    result: { resource: 'arrow', qty: 3 }, timeSec: 2,
  },
  'cooked-meat': {
    id: 'cooked-meat', name: 'Cooked Meat',
    needs: { meat_raw: 1 },
    needsSkill: { tree: 'cooking', level: 1 }, needsFlag: 'hasFire',
    unlocks: 'cooked meat restores 35 hunger, raw meat harms',
    result: { resource: 'meat_cooked', qty: 1, countFlag: 'meatCooked' }, timeSec: 3,
    xp: { tree: 'cooking', amount: 3 },
  },
  'cooked-fish': {
    id: 'cooked-fish', name: 'Cooked Fish',
    needs: { fish_raw: 1 },
    needsSkill: { tree: 'cooking', level: 1 }, needsFlag: 'hasFire',
    unlocks: 'cooked fish restores 30 hunger',
    result: { resource: 'fish_cooked', qty: 1 }, timeSec: 3,
    xp: { tree: 'cooking', amount: 3 },
  },
  'smoked-meat': {
    id: 'smoked-meat', name: 'Smoked Meat',
    needs: { meat_raw: 1, wood: 1 },
    needsSkill: { tree: 'cooking', level: 3 }, needsFlag: 'hasFire',
    unlocks: 'smoked meat keeps 10 days instead of 2',
    result: { resource: 'meat_smoked', qty: 1 }, timeSec: 8,
    xp: { tree: 'cooking', amount: 3 },
  },
  stew: {
    id: 'stew', name: 'Stew',
    needs: { meat_cooked: 1, crop_berry: 1, water: 1 },
    needsSkill: { tree: 'cooking', level: 2 }, needsFlag: 'hasFire',
    unlocks: 'a hearty stew, restores 45 hunger',
    result: { resource: 'stew', qty: 1 }, timeSec: 6,
    xp: { tree: 'cooking', amount: 3 },
  },
  bread: {
    id: 'bread', name: 'Bread',
    needs: { crop_wheat: 2, water: 1 },
    needsSkill: [{ tree: 'cooking', level: 2 }, { tree: 'farming', level: 2 }],
    needsFlag: 'hasFire',
    unlocks: 'bread from wheat, restores 20 hunger',
    result: { resource: 'bread', qty: 1 }, timeSec: 6,
    xp: { tree: 'cooking', amount: 3 },
  },
  'boiled-water': {
    id: 'boiled-water', name: 'Boiled Water',
    needs: { water: 1 },
    needsSkill: { tree: 'survival', level: 2 }, needsFlag: 'hasFire',
    unlocks: 'boiled water restores 30 thirst with no sickness risk',
    result: { resource: 'water_boiled', qty: 1 }, timeSec: 4,
    xp: { tree: 'survival', amount: 2 },
  },
  leather: {
    id: 'leather', name: 'Leather',
    needs: { hide: 1 },
    needsSkill: { tree: 'butchering', level: 3 }, needsFlag: 'hasFire',
    unlocks: 'tan hide into leather at the campfire',
    result: { resource: 'leather', qty: 1 }, timeSec: 5,
    xp: { tree: 'butchering', amount: 5 },
  },
  'leather-clothing': {
    id: 'leather-clothing', name: 'Leather Clothing',
    needs: { leather: 2 },
    needsSkill: { tree: 'crafting', level: 3 }, needsFlag: null,
    unlocks: 'warmth retention, halves warmth drain',
    result: { flag: 'hasLeatherClothing' }, timeSec: 6,
  },
  'bone-knife': {
    id: 'bone-knife', name: 'Bone Knife',
    needs: { bone: 1, wood: 1 },
    needsSkill: { tree: 'butchering', level: 4 }, needsFlag: null,
    unlocks: 'a sharper cutting tool from bone and wood',
    result: { flag: 'hasBoneKnife' }, timeSec: 3,
  },
  'stone-pick': {
    id: 'stone-pick', name: 'Stone Pick',
    needs: { wood: 2, stone: 2 },
    needsSkill: { tree: 'mining', level: 2 }, needsFlag: null,
    unlocks: 'quarry stone, 50 uses',
    result: { flag: 'hasPick', tool: 'stone-pick', isTool: true }, timeSec: 5,
  },
  hammer: {
    id: 'hammer', name: 'Hammer',
    needs: { wood: 2, stone: 1 },
    needsSkill: { tree: 'crafting', level: 2 }, needsFlag: null,
    unlocks: 'repair and build with a hammer, 80 uses',
    result: { tool: 'hammer', isTool: true }, timeSec: 4,
  },
  'fishing-rod': {
    id: 'fishing-rod', name: 'Fishing Rod',
    needs: { wood: 2, fibre: 2 },
    needsSkill: { tree: 'fishing', level: 1 }, needsFlag: null,
    unlocks: 'cast a line in the river, 30 uses',
    result: { flag: 'hasFishingRod', tool: 'fishing-rod', isTool: true }, timeSec: 4,
  },
  bait: {
    id: 'bait', name: 'Bait',
    needs: { fibre: 1 },
    needsSkill: { tree: 'fishing', level: 1 }, needsFlag: null,
    unlocks: 'bait for the fishing rod, 2 per craft',
    result: { resource: 'bait', qty: 2 }, timeSec: 1,
    xp: { tree: 'fishing', amount: 2 },
  },
  compost: {
    id: 'compost', name: 'Compost',
    needs: { leaf: 2, fibre: 2 },
    needsSkill: { tree: 'farming', level: 3 }, needsFlag: null,
    unlocks: 'compost speeds crop growth by 1 day',
    result: { resource: 'compost', qty: 1 }, timeSec: 3,
  },
  bandage: {
    id: 'bandage', name: 'Bandage',
    needs: { fibre: 2 },
    needsSkill: { tree: 'survival', level: 4 }, needsFlag: null,
    unlocks: 'first aid, restores 10 health',
    result: { resource: 'bandage', qty: 1 }, timeSec: 2,
  },
};

export function createCrafting(state, emit, inventory, skills, tools) {
  function getRecipe(id) {
    return RECIPES[id] || null;
  }

  function skillGates(recipe) {
    if (!recipe.needsSkill) return [];
    return Array.isArray(recipe.needsSkill) ? recipe.needsSkill : [recipe.needsSkill];
  }

  // Check only. Returns { ok, reason }. Never mutates state.
  function canCraft(id) {
    const recipe = getRecipe(id);
    if (!recipe) return { ok: false, reason: 'unknown recipe: ' + id };
    for (const gate of skillGates(recipe)) {
      const treeData = state.skills[gate.tree];
      const level = treeData ? treeData.level : 0;
      if (level < gate.level) {
        return { ok: false, reason: 'needs ' + gate.tree + ' level ' + gate.level + ', has level ' + level };
      }
    }
    if (recipe.needsFlag && !state.flags[recipe.needsFlag]) {
      return { ok: false, reason: 'needs discovery: ' + recipe.needsFlag };
    }
    if (!inventory.has(recipe.needs)) {
      const short = inventory.missing(recipe.needs);
      const parts = Object.keys(short).map((key) => key + ' x' + short[key]);
      return { ok: false, reason: 'missing ' + parts.join(', ') };
    }
    // Weight is checked before any material is consumed. The result
    // weight is counted after the needs leave the pack, so a craft
    // that frees more weight than it adds always fits.
    if (recipe.result && recipe.result.resource && recipe.result.qty > 0) {
      const res = getResource(recipe.result.resource);
      if (res) {
        let after = inventory.weight();
        for (const [id, qty] of Object.entries(recipe.needs)) {
          const needRes = getResource(id);
          if (needRes) after -= needRes.weight * qty;
        }
        after += res.weight * recipe.result.qty;
        if (after > MAX_CARRY_WEIGHT) {
          return { ok: false, reason: 'over carry weight: result would weigh ' + after.toFixed(1) + ' of ' + MAX_CARRY_WEIGHT + '. Drop or spend stone first.' };
        }
      }
    }
    return { ok: true, reason: null };
  }

  // Craft one unit. Consumes materials, applies the result, grants
  // XP to the tree the recipe names, or crafting XP by default.
  // Returns { ok, reason, result }.
  function craft(id) {
    const check = canCraft(id);
    if (!check.ok) return { ok: false, reason: check.reason, result: null };
    const recipe = getRecipe(id);
    const consumed = inventory.consume(recipe.needs);
    if (!consumed.ok) return { ok: false, reason: 'materials changed mid-craft', result: null };
    let result = null;
    if (recipe.result.flag) {
      state.flags[recipe.result.flag] = true;
      result = { flag: recipe.result.flag };
    } else if (recipe.result.resource && recipe.result.qty > 0) {
      const added = inventory.add(recipe.result.resource, recipe.result.qty);
      result = { resource: recipe.result.resource, qty: added.added };
      if (recipe.result.placesFire) result.placesFire = true;
      if (added.rejected > 0) {
        // canCraft pre-checks weight, so this is a safety net only.
        // Restore the consumed materials instead of eating them.
        for (const [id, qty] of Object.entries(recipe.needs)) inventory.add(id, qty);
        return { ok: false, reason: 'no room for result: ' + added.reason, result: null };
      }
      // countFlag records one completed craft on a flags counter, so a
      // quest can check it even after the product is eaten or spent.
      if (recipe.result.countFlag) {
        state.flags[recipe.result.countFlag] = (state.flags[recipe.result.countFlag] || 0) + 1;
        result.countFlag = recipe.result.countFlag;
      }
    } else {
      result = {};
    }
    if (recipe.result.tool && tools) {
      tools.grant(recipe.result.tool);
      result.tool = recipe.result.tool;
      // A crafted tool is held in the inventory as well as in the tool
      // table, so the gather path, which reads the flag or the inventory
      // item, can use it. Tools are not weight-counted resources.
      state.inv[recipe.result.tool] = (state.inv[recipe.result.tool] || 0) + 1;
    }
    if (recipe.xp) {
      skills.addXp(recipe.xp.tree, recipe.xp.amount);
    } else if (recipe.result.isTool) {
      skills.addXp('crafting', 10);
    } else {
      skills.addXp('crafting', 5);
    }
    emit('craft', { recipe: id, result });
    return { ok: true, reason: null, result };
  }

  function list() {
    return Object.values(RECIPES);
  }

  return { getRecipe, canCraft, craft, list };
}
