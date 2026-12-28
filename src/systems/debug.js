// TESTING ONLY debug fast-forward. Off by default. Never auto-enabled.
// Call debugGrant.enable() first in a test or a checker session, then
// debugGrant(stage) to jump the player to a progression stage. The
// production game never calls enable().
//
// Honest by design. A stage grants resources and skill XP only. It never
// sets hasAxe, hasFire, hasSpear, or any built-<tier> flag, and it never
// marks a quest done. A tool or a quest is earned by doing the real
// action afterwards: craft the axe from the granted materials, rub the
// fire, place the pieces. XP is added through the real level curve, so
// the level always matches the XP total.
import { defaultState } from './state.js';
import { levelForXp } from './skills.js';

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

function grantXp(state, tree, xp) {
  const data = state.skills[tree];
  if (!data) return;
  data.xp = Math.max(data.xp, xp);
  data.level = levelForXp(data.xp);
}

// Grant the resources and skill XP of one progression stage.
// Stage 0: bare hands kit. Stage 1: axe materials. Stage 2: fire
// materials. Stage 3: shelter materials including stone, plus Building
// XP. Stage 4: mansion materials plus Building XP.
// Returns { ok, reason }. Fails when debug is not enabled.
export function debugGrant(state, stage) {
  if (!enabled) return { ok: false, reason: 'debug fast-forward is disabled' };
  if (DEBUG_STAGES.indexOf(stage) === -1) return { ok: false, reason: 'unknown stage: ' + stage };
  const grants = {
    0: { inv: { wood: 1, fibre: 3, stone: 1 }, xp: {} },
    1: { inv: { wood: 5, fibre: 5, stone: 3 }, xp: {} },
    2: { inv: { wood: 10, stone: 5, fibre: 5, food: 5, water: 3 }, xp: {} },
    3: { inv: { wood: 30, stone: 10, fibre: 10, thatch: 20, plank: 10 }, xp: { building: 300 } },
    4: { inv: { wood: 200, stone: 200, plank: 100, thatch: 100, glass: 50, iron: 50, clay: 50 }, xp: { building: 500 } },
  };
  const grant = grants[stage];
  for (const id of Object.keys(grant.inv)) {
    state.inv[id] = (state.inv[id] || 0) + grant.inv[id];
  }
  for (const tree of Object.keys(grant.xp)) {
    grantXp(state, tree, grant.xp[tree]);
  }
  return { ok: true, reason: null };
}

export { defaultState };
