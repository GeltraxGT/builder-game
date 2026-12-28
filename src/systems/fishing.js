// Fishing. River spots hold fish. Cast, wait, catch. A cast needs
// a usable fishing rod and costs 1 rod durability. A catch needs a
// rod, a live cast, 1 bait, and a bite, which takes 5 to 15 seconds
// after the cast per PLAN.md. A catch with no rod or no cast fails
// cleanly. The bite time is stored on state.flags.fishingCastAt so
// tests can backdate it to simulate the wait.
export const BITE_MIN_SEC = 5;
export const BITE_MAX_SEC = 15;
export function createFishing(state, emit, inventory, skills, tools) {
  // Cast a line. Needs Fishing level 1 and a usable rod.
  function cast() {
    const treeData = state.skills.fishing;
    if (!treeData || treeData.level < 1) return { ok: false, reason: 'needs fishing level 1' };
    if (!state.flags.hasFishingRod) return { ok: false, reason: 'needs a fishing rod' };
    if (tools && !tools.usable('fishing-rod')) return { ok: false, reason: 'the fishing rod is broken' };
    if (tools) tools.use('fishing-rod');
    state.flags.fishingCast = true;
    state.flags.fishingCastAt = Date.now();
    state.flags.fishingBiteInSec = BITE_MIN_SEC + Math.random() * (BITE_MAX_SEC - BITE_MIN_SEC);
    skills.award('fishing', 'cast');
    emit('fish:cast', {});
    return { ok: true, reason: null };
  }

  // Catch a fish after a cast. Needs the rod, the live cast, a bite,
  // and 1 bait.
  function catchFish() {
    if (!state.flags.hasFishingRod) return { ok: false, reason: 'needs a fishing rod', qty: 0 };
    if (tools && !tools.usable('fishing-rod')) return { ok: false, reason: 'the fishing rod is broken', qty: 0 };
    if (!state.flags.fishingCast) return { ok: false, reason: 'no cast line in the water', qty: 0 };
    const waitedSec = (Date.now() - (state.flags.fishingCastAt || 0)) / 1000;
    const biteIn = state.flags.fishingBiteInSec || BITE_MIN_SEC;
    if (waitedSec < biteIn) return { ok: false, reason: 'no bite yet', qty: 0 };
    const removed = inventory.remove('bait', 1);
    if (removed.removed < 1) return { ok: false, reason: 'no bait in inventory', qty: 0 };
    state.flags.fishingCast = false;
    const added = inventory.add('fish_raw', 1);
    state.flags.fishCaught = (state.flags.fishCaught || 0) + 1;
    skills.award('fishing', 'catch');
    emit('fish:catch', { qty: added.added });
    return { ok: true, reason: null, qty: added.added };
  }

  return { cast, catchFish };
}
