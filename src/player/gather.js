// Gathering rules. Pure data and pure functions. No THREE, no DOM, no state.
// Numbers come from PLAN.md. Stage 0 bare hands. Punch tree: 1 wood per
// 3 hits, stamina 5 per hit, slow. Stone axe: 3 wood per tree, faster,
// less stamina. Fibre comes from bushes and leaf spines. Loose stones pick
// up by hand.

// One row per gatherable kind. stock is how many yields one node holds
// before it is depleted. hitsPerYield is hits needed for one yield.
export const GATHER_RULES = {
  tree: {
    kind: 'tree',
    bare: { hitsPerYield: 3, staminaPerHit: 5, cooldownSec: 0.9, yield: { wood: 1 } },
    axe: { hitsPerYield: 1, staminaPerHit: 2, cooldownSec: 0.45, yield: { wood: 1 } },
    stock: 3,
    label: 'tree',
  },
  stone: {
    kind: 'stone',
    bare: { hitsPerYield: 1, staminaPerHit: 2, cooldownSec: 0.5, yield: { stone: 1 } },
    axe: { hitsPerYield: 1, staminaPerHit: 2, cooldownSec: 0.5, yield: { stone: 1 } },
    stock: 2,
    label: 'loose stone',
  },
  bush: {
    kind: 'bush',
    bare: { hitsPerYield: 1, staminaPerHit: 2, cooldownSec: 0.6, yield: { fibre: 1, seed_berry: 1 } },
    axe: { hitsPerYield: 1, staminaPerHit: 2, cooldownSec: 0.6, yield: { fibre: 1, seed_berry: 1 } },
    stock: 2,
    label: 'bush',
  },
  leaf: {
    kind: 'leaf',
    bare: { hitsPerYield: 1, staminaPerHit: 2, cooldownSec: 0.6, yield: { fibre: 1, leaf: 1, seed_wheat: 1 } },
    axe: { hitsPerYield: 1, staminaPerHit: 2, cooldownSec: 0.6, yield: { fibre: 1, leaf: 1, seed_wheat: 1 } },
    stock: 2,
    label: 'leaf spine',
  },
};

export function gatherRule(kind) {
  return GATHER_RULES[kind] || null;
}

// Tool for a hit. Axe only changes tree hits. Every other kind is hand work.
export function toolFor(kind, hasAxe) {
  const rule = gatherRule(kind);
  if (!rule) return null;
  return hasAxe ? rule.axe : rule.bare;
}

// Fresh per node hit counter. progress.hits counts hits since the last
// yield. progress.stockLeft counts yields still in the node.
export function freshProgress(kind) {
  const rule = gatherRule(kind);
  return { hits: 0, stockLeft: rule ? rule.stock : 0 };
}

// Apply one hit to a node. Pure. Returns a new progress object plus the
// outcome. depleted is true when the node has no yields left.
export function applyGatherHit(kind, progress, hasAxe) {
  const rule = gatherRule(kind);
  if (!rule) return { progress, yielded: {}, depleted: false, ok: false, reason: 'unknown-kind' };
  const tool = toolFor(kind, hasAxe);
  if (progress.stockLeft <= 0) {
    return { progress, yielded: {}, depleted: true, ok: false, reason: 'depleted' };
  }
  const hits = progress.hits + 1;
  if (hits < tool.hitsPerYield) {
    return { progress: { hits, stockLeft: progress.stockLeft }, yielded: {}, depleted: false, ok: true, reason: 'hit' };
  }
  const stockLeft = progress.stockLeft - 1;
  return {
    progress: { hits: 0, stockLeft },
    yielded: { ...tool.yield },
    depleted: stockLeft <= 0,
    ok: true,
    reason: 'yield',
  };
}

// Stamina cost of one hit with the current tool.
export function staminaCostFor(kind, hasAxe) {
  const tool = toolFor(kind, hasAxe);
  return tool ? tool.staminaPerHit : 0;
}

// Cooldown in seconds between hits with the current tool.
export function cooldownFor(kind, hasAxe) {
  const tool = toolFor(kind, hasAxe);
  return tool ? tool.cooldownSec : 0;
}
