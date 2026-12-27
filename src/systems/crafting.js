// Crafting recipes. Data table per PLAN.md:
// Recipe { id, name, needs, needsSkill, unlocks, result, timeSec }.
// needsSkill is { tree, node } or null. needsFlag is a state.flags key
// that must be true, or null. result is { resource, qty } or { flag }.
// A resource result may also carry countFlag, a flags key incremented
// once per craft.
// craft() checks skill gate, flag gate, then materials, in that order,
// and fails cleanly with a reason without consuming anything.
export const RECIPES = {
  'stone-axe': {
    id: 'stone-axe', name: 'Stone Axe',
    needs: { stone: 1, wood: 2, fibre: 2 },
    needsSkill: null, needsFlag: null,
    unlocks: 'chop trees for 3 wood, faster, less stamina',
    result: { flag: 'hasAxe' }, timeSec: 5,
  },
  rope: {
    id: 'rope', name: 'Rope',
    needs: { fibre: 3 },
    needsSkill: null, needsFlag: null,
    unlocks: 'binds wood and thatch in building',
    result: { resource: 'rope', qty: 1 }, timeSec: 2,
  },
  plank: {
    id: 'plank', name: 'Plank',
    needs: { wood: 2 },
    needsSkill: { tree: 'crafting', node: 'woodworking' }, needsFlag: null,
    unlocks: 'floors, walls, and furniture',
    result: { resource: 'plank', qty: 1 }, timeSec: 3,
  },
  'campfire-kit': {
    id: 'campfire-kit', name: 'Campfire Kit',
    needs: { wood: 3, stone: 2, fibre: 1 },
    needsSkill: null, needsFlag: 'hasFire',
    unlocks: 'light, warmth radius, cook food',
    result: { resource: 'campfire-kit', qty: 1 }, timeSec: 4,
  },
  torch: {
    id: 'torch', name: 'Torch',
    needs: { wood: 1, fibre: 1 },
    needsSkill: { tree: 'crafting', node: 'fire-keeping' }, needsFlag: 'hasFire',
    unlocks: 'portable light at night',
    result: { resource: 'torch', qty: 1 }, timeSec: 2,
  },
  'lean-to-kit': {
    id: 'lean-to-kit', name: 'Lean-to Kit',
    needs: { wood: 4, fibre: 2 },
    needsSkill: { tree: 'building', node: 'shelter-basics' }, needsFlag: null,
    unlocks: 'first shelter, place it with the build menu',
    result: { resource: 'lean-to-kit', qty: 1 }, timeSec: 6,
  },
  'wooden-spear': {
    id: 'wooden-spear', name: 'Wooden Spear',
    needs: { wood: 2, stone: 1, rope: 1 },
    needsSkill: null, needsFlag: null,
    unlocks: 'hunt animals at close range, costs 10 stamina per hunt',
    result: { flag: 'hasSpear' }, timeSec: 4,
  },
  bow: {
    id: 'bow', name: 'Bow',
    needs: { wood: 2, fibre: 3 },
    needsSkill: { tree: 'hunting', node: 'bow' }, needsFlag: null,
    unlocks: 'hunt animals at range, costs 5 stamina per hunt',
    result: { flag: 'hasBow' }, timeSec: 5,
  },
  arrows: {
    id: 'arrows', name: 'Arrows',
    needs: { wood: 1, fibre: 1 },
    needsSkill: null, needsFlag: 'hasBow',
    unlocks: 'ammunition for the bow, 3 arrows per craft',
    result: { resource: 'arrow', qty: 3 }, timeSec: 2,
  },
  'cooked-meat': {
    id: 'cooked-meat', name: 'Cooked Meat',
    needs: { meat_raw: 1 },
    needsSkill: null, needsFlag: 'hasFire',
    unlocks: 'cooked meat restores 30 hunger, raw meat harms',
    result: { resource: 'meat_cooked', qty: 1, countFlag: 'meatCooked' }, timeSec: 3,
  },
  leather: {
    id: 'leather', name: 'Leather',
    needs: { hide: 1 },
    needsSkill: null, needsFlag: 'hasFire',
    unlocks: 'tan hide into leather at the campfire',
    result: { resource: 'leather', qty: 1 }, timeSec: 5,
  },
  'leather-clothing': {
    id: 'leather-clothing', name: 'Leather Clothing',
    needs: { leather: 2 },
    needsSkill: null, needsFlag: null,
    unlocks: 'warmth retention, halves warmth drain',
    result: { flag: 'hasLeatherClothing' }, timeSec: 6,
  },
  'bone-knife': {
    id: 'bone-knife', name: 'Bone Knife',
    needs: { bone: 1, wood: 1 },
    needsSkill: null, needsFlag: null,
    unlocks: 'a sharper cutting tool from bone and wood',
    result: { flag: 'hasBoneKnife' }, timeSec: 3,
  },
};

export function createCrafting(state, emit, inventory, skills) {
  function getRecipe(id) {
    return RECIPES[id] || null;
  }

  // Check only. Returns { ok, reason }. Never mutates state.
  function canCraft(id) {
    const recipe = getRecipe(id);
    if (!recipe) return { ok: false, reason: 'unknown recipe: ' + id };
    if (recipe.needsSkill && !skills.has(recipe.needsSkill.tree, recipe.needsSkill.node)) {
      return { ok: false, reason: 'needs skill ' + recipe.needsSkill.tree + ':' + recipe.needsSkill.node };
    }
    if (recipe.needsFlag && !state.flags[recipe.needsFlag]) {
      return { ok: false, reason: 'needs discovery: ' + recipe.needsFlag };
    }
    if (!inventory.has(recipe.needs)) {
      const short = inventory.missing(recipe.needs);
      const parts = Object.keys(short).map((key) => key + ' x' + short[key]);
      return { ok: false, reason: 'missing ' + parts.join(', ') };
    }
    return { ok: true, reason: null };
  }

  // Craft one unit. Consumes materials, applies the result, grants
  // crafting XP. Returns { ok, reason, result }.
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
    } else {
      const added = inventory.add(recipe.result.resource, recipe.result.qty);
      result = { resource: recipe.result.resource, qty: added.added };
      if (added.rejected > 0) {
        return { ok: false, reason: 'no room for result: ' + added.reason, result: null };
      }
      // countFlag records one completed craft on a flags counter, so a
      // quest can check it even after the product is eaten or spent.
      if (recipe.result.countFlag) {
        state.flags[recipe.result.countFlag] = (state.flags[recipe.result.countFlag] || 0) + 1;
        result.countFlag = recipe.result.countFlag;
      }
    }
    skills.addXp('crafting', 10);
    emit('craft', { recipe: id, result });
    return { ok: true, reason: null, result };
  }

  function list() {
    return Object.values(RECIPES);
  }

  return { getRecipe, canCraft, craft, list };
}
