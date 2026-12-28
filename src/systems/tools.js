// Tool durability. Every tool has durability. Each use costs 1.
// At 0 the tool breaks and must be repaired for half the craft cost
// or remade. Broken tools cannot be used. Repair needs Crafting 1.
// Shape per PLAN.md: Tool { id, name, durabilityMax, durability, repairCost }.
// Durability lives on state.tools as { toolId: { durability } }.
export const TOOLS = {
  'stone-axe': { id: 'stone-axe', name: 'Stone Axe', durabilityMax: 40, repairCost: { stone: 1, wood: 1, fibre: 1 }, craftCost: { stone: 1, wood: 2, fibre: 2 } },
  'wooden-spear': { id: 'wooden-spear', name: 'Wooden Spear', durabilityMax: 20, repairCost: { wood: 1, stone: 1, rope: 1 }, craftCost: { wood: 2, stone: 1, rope: 1 } },
  bow: { id: 'bow', name: 'Bow', durabilityMax: 60, repairCost: { wood: 1, fibre: 2 }, craftCost: { wood: 2, fibre: 3 } },
  'stone-pick': { id: 'stone-pick', name: 'Stone Pick', durabilityMax: 50, repairCost: { wood: 1, stone: 1 }, craftCost: { wood: 2, stone: 2 } },
  'fishing-rod': { id: 'fishing-rod', name: 'Fishing Rod', durabilityMax: 30, repairCost: { wood: 1, fibre: 1 }, craftCost: { wood: 2, fibre: 2 } },
  hammer: { id: 'hammer', name: 'Hammer', durabilityMax: 80, repairCost: { wood: 1, stone: 1 }, craftCost: { wood: 2, stone: 1 } },
};

export function getTool(id) {
  return TOOLS[id] || null;
}

export function createTools(state, emit, inventory, skills) {
  function durability(id) {
    const entry = state.tools[id];
    return entry ? entry.durability : 0;
  }

  function usable(id) {
    return durability(id) > 0;
  }

  function broken(id) {
    return !!state.tools[id] && durability(id) <= 0;
  }

  // Give the player a fresh tool at full durability, as crafting does.
  function grant(id) {
    const tool = getTool(id);
    if (!tool) return false;
    state.tools[id] = { durability: tool.durabilityMax };
    emit('tool:granted', { tool: id, durability: tool.durabilityMax });
    return true;
  }

  // Spend 1 durability on a use. Returns { ok, broken, reason }.
  // Fails cleanly when the tool is missing or already broken.
  function use(id) {
    const tool = getTool(id);
    if (!tool) return { ok: false, broken: false, reason: 'unknown tool: ' + id };
    if (!state.tools[id]) return { ok: false, broken: false, reason: 'no ' + tool.name + ' held' };
    if (durability(id) <= 0) return { ok: false, broken: true, reason: tool.name + ' is broken' };
    state.tools[id].durability -= 1;
    const isBroken = state.tools[id].durability <= 0;
    emit('tool:used', { tool: id, durability: state.tools[id].durability });
    if (isBroken) emit('tool:broke', { tool: id });
    return { ok: true, broken: isBroken, reason: null };
  }

  // Repair a broken or worn tool for half its craft cost. Needs
  // Crafting level 1. Restores full durability. Fails cleanly
  // without consuming anything when the gate or materials are unmet.
  function repair(id) {
    const tool = getTool(id);
    if (!tool) return { ok: false, reason: 'unknown tool: ' + id };
    if (!state.tools[id]) return { ok: false, reason: 'no ' + tool.name + ' held' };
    if (durability(id) >= tool.durabilityMax) return { ok: false, reason: tool.name + ' is already at full durability' };
    const treeData = state.skills.crafting;
    if (!treeData || treeData.level < 1) return { ok: false, reason: 'needs crafting level 1 to repair' };
    if (!inventory.has(tool.repairCost)) {
      const short = inventory.missing(tool.repairCost);
      const parts = Object.keys(short).map((key) => key + ' x' + short[key]);
      return { ok: false, reason: 'missing ' + parts.join(', ') };
    }
    inventory.consume(tool.repairCost);
    state.tools[id].durability = tool.durabilityMax;
    emit('tool:repaired', { tool: id, durability: tool.durabilityMax });
    return { ok: true, reason: null };
  }

  return { durability, usable, broken, grant, use, repair };
}
