// Farming rules. Pure data and pure functions. No THREE, no DOM.
// Slow by design. Crops take days to grow, water is spent daily, and
// winter stops outdoor growth. Nothing here is instant.
//
// Crops. growthDays is days from planting to harvest with daily watering.
// A dry day adds no growth. Compost adds one day of progress at planting.
// yieldQty is the harvest. Berries regrow after 2 days, wheat after 4,
// pumpkin after 6, per PLAN.md.
export const CROPS = {
  berry: {
    crop: 'berry',
    seed: 'seed_berry',
    yield: 'crop_berry',
    yieldQty: 2,
    growthDays: 2,
    label: 'berries',
  },
  wheat: {
    crop: 'wheat',
    seed: 'seed_wheat',
    yield: 'crop_wheat',
    yieldQty: 2,
    growthDays: 4,
    label: 'wheat',
  },
  pumpkin: {
    crop: 'pumpkin',
    seed: 'seed_pumpkin',
    yield: 'crop_pumpkin',
    yieldQty: 1,
    growthDays: 6,
    label: 'pumpkin',
  },
};

export const TILL_STAMINA = 8;
export const PLANT_STAMINA = 2;
export const WATER_STAMINA = 3;
export const HARVEST_STAMINA = 4;
export const TILL_RANGE = 2.5;

export function cropDef(crop) {
  return CROPS[crop] || null;
}

export function cropDefBySeed(seedId) {
  for (const def of Object.values(CROPS)) {
    if (def.seed === seedId) return def;
  }
  return null;
}

// Fresh plot. growth is days of progress so far. watered marks that the
// plot was watered for the current day. compost adds one day at planting.
export function freshPlot(id, x, z) {
  return { id, pos: { x, z }, crop: null, growth: 0, watered: false, tilled: true, compost: false };
}

export function canTill(plot) {
  return !plot || !plot.tilled;
}

// One day passes for a plot. A watered plot gains one day of growth.
// Compost adds one extra day, once, at planting. Winter stops growth.
// Returns the updated plot. Pure: returns a new object.
export function advancePlotDay(plot, season) {
  if (!plot || !plot.crop) return plot;
  if (season === 'winter') return { ...plot, watered: false };
  const def = cropDef(plot.crop);
  if (!def) return plot;
  let growth = plot.growth;
  if (plot.watered) {
    growth += 1;
    if (plot.compost) growth += 1;
  }
  return { ...plot, growth: Math.min(growth, def.growthDays), watered: false, compost: false };
}

export function isHarvestReady(plot) {
  if (!plot || !plot.crop) return false;
  const def = cropDef(plot.crop);
  return !!def && plot.growth >= def.growthDays;
}

// Plant a seed in a tilled empty plot. Consumes one seed from inv.
// Returns { ok, plot, reason }. Pure except for the inv mutation, which
// the caller owns by passing its own inv object.
export function plantSeed(plot, seedId, inv) {
  const def = cropDefBySeed(seedId);
  if (!def) return { ok: false, plot, reason: 'unknown-seed' };
  if (!plot || !plot.tilled) return { ok: false, plot, reason: 'not-tilled' };
  if (plot.crop) return { ok: false, plot, reason: 'already-planted' };
  if (!inv || (inv[seedId] || 0) <= 0) return { ok: false, plot, reason: 'no-seeds' };
  inv[seedId] -= 1;
  return { ok: true, plot: { ...plot, crop: def.crop, growth: 0, watered: false }, reason: 'planted' };
}

// Water a plot for the day. Consumes one water from inv.
export function waterPlot(plot, inv) {
  if (!plot || !plot.crop) return { ok: false, plot, reason: 'nothing-planted' };
  if (plot.watered) return { ok: false, plot, reason: 'already-watered' };
  if (!inv || (inv.water || 0) <= 0) return { ok: false, plot, reason: 'no-water' };
  inv.water -= 1;
  return { ok: true, plot: { ...plot, watered: true }, reason: 'watered' };
}

// Harvest a ready plot. Grants the yield into inv and clears the crop.
// The plot stays tilled for the next planting.
export function harvestPlot(plot, inv) {
  if (!isHarvestReady(plot)) return { ok: false, plot, yielded: {}, reason: 'not-ready' };
  const def = cropDef(plot.crop);
  if (inv) inv[def.yield] = (inv[def.yield] || 0) + def.yieldQty;
  return {
    ok: true,
    plot: { ...plot, crop: null, growth: 0, watered: false, compost: false },
    yielded: { [def.yield]: def.yieldQty },
    reason: 'harvested',
  };
}
