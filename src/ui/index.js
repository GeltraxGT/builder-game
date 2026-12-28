// createUI(state, systems, building)
// Renders the HUD and every panel, wires keyboard shortcuts, and returns
// { update(dt), show(screen), hide(screen) }.
// Mount points the integration lane should add (UI lane may not edit
// index.html or main.js): in index.html add
//   <div id="bg-root"></div>
//   <link rel="stylesheet" href="/src/styles/ui.css">
// and in main.js import createUI from './ui/index.js' and call it with
// the GameState, the systems object from createSystems, and the building
// module registry. Loading stays owned by src/loading.js and #loading;
// showLoading below only drives that overlay when it exists, and falls
// back to a minimal #bg-loading overlay when it does not.
import { createBook } from './book.js';
import { SKILL_TREES, TREE_CATALOG, treeLevel } from './data.js';
import { createHud } from './hud.js';
import { createPanels } from './panels.js';
import { loadAnime } from './motion.js';

const SCREENS = {
  inventory: 'inventory',
  crafting: 'crafting',
  skills: 'book',
  book: 'book',
  build: 'build',
  map: 'map',
  quests: 'quests',
  pause: 'pause',
  settings: 'settings',
  farm: 'farm',
};

const KEYMAP = {
  KeyI: 'inventory',
  KeyC: 'crafting',
  KeyJ: 'book',
  KeyK: 'book',
  KeyB: 'build',
  KeyM: 'map',
  KeyQ: 'quests',
  KeyG: 'farm',
};

// Foods and drinks the inventory and hotbar can consume, with the
// systems call each one uses.
export const EATABLE = ['meat_raw', 'meat_cooked', 'fish_raw', 'fish_cooked', 'meat_smoked', 'crop_berry', 'food', 'stew', 'bread'];
export const DRINKABLE = ['water', 'water_boiled'];

export function createUI(state, systems, building, player) {
  const safeState = state || {};
  safeState.player = safeState.player || {};
  safeState.inv = safeState.inv || {};
  safeState.skills = safeState.skills || {};
  safeState.quests = safeState.quests || {};
  safeState.buildings = safeState.buildings || [];
  safeState.flags = safeState.flags || {};

  let root = document.getElementById('bg-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'bg-root';
    document.body.append(root);
  }
  root.classList.add('bg-ui-root');
  loadAnime();

  let loadingEl = document.getElementById('bg-loading');
  if (!loadingEl) {
    loadingEl = document.createElement('div');
    loadingEl.id = 'bg-loading';
    loadingEl.className = 'bg-loading-screen';
    loadingEl.innerHTML = '<div class="bg-loading-card"><div class="bg-loading-title">Builder-game</div><div class="bg-loading-bar"><div class="bg-loading-fill"></div></div><div class="bg-loading-text">Loading the meadow…</div></div>';
    document.body.append(loadingEl);
  }

  let openMap = () => {};
  let openBook = () => {};
  let selectedSlot = 0;

  // The hotbar lists tools first, then resources, in the same order
  // the HUD renders them, so a slot index resolves to one item here
  // and in the HUD. Using a slot consumes food and drink, attacks
  // with a spear or bow, casts a fishing rod, and plants a seed in
  // the first tilled plot. It never only toasts.
  function hotbarItem(slot) {
    const tools = (safeState && safeState.tools) || {};
    const toolItems = Object.entries(tools).map(([id, tool]) => ({ id, kind: 'tool' }));
    const inv = (safeState && safeState.inv) || {};
    const resourceItems = Object.entries(inv).filter(([, qty]) => Number(qty) > 0).map(([id]) => ({ id, kind: 'resource' }));
    return [...toolItems, ...resourceItems].slice(0, 9)[slot] || null;
  }

  function useItem(id) {
    if (!id) return 'Empty slot.';
    if (EATABLE.includes(id)) {
      const res = systems && systems.survival ? systems.survival.eatFood(id) : { ok: false, reason: 'game not ready' };
      return res.ok ? `Ate ${id}. Hunger ${Math.round(safeState.player.hunger || 0)}.` : `Cannot eat: ${res.reason || 'unknown reason'}.`;
    }
    if (DRINKABLE.includes(id)) {
      const res = systems && systems.survival ? systems.survival.drink(id) : { ok: false, reason: 'game not ready' };
      return res.ok ? (res.sick ? 'Drank water. You feel sick.' : `Drank water. Thirst ${Math.round(safeState.player.thirst || 0)}.` ) : `Cannot drink: ${res.reason || 'unknown reason'}.`;
    }
    if (id === 'wooden-spear' || id === 'bow') {
      if (!player || typeof player.attack !== 'function') return 'No player to attack with.';
      const res = player.attack(id === 'wooden-spear' ? 'spear' : 'bow');
      return res.ok ? (res.hit ? `Hit for ${res.damage} damage.` : 'Attack missed. Nothing in range.') : `Cannot attack: ${res.reason || 'unknown reason'}.`;
    }
    if (id === 'fishing-rod') return useFishing();
    if (id === 'seed_berry' || id === 'seed_wheat') {
      const plot = (safeState.farm || []).find((p) => p.tilled && !p.crop);
      if (!plot) return 'No tilled plot. Till soil from the Farm panel first.';
      if (!player || typeof player.plant !== 'function') return 'No player to plant with.';
      const res = player.plant(plot.id, id);
      return res.ok ? `Planted ${id} in ${plot.id}.` : `Cannot plant: ${res.reason || 'unknown reason'}.`;
    }
    if (id === 'bandage') {
      const res = systems && systems.survival ? systems.survival.useBandage() : { ok: false, reason: 'game not ready' };
      return res.ok ? 'Used a bandage.' : `Cannot use: ${res.reason || 'unknown reason'}.`;
    }
    return `${id} selected. Nothing to use it on yet.`;
  }

  function useHotbarSlot(slot) {
    selectedSlot = slot;
    const item = hotbarItem(slot);
    const message = item ? useItem(item.id) : 'Empty slot.';
    hud.showToast(`Slot ${slot + 1}: ${message}`);
    hud.update();
    return message;
  }

  function useFishing() {
    if (!player || typeof player.castFishing !== 'function') return 'No player to fish with.';
    const fishing = player.fishing;
    if (fishing && (fishing.state === 'waiting' || fishing.state === 'bite')) {
      const res = player.reelInFishing();
      return res.ok ? 'Caught a raw fish.' : `Reeled in: ${res.reason || 'nothing'}.`;
    }
    const res = player.castFishing();
    return res.ok ? 'Cast the line. Wait for a bite, then reel in.' : `Cannot cast: ${res.reason || 'unknown reason'}.`;
  }

  function useAttack() {
    if (!player || typeof player.attack !== 'function') { hud.showToast('No player to attack with.'); return; }
    const weapon = safeState.flags.hasSpear ? 'spear' : (safeState.flags.hasBow ? 'bow' : null);
    if (!weapon) { hud.showToast('No spear or bow. Craft a wooden spear first.'); return; }
    const res = player.attack(weapon);
    hud.showToast(res.ok ? (res.hit ? `Hit for ${res.damage} damage.` : 'Attack missed. Nothing in range.') : `Cannot attack: ${res.reason || 'unknown reason'}.`);
    hud.update();
  }

  function handleAction(action) {
    if (action === 'attack') useAttack();
    else if (action === 'butcher') {
      if (!player || typeof player.butcherCarcass !== 'function') { hud.showToast('No carcass to butcher.'); return; }
      const res = player.butcherCarcass();
      if (res.ok) {
        const parts = Object.entries(res.drops || {}).filter(([, q]) => q > 0).map(([id, q]) => `${id} ${q}`).join(', ');
        hud.showToast(`Butchered: ${parts || 'nothing'}.`);
      } else {
        hud.showToast(res.reason === 'carry-full' ? 'Pack is full. Butchery refused.' : 'No carcass in reach.');
      }
      hud.update();
    }
    else if (action === 'fish') { hud.showToast(useFishing()); hud.update(); }
    else if (action === 'farm') show('farm');
    else if (action === 'water') {
      if (!player || typeof player.collectWater !== 'function') { hud.showToast('No player to collect water with.'); return; }
      const res = player.collectWater();
      hud.showToast(res.ok ? 'Collected river water.' : `Cannot collect water: ${res.reason || 'unknown reason'}.`);
      hud.update();
    }
    else if (action === 'rubfire') {
      const api = window.__builderGame;
      if (!api || typeof api.startRubFire !== 'function') { hud.showToast('Rub fire is not ready.'); return; }
      const res = api.startRubFire();
      hud.showToast(res.ok ? 'Rubbing wood for fire... 3s.' : `Cannot rub fire: ${res.reason || 'unknown reason'}.`);
      hud.update();
    }
  }

  const hud = createHud(root, safeState, (slot) => {
    if (slot === -1) { openMap(); return; }
    useHotbarSlot(slot);
  }, () => openBook('cover'), handleAction, () => (systems && systems.inventory ? systems.inventory.weight() : 0),
    () => (player && typeof player.nearestCarcass === 'function' ? !!player.nearestCarcass() : false),
    () => (player && typeof player.nearestCarcassInfo === 'function' ? player.nearestCarcassInfo() : null));

  // Bite banner. Shown while the fishing line is in the bite window,
  // so the player sees the reel prompt without watching a toast.
  const biteBanner = document.createElement('div');
  biteBanner.className = 'bg-bite-banner';
  biteBanner.textContent = '🐟 BITE! Reel in now! Press the Fish button.';
  document.body.append(biteBanner);

  // Bobber indicator. Shown the whole time the line is in the water,
  // so the player sees the bobber state in the HUD even when the world
  // bobber sits behind a terrain lip from the camera angle.
  const bobberIndicator = document.createElement('div');
  bobberIndicator.className = 'bg-bobber-indicator';
  bobberIndicator.textContent = '🎣 Bobber in the water — waiting for a bite…';
  document.body.append(bobberIndicator);

  // Death screen. Shown when survival sets flags.dead. Respawn
  // restores the player with the survival penalty and hides it.
  const deathOverlay = document.createElement('div');
  deathOverlay.className = 'bg-death-overlay';
  deathOverlay.innerHTML = '<div class="bg-death-card"><h2>You died</h2><p class="bg-death-cause"></p><button type="button" class="bg-btn bg-death-respawn">Respawn at the meadow</button></div>';
  document.body.append(deathOverlay);
  const respawnBtn = deathOverlay.querySelector('.bg-death-respawn');
  respawnBtn.addEventListener('click', () => {
    const res = systems && systems.survival ? systems.survival.respawn() : { ok: false };
    if (res.ok) {
      deathOverlay.classList.remove('is-visible');
      hud.showToast('You wake at the meadow, weaker and lighter.');
      hud.update();
    } else {
      hud.showToast('Respawn failed.');
    }
  });
  function syncDeathOverlay() {
    const dead = Boolean(safeState.flags && safeState.flags.dead);
    if (dead) {
      const cause = safeState.flags.deathCause || 'unknown';
      const day = safeState.flags.deathDay || safeState.day || 1;
      const causeEl = deathOverlay.querySelector('.bg-death-cause');
      if (causeEl) causeEl.textContent = `Day ${day} survived. Cause: ${cause}. You lost a fifth of your pack, at least one of each item.`;
      deathOverlay.classList.add('is-visible');
    } else {
      deathOverlay.classList.remove('is-visible');
    }
  }

  let book;
  let panels;
  const api = {
    update,
    show,
    hide,
    showLoading,
    hideLoading,
    toast: (message) => hud.showToast(message),
    get currentScreen() { return book && book.isOpen ? 'book' : (panels ? panels.current : null); },
    useHotbarSlot,
    useItem,
  };
  book = createBook(root, safeState, systems || {}, {
    toast: (message) => hud.showToast(message),
    openPause: () => { book.close(); show('pause'); },
  });
  openBook = (chapter) => { panels.hide(); book.open(chapter || 'cover'); };
  panels = createPanels(root, safeState, systems || {}, building || {}, {
    close: () => hide(),
    toast: (message) => hud.showToast(message),
    refreshHud: () => hud.update(),
    showLoading,
    openBook: (chapter) => openBook(chapter),
    player,
    useItem: (id) => useItem(id),
  });
  openMap = () => show('map');

  function show(screen) {
    const key = SCREENS[screen];
    if (!key) return false;
    if (key === 'book') {
      if (book.isOpen) { hide(); return true; }
      panels.hide();
      book.open('cover');
      return true;
    }
    if (panels.current === key) { hide(); return true; }
    if (book.isOpen) book.close();
    return panels.show(key);
  }

  function hide() {
    if (book && book.isOpen) book.close();
    panels.hide();
  }

  function showLoading(text, progress) {
    const scaffoldLoading = document.getElementById('loading');
    if (scaffoldLoading) {
      scaffoldLoading.classList.remove('loading-done');
      const statusEl = document.getElementById('loading-status');
      if (statusEl && text) statusEl.textContent = text;
      const bar = document.getElementById('loading-bar');
      if (bar && typeof progress === 'number') bar.style.width = `${Math.max(0, Math.min(100, progress))}%`;
      return;
    }
    loadingEl.classList.add('is-visible');
    if (text) {
      const textEl = loadingEl.querySelector('.bg-loading-text');
      if (textEl) textEl.textContent = text;
    }
    if (typeof progress === 'number') {
      const fill = loadingEl.querySelector('.bg-loading-fill');
      if (fill) fill.style.width = `${Math.max(0, Math.min(100, progress))}%`;
    }
  }

  function hideLoading() {
    const scaffoldLoading = document.getElementById('loading');
    if (scaffoldLoading) scaffoldLoading.classList.add('loading-done');
    loadingEl.classList.remove('is-visible');
  }

  const prevLevels = {};
  function checkLevelUps() {
    for (const tree of TREE_CATALOG) {
      const level = treeLevel(safeState, tree.id);
      if (prevLevels[tree.id] !== undefined && level > prevLevels[tree.id]) {
        const unlocks = (SKILL_TREES[tree.id] ? SKILL_TREES[tree.id].nodes : [])
          .filter((n) => Number(n.levelRequired || 1) === level)
          .map((n) => n.name)
          .join(', ');
        hud.showLevelUp(tree.name, level, unlocks || null);
        if (book) book.showLevelUp(tree.name, level, unlocks || null);
      }
      prevLevels[tree.id] = level;
    }
  }

  function update(dt) {
    void dt;
    hud.update();
    syncDeathOverlay();
    const biting = !!(player && player.fishing && player.fishing.state === 'bite');
    biteBanner.classList.toggle('is-visible', biting);
    const fishingState = player && player.fishing ? player.fishing.state : null;
    const bobbing = fishingState === 'waiting' || fishingState === 'bite';
    bobberIndicator.classList.toggle('is-visible', bobbing);
    bobberIndicator.textContent = fishingState === 'bite'
      ? '🎣 BITE! Reel in now!'
      : '🎣 Bobber in the water — waiting for a bite…';
    checkLevelUps();
    if (book && book.isOpen) book.refresh();
  }

  function onKeyDown(event) {
    if (!event || event.repeat) return;
    const target = event.target;
    const typing = target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA');
    if (typing) return;
    if (event.code === 'Escape') {
      if (book && book.isOpen) { book.close(); return; }
      if (panels.current && panels.current !== 'pause') hide();
      else if (panels.current === 'pause') hide();
      else show('pause');
      return;
    }
    const screen = KEYMAP[event.code];
    if (screen) {
      event.preventDefault();
      show(screen);
    }
    if (/^Digit[1-9]$/.test(event.code)) {
      useHotbarSlot(Number(event.code.slice(5)) - 1);
    }
  }
  document.addEventListener('keydown', onKeyDown);

  return api;
}

export default createUI;
