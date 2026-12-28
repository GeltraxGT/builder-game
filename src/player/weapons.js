// Hunting weapons. Pure data and pure functions. No THREE, no DOM.
// Stage 2b per PLAN.md. The spear is a thrown spear in fix round 3:
// range 6 m, up from 2.5 m, so a crouched approach (which halves the
// rabbit flee radius to 3.5 m) can land a hit before the rabbit opens
// the gap. The bow still reaches further at 18 m.
// Ownership is read from state, never stored here. The systems lane owns
// crafting recipes and tool durability. This module only prices a shot.
//
// Weapon rows. range is metres. damage is hit points off the animal.
// stamina is the cost per swing or shot. cooldownSec gates repeat shots.
// arrows is the inventory id consumed per bow shot, or null.
export const WEAPONS = {
  spear: {
    weapon: 'spear',
    range: 6,
    damage: 4,
    stamina: 8,
    cooldownSec: 0.8,
    arrows: null,
    label: 'wooden spear',
  },
  bow: {
    weapon: 'bow',
    range: 18,
    damage: 5,
    stamina: 6,
    cooldownSec: 1.2,
    arrows: 'arrow',
    label: 'bow',
  },
};

export const SPEAR_RANGE = 6;
export const BOW_RANGE = 18;

export function weaponDef(weapon) {
  return WEAPONS[weapon] || null;
}

// Ownership. A spear or bow is owned through a flag the crafting lane sets
// or an item in the inventory. Either counts.
export function ownsWeapon(state, weapon) {
  if (!state) return false;
  if (weapon === 'spear') return state.flags?.hasSpear === true || (state.inv?.spear || 0) > 0;
  if (weapon === 'bow') return state.flags?.hasBow === true || (state.inv?.bow || 0) > 0;
  return false;
}

// Hunting level from the hunting skill tree. Missing tree means level 0.
export function huntingLevel(state) {
  const level = state?.skills?.hunting?.level;
  return typeof level === 'number' ? level : 0;
}

// Bow hit chance. Base 0.5. Each hunting level adds 0.1, capped at 0.95.
// The spear always hits inside range. Pure, so tests can pin the roll.
export function hitChance(weapon, state) {
  if (weapon === 'spear') return 1;
  if (weapon === 'bow') return Math.min(0.95, 0.5 + 0.1 * huntingLevel(state));
  return 0;
}

// Resolve one shot against a rolled number in [0, 1). Returns true on hit.
export function rollHit(weapon, state, roll) {
  return roll < hitChance(weapon, state);
}

// Crouch movement. Crouched speed is 45 percent of walk speed. Sprint is
// impossible while crouched. The stealth benefit lives in the animal
// state machine, which halves detection radii for a crouched player.
export const CROUCH_SPEED_FACTOR = 0.45;
