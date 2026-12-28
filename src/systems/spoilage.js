// Food spoilage. Raw meat spoils in 2 days, cooked meat in 4 days,
// berries in 3 days, smoked meat in 10 days. Fish follows the same
// meat rule, raw 2 days and cooked 4 days. Stew and bread keep 4 days.
// state.spoil maps a resource id to the in-game day it was first
// stored. Spoiled food is removed in full on the day it expires.
import { getResource } from './resources.js';

export const SPOIL_DAYS = {
  meat_raw: 2,
  meat_cooked: 4,
  meat_smoked: 10,
  crop_berry: 3,
  fish_raw: 2,
  fish_cooked: 4,
  stew: 4,
  bread: 4,
};

export function spoilDaysFor(id) {
  const res = getResource(id);
  if (res && res.spoilDays) return res.spoilDays;
  return SPOIL_DAYS[id] || null;
}

// Days of shelf life left for a stored resource, or null when the
// resource never spoils. Zero or less means it is due to spoil.
export function daysLeft(state, id) {
  const days = spoilDaysFor(id);
  if (days === null) return null;
  const storedDay = state.spoil[id];
  if (storedDay === undefined) return days;
  return days - (state.day - storedDay);
}

export function createSpoilage(state, emit, inventory) {
  // Remove every expired perishable from the inventory. Returns the
  // list of resource ids that spoiled.
  function checkSpoilage() {
    const spoiled = [];
    for (const id of Object.keys(state.inv)) {
      if (daysLeft(state, id) !== null && daysLeft(state, id) <= 0) {
        const qty = inventory.qty(id);
        inventory.remove(id, qty);
        delete state.spoil[id];
        spoiled.push(id);
        emit('food:spoiled', { id, qty });
      }
    }
    return spoiled;
  }

  return { checkSpoilage, daysLeft: (id) => daysLeft(state, id), spoilDaysFor };
}
