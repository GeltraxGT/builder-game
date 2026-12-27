// Survival meters: hunger, thirst, warmth, health, stamina.
// All meters live on state.player and clamp to 0-100.
// tick(dtSec) drains hunger and thirst over time, moves warmth toward
// hot near fire (state.flags.hasFire) and toward cold otherwise, drains
// health when hunger or thirst hits zero, and regens health and stamina
// when the player is fed and watered. eat() and drink() consume from
// the inventory and restore their meter.
export const RATES = {
  hungerDrainPerSec: 0.02,
  thirstDrainPerSec: 0.03,
  warmthDrainPerSec: 0.01,
  warmthDrainWithLeatherPerSec: 0.005,
  warmthGainNearFirePerSec: 0.5,
  healthDrainPerSec: 0.05,
  healthRegenPerSec: 0.02,
  staminaRegenPerSec: 2.0,
  staminaDrainPerSec: 0,
};

// What one portion of meat does when eaten. Raw meat harms: it costs
// 10 hunger and 5 health. Cooked meat restores 30 hunger and costs
// no health.
export const MEAT_EFFECTS = {
  meat_raw: { hunger: -10, health: -5 },
  meat_cooked: { hunger: 30, health: 0 },
};

function clamp(value) {
  return Math.max(0, Math.min(100, value));
}

export function createSurvival(state, emit, inventory) {
  function meters() {
    return {
      hunger: state.player.hunger,
      thirst: state.player.thirst,
      warmth: state.player.warmth,
      health: state.player.health,
      stamina: state.player.stamina,
    };
  }

  function tick(dtSec) {
    if (!(dtSec > 0)) return meters();
    const p = state.player;
    p.hunger = clamp(p.hunger - RATES.hungerDrainPerSec * dtSec);
    p.thirst = clamp(p.thirst - RATES.thirstDrainPerSec * dtSec);
    if (state.flags.hasFire) {
      p.warmth = clamp(p.warmth + RATES.warmthGainNearFirePerSec * dtSec);
    } else {
      // Leather clothing halves the warmth drain away from fire.
      const drain = state.flags.hasLeatherClothing
        ? RATES.warmthDrainWithLeatherPerSec
        : RATES.warmthDrainPerSec;
      p.warmth = clamp(p.warmth - drain * dtSec);
    }
    if (p.hunger <= 0 || p.thirst <= 0) {
      p.health = clamp(p.health - RATES.healthDrainPerSec * dtSec);
    } else if (p.hunger > 50 && p.thirst > 50) {
      p.health = clamp(p.health + RATES.healthRegenPerSec * dtSec);
    }
    p.stamina = clamp(p.stamina + RATES.staminaRegenPerSec * dtSec);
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
    const removed = inventory.remove('food', 1);
    if (removed.removed < 1) return { ok: false, reason: 'no food in inventory' };
    state.player.hunger = clamp(state.player.hunger + 25);
    emit('meters', meters());
    return { ok: true, reason: null };
  }

  // Eat one portion of meat from inventory. Raw meat harms, cooked
  // meat restores hunger. See MEAT_EFFECTS for the exact numbers.
  // Returns { ok, reason }.
  function eatMeat(id) {
    const effect = MEAT_EFFECTS[id];
    if (!effect) return { ok: false, reason: 'not meat: ' + id };
    const removed = inventory.remove(id, 1);
    if (removed.removed < 1) return { ok: false, reason: 'no ' + id + ' in inventory' };
    state.player.hunger = clamp(state.player.hunger + effect.hunger);
    state.player.health = clamp(state.player.health + effect.health);
    emit('meters', meters());
    return { ok: true, reason: null };
  }

  // Drink one water from inventory. Restores 30 thirst.
  // Returns { ok, reason }.
  function drink() {
    const removed = inventory.remove('water', 1);
    if (removed.removed < 1) return { ok: false, reason: 'no water in inventory' };
    state.player.thirst = clamp(state.player.thirst + 30);
    emit('meters', meters());
    return { ok: true, reason: null };
  }

  return { meters, tick, spendStamina, eat, eatMeat, drink, clamp };
}
