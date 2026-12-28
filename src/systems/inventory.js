// Inventory. Operates on state.inv only. No DOM. No second state store.
// Every mutation clamps and reports what actually happened.
import { getResource, MAX_CARRY_WEIGHT } from './resources.js';

export function createInventory(state, emit) {
  function qty(id) {
    return state.inv[id] || 0;
  }

  function weight() {
    let total = 0;
    for (const id of Object.keys(state.inv)) {
      const res = getResource(id);
      if (res) total += res.weight * state.inv[id];
    }
    return total;
  }

  function has(needs) {
    for (const id of Object.keys(needs)) {
      if (qty(id) < needs[id]) return false;
    }
    return true;
  }

  function missing(needs) {
    const out = {};
    for (const id of Object.keys(needs)) {
      const short = needs[id] - qty(id);
      if (short > 0) out[id] = short;
    }
    return out;
  }

  // Add qty of id. Clamps to stackMax and to remaining carry weight.
  // Returns { added, rejected, reason } where reason is null on full add.
  function add(id, amount) {
    const res = getResource(id);
    if (!res) return { added: 0, rejected: amount, reason: 'unknown resource: ' + id };
    if (!(amount > 0)) return { added: 0, rejected: 0, reason: 'amount must be positive' };
    const roomByStack = res.stackMax - qty(id);
    const roomByWeight = Math.floor((MAX_CARRY_WEIGHT - weight()) / res.weight);
    const allowed = Math.max(0, Math.min(roomByStack, roomByWeight, amount));
    const rejected = amount - allowed;
    if (allowed > 0) {
      state.inv[id] = qty(id) + allowed;
      // Perishable food starts its shelf life on the day it is first stored.
      if (res.perishable && state.spoil && state.spoil[id] === undefined) state.spoil[id] = state.day;
      emit('inventory:add', { id, added: allowed, total: state.inv[id] });
    }
    let reason = null;
    if (rejected > 0) {
      reason = roomByStack <= 0 ? 'stack full' : 'over carry weight';
    }
    return { added: allowed, rejected, reason };
  }

  // Remove qty of id. Clamps to what is held.
  // Returns { removed, missing, reason } where reason is null on full remove.
  function remove(id, amount) {
    if (!(amount > 0)) return { removed: 0, missing: 0, reason: 'amount must be positive' };
    const held = qty(id);
    const removed = Math.min(held, amount);
    const missingAmount = amount - removed;
    if (removed > 0) {
      state.inv[id] = held - removed;
      if (state.inv[id] <= 0) {
        delete state.inv[id];
        if (state.spoil) delete state.spoil[id];
      }
      emit('inventory:remove', { id, removed, total: qty(id) });
    }
    return {
      removed,
      missing: missingAmount,
      reason: missingAmount > 0 ? 'not enough ' + id : null,
    };
  }

  // Remove a whole needs map. Fails cleanly without touching anything
  // when any entry is short. Returns { ok, missing }.
  function consume(needs) {
    const short = missing(needs);
    if (Object.keys(short).length > 0) return { ok: false, missing: short };
    for (const id of Object.keys(needs)) remove(id, needs[id]);
    return { ok: true, missing: {} };
  }

  function list() {
    return Object.keys(state.inv).map((id) => ({ id, qty: state.inv[id] }));
  }

  return { qty, weight, has, missing, add, remove, consume, list };
}
