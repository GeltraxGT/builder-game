// Farming. Plots live on state.farm as FarmPlot
// { id, crop, growth, watered, tilled, plantedDay, composted }.
// Growth takes days: berries 2, wheat 4, pumpkin 6. Compost speeds
// growth by 1 day. A plot is tilled, planted, watered daily, then
// harvested. XP per PLAN.md: 3 per plot tilled, 2 per seed planted,
// 2 per plot watered, 8 per crop harvested.
export const CROP_GROWTH_DAYS = { crop_berry: 2, crop_wheat: 4, pumpkin: 6 };
export const SEED_FOR_CROP = { seed_berry: 'crop_berry', seed_wheat: 'crop_wheat' };
export const CROP_FOR_SEED = { crop_berry: 'seed_berry', crop_wheat: 'seed_wheat' };

let plotCounter = 0;

export function createFarming(state, emit, inventory, skills) {
  function plots() {
    return state.farm;
  }

  function getPlot(id) {
    return state.farm.find((plot) => plot.id === id) || null;
  }

  // Till a new plot. Needs Farming level 1. Grants 3 farming XP.
  function tillPlot() {
    const treeData = state.skills.farming;
    if (!treeData || treeData.level < 1) return { ok: false, reason: 'needs farming level 1', plot: null };
    plotCounter += 1;
    const plot = { id: 'plot-' + state.day + '-' + plotCounter, crop: null, growth: 0, watered: false, tilled: true, plantedDay: null, composted: false };
    state.farm.push(plot);
    skills.award('farming', 'till');
    emit('farm:till', { plot: plot.id });
    return { ok: true, reason: null, plot };
  }

  // Plant a seed in a tilled plot. Needs Farming level 1 for berries
  // and level 2 for wheat. Grants 2 farming XP.
  function plantSeed(plotId, seedId) {
    const plot = getPlot(plotId);
    if (!plot) return { ok: false, reason: 'unknown plot: ' + plotId };
    if (!plot.tilled) return { ok: false, reason: 'plot is not tilled' };
    if (plot.crop) return { ok: false, reason: 'plot is already planted' };
    const crop = SEED_FOR_CROP[seedId];
    if (!crop) return { ok: false, reason: 'not a seed: ' + seedId };
    if (seedId === 'seed_wheat' && state.skills.farming.level < 2) {
      return { ok: false, reason: 'needs farming level 2 to plant wheat' };
    }
    const removed = inventory.remove(seedId, 1);
    if (removed.removed < 1) return { ok: false, reason: 'no ' + seedId + ' in inventory' };
    plot.crop = crop;
    plot.plantedDay = state.day;
    plot.growth = 0;
    state.flags.cropsPlanted = (state.flags.cropsPlanted || 0) + 1;
    skills.award('farming', 'plant');
    emit('farm:plant', { plot: plotId, crop });
    return { ok: true, reason: null, plot };
  }

  // Water a planted plot. Grants 2 farming XP.
  function waterPlot(plotId) {
    const plot = getPlot(plotId);
    if (!plot) return { ok: false, reason: 'unknown plot: ' + plotId };
    if (!plot.crop) return { ok: false, reason: 'nothing planted in this plot' };
    const removed = inventory.remove('water', 1);
    if (removed.removed < 1) return { ok: false, reason: 'no water in inventory' };
    plot.watered = true;
    skills.award('farming', 'water');
    emit('farm:water', { plot: plotId });
    return { ok: true, reason: null, plot };
  }

  // Spread compost on a planted plot. Needs Farming level 3 and
  // 1 compost. Growth finishes 1 day sooner.
  function applyCompost(plotId) {
    const plot = getPlot(plotId);
    if (!plot) return { ok: false, reason: 'unknown plot: ' + plotId };
    if (!plot.crop) return { ok: false, reason: 'nothing planted in this plot' };
    if (plot.composted) return { ok: false, reason: 'plot already has compost' };
    if (state.skills.farming.level < 3) return { ok: false, reason: 'needs farming level 3 for compost' };
    const removed = inventory.remove('compost', 1);
    if (removed.removed < 1) return { ok: false, reason: 'no compost in inventory' };
    plot.composted = true;
    emit('farm:compost', { plot: plotId });
    return { ok: true, reason: null, plot };
  }

  // Days a crop still needs to grow, counting compost.
  function daysToHarvest(plot) {
    if (!plot.crop) return null;
    const total = CROP_GROWTH_DAYS[plot.crop] - (plot.composted ? 1 : 0);
    const grown = state.day - (plot.plantedDay || state.day);
    return Math.max(0, total - grown);
  }

  // Harvest a grown crop. Yields 2 of the crop. Grants 8 farming XP.
  // Returns { ok, reason, crop, qty }.
  function harvestPlot(plotId) {
    const plot = getPlot(plotId);
    if (!plot) return { ok: false, reason: 'unknown plot: ' + plotId, crop: null, qty: 0 };
    if (!plot.crop) return { ok: false, reason: 'nothing planted in this plot', crop: null, qty: 0 };
    const left = daysToHarvest(plot);
    if (left > 0) return { ok: false, reason: 'crop needs ' + left + ' more day(s)', crop: null, qty: 0 };
    const crop = plot.crop;
    const added = inventory.add(crop, 2);
    plot.crop = null;
    plot.plantedDay = null;
    plot.watered = false;
    plot.composted = false;
    skills.award('farming', 'harvest');
    emit('farm:harvest', { plot: plotId, crop, qty: added.added });
    return { ok: true, reason: null, crop, qty: added.added };
  }

  return { plots, getPlot, tillPlot, plantSeed, waterPlot, applyCompost, harvestPlot, daysToHarvest };
}
