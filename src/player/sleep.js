// Sleep rules. Pure functions. No THREE, no DOM.
// Sleep meter drains 4 per hour awake. Sleeping in a bed restores 80 over
// a night. Sleeping rough on the ground restores 30 and risks a cold
// penalty of warmth minus 20 on waking. At 0 sleep, stamina regen halves
// and gathering yields drop by half. Those effects are read by the systems
// lane from state.player.sleep. This module only applies the rest.
//
// A bed is available when state.flags.hasBed is true or a bed piece sits
// within 3 metres in state.buildings. Rough sleep is always available.
export const BED_SLEEP_RESTORE = 80;
export const ROUGH_SLEEP_RESTORE = 30;
export const ROUGH_COLD_PENALTY = 20;

export function hasBedNearby(state, pos) {
  if (state?.flags?.hasBed === true) return true;
  if (!state || !Array.isArray(state.buildings) || !pos) return false;
  const px = Array.isArray(pos) ? pos[0] : pos.x;
  const pz = Array.isArray(pos) ? pos[2] : pos.z;
  for (const b of state.buildings) {
    if (!b) continue;
    const id = b.pieceId || b.id || '';
    if (!/bed/i.test(id) && b.kind !== 'bed') continue;
    // Placed pieces carry grid {x, y, z}; older entries carry pos or x/z.
    const p = b.grid || b.pos || { x: b.x || 0, z: b.z || 0 };
    if (Math.hypot(p.x - px, p.z - pz) <= 3) return true;
  }
  return false;
}

// Sleep one night. kind is 'bed' or 'rough'. Returns the outcome and the
// meter changes. Mutates the player meters on the passed state.
export function sleepNight(state, kind) {
  if (!state || !state.player) return { ok: false, reason: 'no-player' };
  const p = state.player;
  if (kind === 'bed') {
    if (!hasBedNearby(state, p.pos)) return { ok: false, reason: 'no-bed' };
    p.sleep = Math.min(100, (p.sleep ?? 100) + BED_SLEEP_RESTORE);
    p.stamina = 100;
    state.flags.sleptInBed = true;
    return { ok: true, kind: 'bed', restored: BED_SLEEP_RESTORE, coldPenalty: 0, reason: 'rested' };
  }
  if (kind === 'rough') {
    p.sleep = Math.min(100, (p.sleep ?? 100) + ROUGH_SLEEP_RESTORE);
    p.stamina = 100;
    p.warmth = Math.max(0, (p.warmth ?? 100) - ROUGH_COLD_PENALTY);
    state.flags.sleptInBed = false;
    return { ok: true, kind: 'rough', restored: ROUGH_SLEEP_RESTORE, coldPenalty: ROUGH_COLD_PENALTY, reason: 'rested-rough' };
  }
  return { ok: false, reason: 'unknown-kind' };
}
