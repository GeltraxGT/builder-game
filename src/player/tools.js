// Tool durability. Pure data and pure functions. No THREE, no DOM.
// Every tool has durability. Each use costs 1. At 0 the tool breaks and
// must be repaired or remade. The systems lane owns crafting and repair.
// This module only spends durability and reports breakage.
//
// Tool ids and max uses come from PLAN.md. Stone axe 40. Wooden spear 20.
// Bow 60. Stone pick 50. Fishing rod 30. Hammer 80.
//
// Durability lives on state.tools as { toolId: { durability } }. A tool
// owned through a flag or inventory without a tools entry gets an entry
// at full durability on first use. That fallback covers saves made before
// the tools store existed.
export const TOOL_DEFS = {
  stone_axe: { id: 'stone_axe', name: 'Stone Axe', durabilityMax: 40 },
  spear: { id: 'spear', name: 'Wooden Spear', durabilityMax: 20 },
  bow: { id: 'bow', name: 'Bow', durabilityMax: 60 },
  stone_pick: { id: 'stone_pick', name: 'Stone Pick', durabilityMax: 50 },
  fishing_rod: { id: 'fishing_rod', name: 'Fishing Rod', durabilityMax: 30 },
  hammer: { id: 'hammer', name: 'Hammer', durabilityMax: 80 },
};

export function toolDef(toolId) {
  return TOOL_DEFS[toolId] || null;
}

export function ensureTools(state) {
  if (!state || typeof state !== 'object') return {};
  if (!state.tools || typeof state.tools !== 'object') state.tools = {};
  return state.tools;
}

// Current durability, or null when the tool is not held at all.
export function durabilityOf(state, toolId) {
  const tools = state?.tools;
  if (tools && tools[toolId] && typeof tools[toolId].durability === 'number') {
    return tools[toolId].durability;
  }
  return null;
}

// True when the tool can be used. A tools entry at 0 means broken, even
// when a flag or inventory item still claims ownership.
export function toolUsable(state, toolId) {
  const d = durabilityOf(state, toolId);
  if (d !== null) return d > 0;
  if (!state) return false;
  if (toolId === 'stone_axe') return state.flags?.hasAxe === true || (state.inv?.stone_axe || 0) > 0;
  if (toolId === 'spear') return state.flags?.hasSpear === true || (state.inv?.spear || 0) > 0;
  if (toolId === 'bow') return state.flags?.hasBow === true || (state.inv?.bow || 0) > 0;
  if (toolId === 'stone_pick') return state.flags?.hasPick === true || (state.inv?.stone_pick || 0) > 0;
  if (toolId === 'fishing_rod') return state.flags?.hasFishingRod === true || (state.inv?.fishing_rod || 0) > 0;
  if (toolId === 'hammer') return state.flags?.hasHammer === true || (state.inv?.hammer || 0) > 0;
  return false;
}

// Spend 1 durability. Returns { ok, durability, broke, reason }.
// broke is true on the use that reaches 0. A broken tool is unusable
// until repaired or remade. The caller clears its ownership flag.
export function useTool(state, toolId) {
  const def = toolDef(toolId);
  if (!def) return { ok: false, durability: 0, broke: false, reason: 'unknown-tool' };
  if (!toolUsable(state, toolId)) return { ok: false, durability: 0, broke: false, reason: 'no-tool' };
  const tools = ensureTools(state);
  if (!tools[toolId] || typeof tools[toolId].durability !== 'number') {
    tools[toolId] = { durability: def.durabilityMax };
  }
  tools[toolId].durability -= 1;
  const left = tools[toolId].durability;
  return { ok: true, durability: left, broke: left <= 0, reason: left <= 0 ? 'broke' : 'used' };
}
