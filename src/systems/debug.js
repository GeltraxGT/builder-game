// TESTING ONLY debug fast-forward. Off by default. Never auto-enabled.
// Call debugGrant.enable() first in a test or a checker session, then
// debugGrant(stage) to jump the player to a progression stage. The
// production game never calls enable().
import { defaultState } from './state.js';

export const DEBUG_STAGES = [0, 1, 2, 3, 4];

let enabled = false;

export function enableDebug() {
  enabled = true;
}

export function disableDebug() {
  enabled = false;
}

export function isDebugEnabled() {
  return enabled;
}

// Grant the resources, flags, and skill XP of one progression stage.
// Stage 0: bare hands kit. Stage 1: axe materials plus axe. Stage 2:
// fire plus campfire kit. Stage 3: shelter materials plus lean-to.
// Stage 4: mansion materials plus high building XP.
// Returns { ok, reason }. Fails when debug is not enabled.
export function debugGrant(state, stage) {
  if (!enabled) return { ok: false, reason: 'debug fast-forward is disabled' };
  if (DEBUG_STAGES.indexOf(stage) === -1) return { ok: false, reason: 'unknown stage: ' + stage };
  const grants = {
    0: { inv: { wood: 1, fibre: 3, stone: 1 }, flags: {} },
    1: { inv: { wood: 5, fibre: 5, stone: 3 }, flags: { hasAxe: true } },
    2: { inv: { wood: 10, stone: 5, fibre: 5, food: 5, water: 3 }, flags: { hasAxe: true, hasFire: true } },
    3: { inv: { wood: 30, fibre: 10, thatch: 20, plank: 10 }, flags: { hasAxe: true, hasFire: true, 'built-lean-to': true } },
    4: { inv: { wood: 200, stone: 200, plank: 100, thatch: 100, glass: 50, iron: 50, clay: 50 }, flags: { hasAxe: true, hasFire: true, 'built-lean-to': true, 'built-hut': true, 'built-timber-house': true } },
  };
  const grant = grants[stage];
  for (const id of Object.keys(grant.inv)) {
    state.inv[id] = (state.inv[id] || 0) + grant.inv[id];
  }
  for (const key of Object.keys(grant.flags)) {
    state.flags[key] = grant.flags[key];
  }
  if (stage >= 3) {
    state.skills.building.xp = Math.max(state.skills.building.xp, 300);
    state.skills.building.level = Math.max(state.skills.building.level, 4);
  }
  if (stage >= 4) {
    state.skills.building.xp = Math.max(state.skills.building.xp, 500);
    state.skills.building.level = Math.max(state.skills.building.level, 5);
  }
  return { ok: true, reason: null };
}

export { defaultState };
