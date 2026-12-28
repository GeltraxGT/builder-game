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
};

const KEYMAP = {
  KeyI: 'inventory',
  KeyC: 'crafting',
  KeyJ: 'book',
  KeyK: 'book',
  KeyB: 'build',
  KeyM: 'map',
  KeyQ: 'quests',
};

export function createUI(state, systems, building) {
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
  const hud = createHud(root, safeState, (slot) => {
    if (slot === -1) { openMap(); return; }
    hud.showToast(`Hotbar slot ${slot + 1} selected.`);
  }, () => openBook('cover'));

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
      hud.showToast(`Hotbar slot ${event.code.slice(5)} selected.`);
    }
  }
  document.addEventListener('keydown', onKeyDown);

  return api;
}

export default createUI;
