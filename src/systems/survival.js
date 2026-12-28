// Survival meters: hunger, thirst, warmth, health, stamina, sleep.
// All meters live on state.player and clamp to 0-100.
// Rates are per in-game hour unless stated. One in-game day is 10
// real minutes by default, so one game hour is 25 real seconds.
// tick(dtSec) converts real seconds to game hours and drains hunger,
// thirst, warmth, and sleep, drains health when a meter hits zero,
// and regens health and stamina when the player is fed and watered.
// eat() and drink() consume from the inventory and restore meters.
export const GAME_HOURS_PER_SEC = 24 / 600;
export const NIGHT_START = 20;
export const NIGHT_END = 6;

// Warmth from a campfire reaches 8 metres. A fire with a recorded
// position only warms inside that radius. A fire with no recorded
// position (an old save or a direct systems test) warms as before,
// so the legacy path keeps working.
export const FIRE_RADIUS = 8;

function nearFire(state) {
  if (!state.flags.hasFire) return false;
  const firePos = state.flags.firePos;
  if (!firePos) return true;
  const p = state.player && state.player.pos;
  if (!p) return true;
  const px = Array.isArray(p) ? p[0] : p.x;
  const pz = Array.isArray(p) ? p[2] : p.z;
  return Math.hypot(px - firePos.x, pz - firePos.z) <= FIRE_RADIUS;
}

export const RATES = {
  hungerDrainPerHour: 4,
  thirstDrainPerHour: 5,
  warmthDrainDayPerHour: 2,
  warmthDrainNightPerHour: 6,
  warmthDrainRainPerHour: 10,
  warmthGainNearFirePerHour: 15,
  sleepDrainPerHour: 4,
  healthDrainHungerZeroPerHour: 5,
  healthDrainThirstZeroPerHour: 8,
  healthDrainWarmthZeroPerHour: 5,
  healthRegenPerHour: 3,
  staminaRegenPerSec: 8,
  sleepPenaltyStaminaRegenMult: 0.5,
  sleepPenaltyYieldMult: 0.5,
};

// What one portion of food does when eaten. Raw meat restores 5 hunger
// and costs 10 health per PLAN.md. Cooked meat restores 35 hunger and
// costs no health.
export const MEAT_EFFECTS = {
  meat_raw: { hunger: 5, health: -10 },
  meat_cooked: { hunger: 35, health: 0 },
};

export const FOOD_EFFECTS = {
  meat_raw: { hunger: 5, health: -10 },
  meat_cooked: { hunger: 35, health: 0 },
  fish_raw: { hunger: 5, health: -10 },
  fish_cooked: { hunger: 30, health: 0 },
  meat_smoked: { hunger: 30, health: 0 },
  crop_berry: { hunger: 8, health: 0 },
  stew: { hunger: 45, health: 0 },
  bread: { hunger: 20, health: 0 },
  food: { hunger: 25, health: 0 },
};

export const SLEEP_RESTORE = { bed: 80, rough: 30 };
export const ROUGH_SLEEP_WARMTH_PENALTY = 20;
export const RAW_WATER_SICKNESS_CHANCE = 0.2;
export const RAW_WATER_SICKNESS_HEALTH = 5;

function clamp(value) {
  return Math.max(0, Math.min(100, value));
}

export function isNight(state) {
  const hour = state.timeOfDay;
  return hour >= NIGHT_START || hour < NIGHT_END;
}

export function createSurvival(state, emit, inventory) {
  function meters() {
    return {
      hunger: state.player.hunger,
      thirst: state.player.thirst,
      warmth: state.player.warmth,
      health: state.player.health,
      stamina: state.player.stamina,
      sleep: state.player.sleep,
    };
  }

  // At sleep 0, stamina regen halves and gathering yields drop by half.
  function sleepPenalty() {
    if (state.player.sleep > 0) return { staminaRegenMult: 1, yieldMult: 1 };
    return {
      staminaRegenMult: RATES.sleepPenaltyStaminaRegenMult,
      yieldMult: RATES.sleepPenaltyYieldMult,
    };
  }

  function warmthDrainPerHour() {
    const night = isNight(state);
    const rain = state.weather === 'rain' || state.weather === 'storm';
    let drain = night ? RATES.warmthDrainNightPerHour : RATES.warmthDrainDayPerHour;
    if (rain) {
      drain = RATES.warmthDrainRainPerHour;
      if (night && !state.flags.hasRoof) drain = drain * 2;
      if (state.flags.hasRoof) drain = drain / 2;
    }
    if (state.flags.hasLeatherClothing) drain = drain / 2;
    return drain;
  }

  function tick(dtSec) {
    if (!(dtSec > 0)) return meters();
    const p = state.player;
    const hours = dtSec * GAME_HOURS_PER_SEC;
    p.hunger = clamp(p.hunger - RATES.hungerDrainPerHour * hours);
    p.thirst = clamp(p.thirst - RATES.thirstDrainPerHour * hours);
    p.sleep = clamp(p.sleep - RATES.sleepDrainPerHour * hours);
    if (nearFire(state)) {
      p.warmth = clamp(p.warmth + RATES.warmthGainNearFirePerHour * hours);
    } else {
      p.warmth = clamp(p.warmth - warmthDrainPerHour() * hours);
    }
    let healthDrain = 0;
    if (p.hunger <= 0) healthDrain += RATES.healthDrainHungerZeroPerHour;
    if (p.thirst <= 0) healthDrain += RATES.healthDrainThirstZeroPerHour;
    if (p.warmth <= 0) healthDrain += RATES.healthDrainWarmthZeroPerHour;
    if (healthDrain > 0) {
      p.health = clamp(p.health - healthDrain * hours);
    } else if (p.hunger > 50 && p.thirst > 50) {
      p.health = clamp(p.health + RATES.healthRegenPerHour * hours);
    }
    // Death. At health 0 the game stops being survivable and records
    // the cause, the day, and a dead flag the UI turns into a screen.
    // Tick keeps running for meters but never revives the player.
    if (p.health <= 0 && !state.flags.dead) {
      const cause = p.thirst <= 0 ? 'thirst' : p.hunger <= 0 ? 'hunger' : p.warmth <= 0 ? 'cold' : 'injury';
      state.flags.dead = true;
      state.flags.deathCause = cause;
      state.flags.deathDay = state.day;
      emit('death', { cause, day: state.day });
    }
    const penalty = sleepPenalty();
    p.stamina = clamp(p.stamina + RATES.staminaRegenPerSec * penalty.staminaRegenMult * dtSec);
    emit('meters', meters());
    return meters();
  }

  // Spend stamina for an action. Returns false and spends nothing when
  // the player cannot afford it.
  function spendStamina(amount) {
    if (state.player.stamina < amount) return false;
    state.player.stamina = clamp(state.player.stamina - amount);
    return true;
  }

  // Eat one food from inventory. Restores 25 hunger.
  // Returns { ok, reason }.
  function eat() {
    return eatFood('food');
  }

  // Eat one portion of a named food. Returns { ok, reason }.
  function eatFood(id) {
    const effect = FOOD_EFFECTS[id];
    if (!effect) return { ok: false, reason: 'not food: ' + id };
    const removed = inventory.remove(id, 1);
    if (removed.removed < 1) return { ok: false, reason: 'no ' + id + ' in inventory' };
    state.player.hunger = clamp(state.player.hunger + effect.hunger);
    state.player.health = clamp(state.player.health + effect.health);
    emit('meters', meters());
    return { ok: true, reason: null };
  }

  // Eat one portion of meat from inventory. Raw meat harms, cooked
  // meat restores hunger. See MEAT_EFFECTS for the exact numbers.
  // Returns { ok, reason }.
  function eatMeat(id) {
    return eatFood(id);
  }

  // Drink one water from inventory. Raw river water restores 25
  // thirst with a 20 percent sickness chance (health minus 5).
  // Boiled water restores 30 with no sickness risk. A roll in [0, 1)
  // may be passed in for a deterministic check; otherwise Math.random
  // decides. Returns { ok, reason, sick }.
  function drink(id, roll) {
    const kind = id || 'water';
    if (kind === 'water_boiled') {
      const removed = inventory.remove('water_boiled', 1);
      if (removed.removed < 1) return { ok: false, reason: 'no water_boiled in inventory', sick: false };
      state.player.thirst = clamp(state.player.thirst + 30);
      emit('meters', meters());
      return { ok: true, reason: null, sick: false };
    }
    if (kind !== 'water') return { ok: false, reason: 'not water: ' + kind, sick: false };
    const removed = inventory.remove('water', 1);
    if (removed.removed < 1) return { ok: false, reason: 'no water in inventory', sick: false };
    state.player.thirst = clamp(state.player.thirst + 25);
    const value = roll === undefined ? Math.random() : roll;
    const sick = value < RAW_WATER_SICKNESS_CHANCE;
    if (sick) {
      state.player.health = clamp(state.player.health - RAW_WATER_SICKNESS_HEALTH);
      state.flags.sick = true;
    }
    emit('meters', meters());
    return { ok: true, reason: null, sick };
  }

  // Sleep for a night. A bed restores 80 sleep. Sleeping rough on
  // the ground restores 30 and costs 20 warmth on waking. Returns
  // { ok, reason, restored }.
  function sleep(kind) {
    if (kind !== 'bed' && kind !== 'rough') return { ok: false, reason: 'unknown sleep kind: ' + kind, restored: 0 };
    if (kind === 'bed' && !state.flags.hasBed) return { ok: false, reason: 'needs a bed', restored: 0 };
    const restored = SLEEP_RESTORE[kind];
    state.player.sleep = clamp(state.player.sleep + restored);
    if (kind === 'rough') {
      state.player.warmth = clamp(state.player.warmth - ROUGH_SLEEP_WARMTH_PENALTY);
    }
    state.flags.sleptInBed = kind === 'bed';
    emit('sleep', { kind, restored, sleep: state.player.sleep });
    emit('meters', meters());
    return { ok: true, reason: null, restored };
  }

  // Use one bandage. Restores 10 health. Returns { ok, reason }.
  function useBandage() {
    const removed = inventory.remove('bandage', 1);
    if (removed.removed < 1) return { ok: false, reason: 'no bandage in inventory' };
    state.player.health = clamp(state.player.health + 10);
    emit('meters', meters());
    return { ok: true, reason: null };
  }

  // Respawn after death. The player wakes at spawn with half health
  // and low meters, and loses a fifth of every carried resource as
  // the death penalty. Returns { ok, reason }.
  function respawn() {
    if (!state.flags.dead) return { ok: false, reason: 'not dead' };
    const p = state.player;
    // A fifth of every stack, at least 1 from any stack of 1 or more.
    // Math.floor(qty * 0.2) is 0 for every stack of 4 or less, so a
    // day 2 player lost nothing while the screen promised a fifth.
    for (const id of Object.keys(state.inv)) {
      const lost = Math.max(1, Math.floor(state.inv[id] * 0.2));
      state.inv[id] -= lost;
      if (state.inv[id] <= 0) delete state.inv[id];
    }
    p.health = 50;
    p.hunger = 40;
    p.thirst = 40;
    p.warmth = 40;
    p.sleep = 50;
    p.stamina = 50;
    if (Array.isArray(p.pos)) { p.pos[0] = 0; p.pos[2] = 0; }
    else if (p.pos) { p.pos.x = 0; p.pos.z = 0; }
    state.flags.dead = false;
    state.flags.deathCause = null;
    emit('respawn', { day: state.day });
    emit('meters', meters());
    return { ok: true, reason: null };
  }

  return { meters, tick, spendStamina, eat, eatFood, eatMeat, drink, sleep, useBandage, respawn, sleepPenalty, warmthDrainPerHour, isNight: () => isNight(state), clamp };
}
