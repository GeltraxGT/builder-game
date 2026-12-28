// Hunting. Systems-side model of the hunt: species table, tracking,
// and the kill-to-drops step. The animals lane owns movement, flee,
// and chase in the world. This module owns drops, counters, and XP.
// Shape per PLAN.md: Animal { id, species, temperament, drops } and
// HuntDrop { meat, hide, bone } per species. Temperament is passive
// or dangerous. Dangerous species fight back in the world.
// XP per PLAN.md: 5 per track found, 25 per kill, 5 per trap set.
// Drops are scaled by the Butchering tree level: level 1 gives
// 50 percent yield, level 2 gives 75 percent, level 3 and up give
// full yield. Level 5 also yields 1 sinew. Each hunt costs 1 tool
// durability on the weapon used.
export const ANIMALS = {
  rabbit: { id: 'rabbit', species: 'Rabbit', temperament: 'passive', drops: { meat: 1, hide: 1, bone: 1 } },
  chicken: { id: 'chicken', species: 'Chicken', temperament: 'passive', drops: { meat: 1, hide: 0, bone: 1 } },
  deer: { id: 'deer', species: 'Deer', temperament: 'passive', drops: { meat: 3, hide: 2, bone: 2 } },
  boar: { id: 'boar', species: 'Boar', temperament: 'dangerous', drops: { meat: 3, hide: 2, bone: 2 } },
  wolf: { id: 'wolf', species: 'Wolf', temperament: 'dangerous', drops: { meat: 2, hide: 2, bone: 2 } },
  cow: { id: 'cow', species: 'Cow', temperament: 'passive', drops: { meat: 2, hide: 1, bone: 1 } },
  sheep: { id: 'sheep', species: 'Sheep', temperament: 'passive', drops: { meat: 1, hide: 1, bone: 1 } },
  pig: { id: 'pig', species: 'Pig', temperament: 'passive', drops: { meat: 2, hide: 0, bone: 1 } },
  horse: { id: 'horse', species: 'Horse', temperament: 'passive', drops: { meat: 2, hide: 1, bone: 1 } },
  llama: { id: 'llama', species: 'Llama', temperament: 'passive', drops: { meat: 1, hide: 1, bone: 1 } },
};

export const HUNT_STAMINA_COST = { spear: 10, bow: 5 };
// Only rabbit, deer, chicken, boar, and wolf are huntable per PLAN.md.
// Cow, sheep, pig, horse, and llama are farm animals, not prey.
export const HUNTABLE = ['rabbit', 'deer', 'chicken', 'boar', 'wolf'];
export const FARM_ANIMALS = ['cow', 'sheep', 'pig', 'horse', 'llama'];
export const TRACK_XP = 5;
export const KILL_XP = 25;
export const TRAP_XP = 5;
export const BUTCHERING_YIELD = { 1: 0.5, 2: 0.75, 3: 1, 4: 1, 5: 1 };

// Yield multiplier for a butchering level. Levels above 5 stay at 1.
export function butcheringYield(level) {
  if (level >= 5) return 1;
  return BUTCHERING_YIELD[level] || 0.5;
}

export function createHunting(state, emit, inventory, skills, tools, opts = {}) {
  let herdChecker = opts.herdChecker || null;
  function setHerdChecker(fn) {
    herdChecker = typeof fn === 'function' ? fn : null;
  }

  function getAnimal(id) {
    return ANIMALS[id] || null;
  }

  // Follow footprints and animal signs. Sets the footprint flag the
  // tracking quest checks. Grants 5 hunting XP.
  function trackAnimal() {
    state.flags.trackedAnimal = true;
    skills.award('hunting', 'track');
    emit('hunt:track', { tracked: true });
    return { ok: true, reason: null };
  }

  // Set a snare trap. Needs Hunting level 3 and 1 fibre. Grants
  // 5 hunting XP. A set trap is spent by the next passive hunt.
  function setTrap() {
    const treeData = state.skills.hunting;
    if (!treeData || treeData.level < 3) {
      return { ok: false, reason: 'needs hunting level 3, has level ' + (treeData ? treeData.level : 0) };
    }
    const removed = inventory.remove('fibre', 1);
    if (removed.removed < 1) return { ok: false, reason: 'no fibre in inventory' };
    state.flags.trapsSet = (state.flags.trapsSet || 0) + 1;
    skills.award('hunting', 'trap');
    emit('hunt:trap', { traps: state.flags.trapsSet });
    return { ok: true, reason: null };
  }

  // Stamina cost of one hunt. A set trap holds passive prey, so a
  // trapped passive hunt costs no stamina. Hunting level 5 moves
  // quietly and halves the cost. Dangerous prey never uses a trap.
  function huntCost(animal, weapon) {
    let cost = HUNT_STAMINA_COST[weapon] || 0;
    if (animal.temperament === 'passive' && (state.flags.trapsSet || 0) > 0) return 0;
    const treeData = state.skills.hunting;
    if (treeData && treeData.level >= 5) cost = Math.ceil(cost / 2);
    return cost;
  }

  // Scale base drops by the Butchering yield. Every drop with a base
  // above zero yields at least 1. Level 5 adds 1 sinew.
  function butcherDrops(animal) {
    const level = state.skills.butchering ? state.skills.butchering.level : 1;
    const mult = butcheringYield(level);
    const drops = { meat: 0, hide: 0, bone: 0 };
    for (const key of Object.keys(drops)) {
      const base = animal.drops[key];
      drops[key] = base > 0 ? Math.max(1, Math.round(base * mult)) : 0;
    }
    if (level >= 5) drops.sinew = 1;
    return drops;
  }

  // Kill one animal with a spear or a bow. Fails cleanly without the
  // weapon, without a usable tool, or without the stamina. Each hunt
  // costs 1 durability on the weapon. Grants 25 hunting XP and
  // butchering XP for the skinning step. Returns { ok, reason, drops }.
  function huntAnimal(animalId, weapon) {
    const animal = getAnimal(animalId);
    if (!animal) return { ok: false, reason: 'unknown animal: ' + animalId, drops: null };
    if (!HUNTABLE.includes(animalId)) {
      return { ok: false, reason: animalId + ' is a farm animal, not huntable', drops: null };
    }
    if (herdChecker && herdChecker(animalId) <= 0) {
      return { ok: false, reason: 'no ' + animalId + ' in the valley right now', drops: null };
    }
    if (weapon !== 'spear' && weapon !== 'bow') {
      return { ok: false, reason: 'unknown weapon: ' + weapon, drops: null };
    }
    if (weapon === 'spear' && !state.flags.hasSpear) {
      return { ok: false, reason: 'needs a wooden spear', drops: null };
    }
    if (weapon === 'bow' && !state.flags.hasBow) {
      return { ok: false, reason: 'needs a bow', drops: null };
    }
    const toolId = weapon === 'spear' ? 'wooden-spear' : 'bow';
    if (tools && !tools.usable(toolId)) {
      return { ok: false, reason: 'the ' + (weapon === 'spear' ? 'wooden spear' : 'bow') + ' is broken', drops: null };
    }
    const cost = huntCost(animal, weapon);
    if (state.player.stamina < cost) {
      return { ok: false, reason: 'needs ' + cost + ' stamina, has ' + state.player.stamina, drops: null };
    }
    state.player.stamina = Math.max(0, state.player.stamina - cost);
    if (animal.temperament === 'passive' && (state.flags.trapsSet || 0) > 0) {
      state.flags.trapsSet -= 1;
    }
    if (tools) tools.use(toolId);
    const drops = butcherDrops(animal);
    if (drops.meat > 0) inventory.add('meat_raw', drops.meat);
    if (drops.hide > 0) inventory.add('hide', drops.hide);
    if (drops.bone > 0) inventory.add('bone', drops.bone);
    if (drops.sinew > 0) inventory.add('sinew', drops.sinew);
    recordKill(animalId, animal, drops);
    emit('hunt:kill', { animal: animalId, weapon, drops });
    return { ok: true, reason: null, drops };
  }

  // Record one kill in the shared counters and the bestiary. The bestiary
  // reads state.hunted as { species: count } and state.huntedDrops as
  // { species: { meat, hide, bone } } accumulated over all hunts.
  function recordKill(animalId, animal, drops) {
    if (!state.hunted || typeof state.hunted !== 'object') state.hunted = {};
    if (!state.huntedDrops || typeof state.huntedDrops !== 'object') state.huntedDrops = {};
    state.hunted[animalId] = (state.hunted[animalId] || 0) + 1;
    const total = state.huntedDrops[animalId] || { meat: 0, hide: 0, bone: 0 };
    if (drops) {
      total.meat += drops.meat || 0;
      total.hide += drops.hide || 0;
      total.bone += drops.bone || 0;
    }
    state.huntedDrops[animalId] = total;
    state.flags.animalsHunted = (state.flags.animalsHunted || 0) + 1;
    if (animal.temperament === 'dangerous') {
      state.flags.dangerousHunted = (state.flags.dangerousHunted || 0) + 1;
    }
    skills.award('hunting', 'kill');
    skills.award('butchering', 'skin');
  }

  // A hit landed in the world. Awards the 10 hunting XP for the hit.
  function recordWorldHit() {
    skills.award('hunting', 'hit');
    return { ok: true };
  }

  // A kill landed in the world through a spear or bow hit. The world
  // owns the carcass and its drops, so no drops are granted here. The
  // counters, the bestiary, and the XP match the systems hunt exactly.
  function recordWorldKill(animalId) {
    const animal = getAnimal(animalId);
    if (!animal) return { ok: false, reason: 'unknown animal: ' + animalId };
    if (!HUNTABLE.includes(animalId)) return { ok: false, reason: animalId + ' is a farm animal, not huntable' };
    recordKill(animalId, animal, null);
    emit('hunt:kill', { animal: animalId, weapon: 'world', drops: null });
    return { ok: true, reason: null };
  }

  function listAnimals() {
    return Object.values(ANIMALS);
  }

  return { getAnimal, trackAnimal, setTrap, huntAnimal, huntCost, butcherDrops, listAnimals, recordWorldHit, recordWorldKill, setHerdChecker };
}
