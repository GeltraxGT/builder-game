// Skill trees. Data tables gate recipes and building tiers.
// Shape per PLAN.md: SkillNode { id, tree, name, desc, cost, requires, effect }.
// XP comes from actions. Each level grants 1 skill point. Unlocking a node
// spends points and requires its prerequisite nodes.
export const SKILL_TREES = ['gathering', 'crafting', 'building', 'hunting'];

export const SKILL_NODES = {
  'gathering:keen-eye': { id: 'keen-eye', tree: 'gathering', name: 'Keen Eye', desc: 'Spot loose stones and fibre bushes more easily.', cost: 1, requires: [], effect: 'spot-bonus' },
  'gathering:strong-arms': { id: 'strong-arms', tree: 'gathering', name: 'Strong Arms', desc: 'Punching and chopping cost less stamina.', cost: 1, requires: ['keen-eye'], effect: 'stamina-discount' },
  'gathering:forager': { id: 'forager', tree: 'gathering', name: 'Forager', desc: 'Gather extra fibre and food from bushes.', cost: 1, requires: [], effect: 'gather-bonus' },
  'gathering:stone-sense': { id: 'stone-sense', tree: 'gathering', name: 'Stone Sense', desc: 'Find clay and iron deposits in the field.', cost: 2, requires: ['forager'], effect: 'deposit-sense' },
  'gathering:master-gatherer': { id: 'master-gatherer', tree: 'gathering', name: 'Master Gatherer', desc: 'Double yield from every gathering action.', cost: 3, requires: ['strong-arms', 'stone-sense'], effect: 'double-yield' },
  'crafting:knot-tying': { id: 'knot-tying', tree: 'crafting', name: 'Knot Tying', desc: 'Tie fibre into sturdy rope without waste.', cost: 1, requires: [], effect: 'rope-bonus' },
  'crafting:woodworking': { id: 'woodworking', tree: 'crafting', name: 'Woodworking', desc: 'Saw logs into planks. Unlocks the plank recipe.', cost: 1, requires: ['knot-tying'], effect: 'unlock-plank' },
  'crafting:toolcraft': { id: 'toolcraft', tree: 'crafting', name: 'Toolcraft', desc: 'Shape stone and wood into reliable tools.', cost: 1, requires: ['woodworking'], effect: 'tool-bonus' },
  'crafting:fire-keeping': { id: 'fire-keeping', tree: 'crafting', name: 'Fire Keeping', desc: 'Keep a campfire burning through the night.', cost: 2, requires: ['toolcraft'], effect: 'fire-bonus' },
  'crafting:master-crafter': { id: 'master-crafter', tree: 'crafting', name: 'Master Crafter', desc: 'Craft twice as fast with fewer materials.', cost: 3, requires: ['fire-keeping'], effect: 'craft-bonus' },
  'building:shelter-basics': { id: 'shelter-basics', tree: 'building', name: 'Shelter Basics', desc: 'Lash together a lean-to. Unlocks the lean-to kit.', cost: 1, requires: [], effect: 'unlock-lean-to' },
  'building:sturdy-walls': { id: 'sturdy-walls', tree: 'building', name: 'Sturdy Walls', desc: 'Raise walls that stand through storms.', cost: 1, requires: ['shelter-basics'], effect: 'wall-bonus' },
  'building:roofing': { id: 'roofing', tree: 'building', name: 'Roofing', desc: 'Frame and thatch a watertight roof.', cost: 2, requires: ['shelter-basics'], effect: 'roof-bonus' },
  'building:stonework': { id: 'stonework', tree: 'building', name: 'Stonework', desc: 'Cut and lay stone walls and floors.', cost: 2, requires: ['sturdy-walls'], effect: 'stone-bonus' },
  'building:master-builder': { id: 'master-builder', tree: 'building', name: 'Master Builder', desc: 'Design and raise a mansion.', cost: 3, requires: ['roofing', 'stonework'], effect: 'mansion-bonus' },
  'hunting:tracking': { id: 'tracking', tree: 'hunting', name: 'Tracking', desc: 'Read footprints and animal signs. Tracking grants double XP.', cost: 1, requires: [], effect: 'track-bonus' },
  'hunting:stealth': { id: 'stealth', tree: 'hunting', name: 'Stealth', desc: 'Crouch and move quietly. Hunting costs half stamina.', cost: 1, requires: ['tracking'], effect: 'stealth-bonus' },
  'hunting:bow': { id: 'bow', tree: 'hunting', name: 'Bow', desc: 'String and shoot a bow. Unlocks the bow recipe.', cost: 2, requires: ['stealth'], effect: 'unlock-bow' },
  'hunting:butchery': { id: 'butchery', tree: 'hunting', name: 'Butchery', desc: 'Dress a kill cleanly. Every hunt drops 1 extra meat and 1 extra hide.', cost: 1, requires: ['tracking'], effect: 'butchery-bonus' },
  'hunting:trapper': { id: 'trapper', tree: 'hunting', name: 'Trapper', desc: 'Set traps that hold passive prey. Hunting them costs no stamina.', cost: 2, requires: ['stealth'], effect: 'trap-bonus' },
};

// XP needed to go from level L to L+1. Level is 1-based; anything below
// 1 costs the same as level 1, so a level 0 tree can never stall the loop.
export function xpForLevel(level) {
  return 100 * Math.max(1, level);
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

  function has(tree, nodeId) {
    const treeData = state.skills[tree];
    if (!treeData) return false;
    return treeData.unlocked.indexOf(nodeId) !== -1;
  }

  function addXp(tree, amount) {
    const treeData = state.skills[tree];
    if (!treeData || !(amount > 0)) return { level: treeData ? treeData.level : 0, gained: 0 };
    treeData.xp += amount;
    let gained = 0;
    while (treeData.xp >= xpForLevel(treeData.level)) {
      treeData.xp -= xpForLevel(treeData.level);
      treeData.level += 1;
      treeData.points += 1;
      gained += 1;
    }
    emit('skills:xp', { tree, amount, level: treeData.level, points: treeData.points });
    if (gained > 0) emit('skills:level', { tree, level: treeData.level, points: treeData.points });
    return { level: treeData.level, gained };
  }

  // Unlock a node. Fails cleanly with a reason when cost, points, or
  // prerequisites are unmet. Returns { ok, reason }.
  function unlock(tree, nodeId) {
    const node = getNode(tree, nodeId);
    if (!node) return { ok: false, reason: 'unknown skill node: ' + tree + ':' + nodeId };
    const treeData = state.skills[tree];
    if (!treeData) return { ok: false, reason: 'unknown skill tree: ' + tree };
    if (has(tree, nodeId)) return { ok: false, reason: 'already unlocked: ' + nodeId };
    for (const req of node.requires) {
      if (!has(tree, req)) return { ok: false, reason: 'requires ' + req + ' first' };
    }
    if (treeData.points < node.cost) {
      return { ok: false, reason: 'needs ' + node.cost + ' skill point(s), has ' + treeData.points };
    }
    treeData.points -= node.cost;
    treeData.unlocked.push(nodeId);
    emit('skills:unlock', { tree, node: nodeId, points: treeData.points });
    return { ok: true, reason: null };
  }

  function nodesFor(tree) {
    return Object.values(SKILL_NODES).filter((node) => node.tree === tree);
  }

  return { treeState, getNode, has, addXp, unlock, nodesFor, xpForLevel };
}
