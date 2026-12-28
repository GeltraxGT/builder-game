// Tool durability. This module is a thin adapter over the systems lane
// tool table, src/systems/tools.js, which is the one canonical durability
// model. DurabilityMax values and tool ids come from there, so a chop
// decrements exactly one entry, the same entry crafting grants and the
// HUD reads. Tool ids are the systems kebab ids: stone-axe, wooden-spear,
// bow, stone-pick, fishing-rod, hammer. Legacy snake ids are accepted as
// input and normalized, so old callers still resolve.
import { TOOLS as SYSTEM_TOOLS, getTool as getSystemTool } from '../systems/tools.js';

const ID_MAP = {
  stone_axe: 'stone-axe',
  spear: 'wooden-spear',
  stone_pick: 'stone-pick',
  fishing_rod: 'fishing-rod',
};

export const TOOL_DEFS = SYSTEM_TOOLS;

export function normalizeToolId(toolId) {
  return ID_MAP[toolId] || toolId;
}

export function toolDef(toolId) {
  return getSystemTool(normalizeToolId(toolId));
}

export function ensureTools(state) {
  if (!state || typeof state !== 'object') return {};
  if (!state.tools || typeof state.tools !== 'object') state.tools = {};
  return state.tools;
}

// Current durability, or null when the tool is not held at all.
export function durabilityOf(state, toolId) {
  const id = normalizeToolId(toolId);
  const tools = state?.tools;
  if (tools && tools[id] && typeof tools[id].durability === 'number') {
    return tools[id].durability;
  }
  return null;
}

// True when the tool can be used. A tools entry at 0 means broken, even
// when a flag or inventory item still claims ownership.
export function toolUsable(state, toolId) {
  const id = normalizeToolId(toolId);
  const d = durabilityOf(state, id);
  if (d !== null) return d > 0;
  if (!state) return false;
  if (id === 'stone-axe') return state.flags?.hasAxe === true || (state.inv?.['stone-axe'] || 0) > 0;
  if (id === 'wooden-spear') return state.flags?.hasSpear === true || (state.inv?.spear || 0) > 0;
  if (id === 'bow') return state.flags?.hasBow === true || (state.inv?.bow || 0) > 0;
  if (id === 'stone-pick') return state.flags?.hasPick === true || (state.inv?.['stone-pick'] || 0) > 0;
  if (id === 'fishing-rod') return state.flags?.hasFishingRod === true || (state.inv?.['fishing-rod'] || 0) > 0;
  if (id === 'hammer') return state.flags?.hasHammer === true || (state.inv?.hammer || 0) > 0;
  return false;
}

// Spend 1 durability. Returns { ok, durability, broke, reason }.
// broke is true on the use that reaches 0. A broken tool is unusable
// until repaired or remade. The caller clears its ownership flag.
// When a flag claims ownership but no tools entry exists yet, the entry
// is created at full durability first, the same grant crafting makes.
export function useTool(state, toolId) {
  const id = normalizeToolId(toolId);
  const def = toolDef(id);
  if (!def) return { ok: false, durability: 0, broke: false, reason: 'unknown-tool' };
  if (!toolUsable(state, id)) return { ok: false, durability: 0, broke: false, reason: 'no-tool' };
  const tools = ensureTools(state);
  if (!tools[id] || typeof tools[id].durability !== 'number') {
    tools[id] = { durability: def.durabilityMax };
  }
  tools[id].durability -= 1;
  const left = tools[id].durability;
  return { ok: true, durability: left, broke: left <= 0, reason: left <= 0 ? 'broke' : 'used' };
}
