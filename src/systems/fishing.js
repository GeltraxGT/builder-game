// Fishing. River spots hold fish. Cast, wait, catch. A cast needs
// a usable fishing rod and costs 1 rod durability. A catch needs
// 1 bait and grants 10 fishing XP. XP per PLAN.md: 3 per cast,
// 10 per fish caught, 2 per bait made (bait is a crafting recipe).
export function createFishing(state, emit, inventory, skills, tools) {
  // Cast a line. Needs Fishing level 1 and a usable rod.
  function cast() {
    const treeData = state.skills.fishing;
    if (!treeData || treeData.level < 1) return { ok: false, reason: 'needs fishing level 1' };
    if (!state.flags.hasFishingRod) return { ok: false, reason: 'needs a fishing rod' };
    if (tools && !tools.usable('fishing-rod')) return { ok: false, reason: 'the fishing rod is broken' };
    if (tools) tools.use('fishing-rod');
    skills.award('fishing', 'cast');
    emit('fish:cast', {});
    return { ok: true, reason: null };
  }

  // Catch a fish after a cast. Consumes 1 bait. Grants 10 fishing XP.
  function catchFish() {
    const removed = inventory.remove('bait', 1);
    if (removed.removed < 1) return { ok: false, reason: 'no bait in inventory', qty: 0 };
    const added = inventory.add('fish_raw', 1);
    state.flags.fishCaught = (state.flags.fishCaught || 0) + 1;
    skills.award('fishing', 'catch');
    emit('fish:catch', { qty: added.added });
    return { ok: true, reason: null, qty: added.added };
  }

  return { cast, catchFish };
}
