// Fishing rules. Pure state machine over a plain record. No THREE.
// Cast at a river spot, wait for a bite, reel in during the bite window.
// Slow by design. A bite takes 5 to 15 seconds. The catch window is 2
// seconds. Reeling too early retrieves an empty line. Reeling too late
// means the fish escaped. Each cast costs 1 fishing rod durability, which
// the player controller spends. Each catch grants 1 raw fish.
//
// States: idle, waiting, bite, done. done is a rest state the controller
// clears back to idle after reporting the outcome.
//
// Fish stocks. A river stretch holds 8 fish and 1 returns per day, per
// PLAN.md. The stock lives on the fishing record the controller owns, not
// on shared state, until the world lane supplies real per-stretch stocks.
export const FISH_PER_STRETCH = 8;
export const BITE_MIN_SEC = 5;
export const BITE_MAX_SEC = 15;
export const BITE_WINDOW_SEC = 2;
export const CAST_STAMINA = 3;

export function freshFishing(stock = FISH_PER_STRETCH) {
  return { state: 'idle', waitLeft: 0, biteLeft: 0, stock, lastCatch: null };
}

// Start a cast. Needs a usable rod, checked by the caller. Returns the
// outcome. biteIn seconds is supplied by the caller (its rng) so tests
// can pin the wait.
export function castLine(fishing, biteIn) {
  if (fishing.state !== 'idle') return { ok: false, reason: 'already-fishing' };
  if (fishing.stock <= 0) return { ok: false, reason: 'no-fish-here' };
  return { ok: true, fishing: { ...fishing, state: 'waiting', waitLeft: biteIn, biteLeft: 0 }, reason: 'cast' };
}

// Advance the wait. Returns { fishing, event } where event is 'bite',
// 'escaped', or null.
export function stepFishing(fishing, dt) {
  if (fishing.state === 'waiting') {
    const waitLeft = fishing.waitLeft - dt;
    if (waitLeft <= 0) {
      return { fishing: { ...fishing, state: 'bite', waitLeft: 0, biteLeft: BITE_WINDOW_SEC }, event: 'bite' };
    }
    return { fishing: { ...fishing, waitLeft }, event: null };
  }
  if (fishing.state === 'bite') {
    const biteLeft = fishing.biteLeft - dt;
    if (biteLeft <= 0) {
      return { fishing: { ...fishing, state: 'idle', biteLeft: 0 }, event: 'escaped' };
    }
    return { fishing: { ...fishing, biteLeft }, event: null };
  }
  return { fishing, event: null };
}

// Reel the line in. Only a reel during the bite window catches a fish.
// Returns { ok, fishing, caught, reason }.
export function reelIn(fishing) {
  if (fishing.state === 'bite') {
    return {
      ok: true,
      fishing: { ...fishing, state: 'idle', biteLeft: 0, stock: fishing.stock - 1, lastCatch: 'fish_raw' },
      caught: 'fish_raw',
      reason: 'caught',
    };
  }
  if (fishing.state === 'waiting') {
    return { ok: false, fishing: { ...fishing, state: 'idle', waitLeft: 0 }, caught: null, reason: 'too-early' };
  }
  return { ok: false, fishing, caught: null, reason: 'not-fishing' };
}

// One day passes. One fish returns to the stretch, up to the cap.
export function advanceFishingDay(fishing) {
  return { ...fishing, stock: Math.min(FISH_PER_STRETCH, fishing.stock + 1) };
}
