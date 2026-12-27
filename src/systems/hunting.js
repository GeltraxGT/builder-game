// Hunting. Systems-side model of the hunt: species table, tracking,
// and the kill-to-drops step. The animals lane owns movement, flee,
// and chase in the world. This module owns drops, counters, and XP.
// Shape per PLAN.md: Animal { id, species, temperament, drops } and
// HuntDrop { meat, hide, bone } per species. Temperament is passive
// or dangerous. Dangerous species fight back in the world, so a
// dangerous kill grants more XP here.
export const ANIMALS = {
  rabbit: { id: 'rabbit', species: 'Rabbit', temperament: 'passive', drops: { meat: 1, hide: 1, bone: 1 } },
  chicken: { id: 'chicken', species: 'Chicken', temperament: 'passive', drops: { meat: 1, hide: 0, bone: 1 } },
  deer: { id: 'deer', species: 'Deer', temperament: 'passive', drops: { meat: 3, hide: 2, bone: 2 } },
  boar: { id: 'boar', species: 'Boar', temperament: 'dangerous', drops: { meat: 3, hide: 2, bone: 2 } },
  wolf: { id: 'wolf', species: 'Wolf', temperament: 'dangerous', drops: { meat: 2, hide: 2, bone: 2 } },
};

export const HUNT_STAMINA_COST = { spear: 10, bow: 5 };
export const TRACK_XP = 10;
export const HUNT_XP = 20;
export const DANGEROUS_HUNT_XP = 30;

export function createHunting(state, emit, inventory, skills) {
  function getAnimal(id) {
    return ANIMALS[id] || null;
  }

  // Follow footprints and animal signs. Sets the footprint flag the
  // tracking quest checks. The tracking node doubles the XP.
  function trackAnimal() {
    state.flags.trackedAnimal = true;
    const bonus = skills.has('hunting', 'tracking') ? TRACK_XP : 0;
    skills.addXp('hunting', TRACK_XP + bonus);
    emit('hunt:track', { tracked: true });
    return { ok: true, reason: null };
  }

  // Stamina cost of one hunt. Traps hold passive prey, so a trapper
  // spends no stamina on them. Stealth halves the cost otherwise.
  // Dangerous prey always costs the full amount.
  function huntCost(animal, weapon) {
    let cost = HUNT_STAMINA_COST[weapon] || 0;
    if (animal.temperament === 'passive' && skills.has('hunting', 'trapper')) return 0;
    if (skills.has('hunting', 'stealth')) cost = Math.ceil(cost / 2);
    return cost;
  }

  // Kill one animal with a spear or a bow. Fails cleanly without the
  // weapon or the stamina. Butchery adds 1 meat and 1 hide to the
  // drops. Returns { ok, reason, drops }.
  function huntAnimal(animalId, weapon) {
    const animal = getAnimal(animalId);
    if (!animal) return { ok: false, reason: 'unknown animal: ' + animalId, drops: null };
    if (weapon !== 'spear' && weapon !== 'bow') {
      return { ok: false, reason: 'unknown weapon: ' + weapon, drops: null };
    }
    if (weapon === 'spear' && !state.flags.hasSpear) {
      return { ok: false, reason: 'needs a wooden spear', drops: null };
    }
    if (weapon === 'bow' && !state.flags.hasBow) {
      return { ok: false, reason: 'needs a bow', drops: null };
    }
    const cost = huntCost(animal, weapon);
    if (state.player.stamina < cost) {
      return { ok: false, reason: 'needs ' + cost + ' stamina, has ' + state.player.stamina, drops: null };
    }
    state.player.stamina = Math.max(0, state.player.stamina - cost);
    const drops = { meat: animal.drops.meat, hide: animal.drops.hide, bone: animal.drops.bone };
    if (skills.has('hunting', 'butchery')) {
      drops.meat += 1;
      drops.hide += 1;
    }
    if (drops.meat > 0) inventory.add('meat_raw', drops.meat);
    if (drops.hide > 0) inventory.add('hide', drops.hide);
    if (drops.bone > 0) inventory.add('bone', drops.bone);
    state.flags.animalsHunted = (state.flags.animalsHunted || 0) + 1;
    if (animal.temperament === 'dangerous') {
      state.flags.dangerousHunted = (state.flags.dangerousHunted || 0) + 1;
    }
    skills.addXp('hunting', animal.temperament === 'dangerous' ? DANGEROUS_HUNT_XP : HUNT_XP);
    emit('hunt:kill', { animal: animalId, weapon, drops });
    return { ok: true, reason: null, drops };
  }

  function listAnimals() {
    return Object.values(ANIMALS);
  }

  return { getAnimal, trackAnimal, huntAnimal, huntCost, listAnimals };
}
