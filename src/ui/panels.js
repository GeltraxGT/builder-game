// Panels: one panel open at a time, so panels never overlap.
// Each panel renders from GameState plus the optional systems and building
// arguments passed to createUI. Missing systems fall back to state reads.
// The build menu is a piece picker only. No house is bought whole.
import { BUILD_KINDS, LOCATIONS, QUESTS, RECIPES, RESOURCES, TOOLS, clamp01, formatCost, hasTreeLevel, resourceName, treeLevel } from './data.js';
import { PIECES, describe as describePiece } from '../building/modules.js';
import { animateIn, animatePanel, pulse, staggerChildren } from './motion.js';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function button(label, onClick, cls = 'bg-btn') {
  const btn = el('button', cls, label);
  btn.type = 'button';
  btn.addEventListener('click', onClick);
  return btn;
}

function hasResource(state, id, qty) {
  return Number((state && state.inv && state.inv[id]) || 0) >= qty;
}

function lockedReason(state, recipe) {
  if (recipe.needsFlag && !(state && state.flags && state.flags[recipe.needsFlag])) {
    return `Locked: discover ${recipe.needsFlag} first`;
  }
  const gates = [];
  if (recipe.needsSkill) gates.push(recipe.needsSkill);
  if (recipe.needsSkills) gates.push(...recipe.needsSkills);
  for (const gate of gates) {
    if (gate.node) {
      const unlocked = Object.values((state && state.skills) || {}).flatMap((t) => t.unlocked || []);
      if (!unlocked.includes(gate.node)) return `Locked: needs skill ${gate.tree}:${gate.node}`;
    } else if (treeLevel(state, gate.tree) < Number(gate.level || 1)) {
      return `Locked: needs ${gate.tree} level ${gate.level}`;
    }
  }
  const missing = Object.entries(recipe.needs || {}).filter(([id, qty]) => !hasResource(state, id, qty));
  if (missing.length) return `Needs ${missing.map(([id, qty]) => `${qty} ${resourceName(id)}`).join(', ')}`;
  return null;
}

// The build menu reads the canonical PIECES registry, the same table
// placement checks. A tile shows the registry id, cost, time, stamina,
// merits, and demerits, so the menu can never disagree with placement.
function pieceModules() {
  return PIECES.map((p) => {
    const d = describePiece(p.id);
    return {
      ...d,
      tier: d.requires && d.requires.length ? d.requires[0].level : 1,
      fireRisk: `${d.fireRisk}%`,
      unlockText: d.unlock || null,
      requires: d.requires && d.requires.length ? d.requires[0] : { tree: 'building', level: 1 },
    };
  });
}

// Where the next piece goes on the grid. Non-roof pieces take the first
// free cell in a row near spawn. A roof reuses a wall cell, since a roof
// at ground level needs a wall, pillar, or beam in the same or an
// adjacent cell or it warns and collapses.
function nextGridFor(state, piece) {
  const placed = state.buildings || [];
  const occupied = new Set(placed.map((p) => `${p.grid.x},${p.grid.z}`));
  if (piece.kind === 'roof') {
    const wall = placed.find((p) => p.pieceId === 'wall' || p.pieceId === 'wall-stone' || p.pieceId === 'spike-wall');
    if (wall) return { x: wall.grid.x, y: 0, z: wall.grid.z };
  }
  for (let x = 0; x < 40; x++) {
    for (let z = 0; z < 4; z++) {
      if (!occupied.has(`${x},${z}`)) return { x, y: 0, z };
    }
  }
  return { x: 0, y: 0, z: 0 };
}

function placeErrorText(result, pieceName) {
  if (!result) return `Could not place ${pieceName}.`;
  if (result.error === 'unknown-piece') return `${pieceName} is not a placeable piece.`;
  if (result.error === 'locked') return `${pieceName} is locked.`;
  if (result.error === 'insufficient-resources') {
    const missing = result.missing || {};
    return `Need ${Object.entries(missing).map(([id, qty]) => `${qty} ${resourceName(id)}`).join(', ')} for ${pieceName}.`;
  }
  if (result.error === 'insufficient-stamina') return `Not enough stamina to place ${pieceName}.`;
  return `Could not place ${pieceName}: ${result.error || 'unknown reason'}.`;
}

export function createPanels(root, state, systems, building, callbacks) {
  const overlay = el('div', 'bg-panel-overlay');
  const panel = el('div', 'bg-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  const head = el('div', 'bg-panel-head');
  const titleEl = el('h2', 'bg-panel-title', 'Panel');
  const closeBtn = button('✕ Close', () => callbacks.close(), 'bg-btn bg-close');
  closeBtn.setAttribute('aria-label', 'Close panel');
  head.append(titleEl, closeBtn);
  const body = el('div', 'bg-panel-body');
  panel.append(head, body);
  overlay.append(panel);
  root.append(overlay);

  let current = null;
  let activeKind = 'all';
  let selectedPiece = 'wall';

  function setTitle(title) { titleEl.textContent = title; }

  function renderInventory() {
    setTitle('Inventory  [I]');
    body.replaceChildren();
    const weight = systems && systems.inventory ? systems.inventory.weight() : 0;
    const weightLine = el('p', weight > 60 ? 'bg-warning' : 'bg-note', weight > 60
      ? `Weight ${weight.toFixed(1)} / 60 ⚠ Over cap. Gathering stops and crafts refuse the result until you drop or spend something.`
      : `Weight ${weight.toFixed(1)} / 60. Over the cap, gathering stops and crafts refuse the result.`);
    body.append(weightLine);
    const tools = (state && state.tools) || {};
    const toolEntries = Object.entries(tools);
    if (toolEntries.length) {
      body.append(el('h3', 'bg-tree-title', 'Tools'));
      const toolList = el('div', 'bg-list');
      toolEntries.forEach(([id, tool]) => {
        const def = TOOLS[id] || { name: id, durabilityMax: Number(tool && tool.durabilityMax) || 0, icon: '🔧' };
        const cur = Number(tool && tool.durability) || 0;
        const max = Number(def.durabilityMax) || 0;
        const card = el('div', 'bg-card');
        card.append(el('div', 'bg-card-name', `${def.icon || ''} ${def.name}`));
        card.append(el('div', 'bg-card-sub', max ? `Durability: ${cur} of ${max}` : `Durability: ${cur}`));
        if (cur === 0) card.append(el('div', 'bg-locked', 'Broken. Repair for half the craft cost or remake it.'));
        else if (max && cur / max < 0.25) card.append(el('div', 'bg-warning', 'Worn. Repair it soon.'));
        if (['wooden-spear', 'bow', 'fishing-rod'].includes(id) && cur > 0) {
          card.append(button('Use', () => {
            const message = callbacks.useItem ? callbacks.useItem(id) : 'Nothing to use it with.';
            callbacks.toast(message);
            renderInventory();
            callbacks.refreshHud();
          }, 'bg-btn'));
        }
        toolList.append(card);
      });
      body.append(toolList);
      body.append(el('h3', 'bg-tree-title', 'Resources'));
    }
    const inv = (state && state.inv) || {};
    const entries = Object.entries(inv).filter(([, qty]) => Number(qty) > 0);
    if (!entries.length) {
      body.append(el('p', 'bg-empty', 'Your pack is empty. Punch a tree, pick up stones, and gather fibre.'));
      return;
    }
    const grid = el('div', 'bg-grid');
    const eatable = ['meat_raw', 'meat_cooked', 'fish_raw', 'fish_cooked', 'meat_smoked', 'crop_berry', 'food', 'stew', 'bread'];
    const drinkable = ['water', 'water_boiled'];
    const usable = ['wooden-spear', 'bow', 'fishing-rod', 'seed_berry', 'seed_wheat', 'bandage'];
    entries.forEach(([id, qty], i) => {
      const res = RESOURCES[id] || { name: id, icon: '📦' };
      const card = el('div', 'bg-card');
      card.dataset.stagger = '';
      card.append(el('div', 'bg-card-icon', res.icon));
      card.append(el('div', 'bg-card-name', res.name));
      card.append(el('div', 'bg-card-sub', `x${qty}`));
      let actionLabel = null;
      if (eatable.includes(id)) actionLabel = 'Eat';
      else if (drinkable.includes(id)) actionLabel = 'Drink';
      else if (usable.includes(id)) actionLabel = 'Use';
      if (actionLabel) {
        card.append(button(actionLabel, () => {
          const message = callbacks.useItem ? callbacks.useItem(id) : 'Nothing to use it with.';
          callbacks.toast(message);
          renderInventory();
          callbacks.refreshHud();
        }, 'bg-btn'));
      }
      grid.append(card);
      animateIn(card, i);
    });
    body.append(grid);
    const total = entries.reduce((sum, [, qty]) => sum + Number(qty), 0);
    body.append(el('p', 'bg-note', `${entries.length} item types, ${total} items carried.`));
  }

  function renderCrafting() {
    setTitle('Crafting  [C]');
    body.replaceChildren();
    const crafting = systems && systems.crafting;
    const recipes = (crafting && typeof crafting.list === 'function') ? crafting.list() : RECIPES;
    const list = el('div', 'bg-list');
    recipes.forEach((recipe, i) => {
      const check = (crafting && typeof crafting.canCraft === 'function') ? crafting.canCraft(recipe.id) : null;
      const reason = check ? (check.ok ? null : `Locked: ${check.reason}`) : lockedReason(state, recipe);
      const card = el('div', 'bg-card bg-recipe');
      card.dataset.stagger = '';
      card.append(el('div', 'bg-card-name', recipe.name));
      card.append(el('div', 'bg-card-sub', `Needs: ${formatCost(recipe.needs)}`));
      if (recipe.unlocks) card.append(el('div', 'bg-card-sub', `Unlocks: ${recipe.unlocks}`));
      card.append(el('div', 'bg-card-sub', `Time: ${recipe.timeSec || 0}s`));
      if (reason) {
        card.classList.add('is-locked');
        card.append(el('div', 'bg-locked', reason));
        const lockedBtn = button('Locked', () => {}, 'bg-btn is-disabled');
        lockedBtn.disabled = true;
        card.append(lockedBtn);
      } else {
        const craftBtn = button('Craft', () => {
          craftBtn.disabled = true;
          craftBtn.textContent = `Crafting... ${recipe.timeSec || 0}s`;
          // Crafting takes the listed time. The button shows progress
          // and the materials are only consumed when the timer ends.
          const total = (recipe.timeSec || 0) * 1000;
          const started = Date.now();
          const tick = setInterval(() => {
            const left = Math.max(0, Math.ceil((total - (Date.now() - started)) / 1000));
            craftBtn.textContent = `Crafting... ${left}s`;
          }, 250);
          setTimeout(() => {
            clearInterval(tick);
            let ok = true;
            let failReason = '';
            if (crafting && typeof crafting.craft === 'function') {
              const result = crafting.craft(recipe.id);
              ok = Boolean(result && result.ok);
              failReason = result && result.reason ? result.reason : '';
            } else {
              Object.entries(recipe.needs || {}).forEach(([id, qty]) => { state.inv[id] = Math.max(0, Number(state.inv[id] || 0) - qty); });
              if (recipe.result && recipe.result.flag) state.flags[recipe.result.flag] = true;
              else if (recipe.result && recipe.result.resource) state.inv[recipe.result.resource] = Number(state.inv[recipe.result.resource] || 0) + (recipe.result.qty || 1);
            }
            if (ok) {
              pulse(card, 'good');
              callbacks.toast(`Crafted ${recipe.name}.`);
            } else {
              callbacks.toast(`Cannot craft: ${failReason}`);
            }
            renderCrafting();
            callbacks.refreshHud();
          }, total);
        });
        card.append(craftBtn);
      }
      list.append(card);
      animateIn(card, i);
    });
    body.append(list);
  }

  // The skill tree lives in the Codex book, not in a flat panel. The flat
  // skill data model stays in data.js and the systems skill tables. This
  // renderer only hands over to the book.
  function renderSkills() {
    if (callbacks.openBook) callbacks.openBook('gathering');
  }

  function pieceLockedReason(mod) {
    if (mod.requires && treeLevel(state, mod.requires.tree) < Number(mod.requires.level || 1)) {
      return mod.unlockText || `Locked: needs ${mod.requires.tree} level ${mod.requires.level}`;
    }
    if (mod.unlockSkill) {
      const unlocked = Object.values((state && state.skills) || {}).flatMap((t) => t.unlocked || []);
      if (!unlocked.includes(mod.unlockSkill.node)) return mod.unlockText || `Locked: needs skill ${mod.unlockSkill.tree}:${mod.unlockSkill.node}`;
    }
    return null;
  }

  function renderBuild() {
    setTitle('Build Menu  [B]');
    body.replaceChildren();
    body.append(el('p', 'bg-note', 'Pick one piece, then place it on the grid. No house is bought. A hut, house, or mansion is what you assemble piece by piece.'));
    const modules = pieceModules();
    const kinds = ['all', ...BUILD_KINDS.filter((k) => modules.some((m) => m.kind === k))];
    const filterRow = el('div', 'bg-filter-row');
    kinds.forEach((kind) => {
      const label = kind === 'all' ? 'All pieces' : kind;
      filterRow.append(button(label, () => { activeKind = kind; renderBuild(); }, `bg-btn bg-chip${activeKind === kind ? ' is-active' : ''}`));
    });
    body.append(filterRow);
    body.append(el('p', 'bg-note', 'A roof or upper floor piece needs support below it, a wall, pillar, or beam within one grid cell, or it warns and collapses after a delay.'));
    const shown = modules.filter((m) => activeKind === 'all' || m.kind === activeKind);
    if (!shown.length) body.append(el('p', 'bg-empty', 'No pieces in this category yet.'));
    if (!shown.some((m) => m.id === selectedPiece)) selectedPiece = shown.length ? shown[0].id : null;
    const grid = el('div', 'bg-picker-grid');
    shown.forEach((mod, i) => {
      const locked = pieceLockedReason(mod);
      const tile = el('button', `bg-picker-tile${selectedPiece === mod.id ? ' is-selected' : ''}${locked ? ' is-locked' : ''}`);
      tile.type = 'button';
      tile.dataset.stagger = '';
      tile.append(el('span', 'bg-picker-kind', mod.kind));
      tile.append(el('span', 'bg-picker-name', mod.name));
      tile.append(el('span', 'bg-picker-cost', formatCost(mod.cost)));
      if (locked) tile.append(el('span', 'bg-picker-lock', '🔒 Locked'));
      tile.addEventListener('click', () => { selectedPiece = mod.id; renderBuild(); });
      grid.append(tile);
      animateIn(tile, i);
    });
    body.append(grid);
    const selected = modules.find((m) => m.id === selectedPiece);
    if (selected) {
      const detail = el('div', 'bg-piece-detail');
      detail.append(el('h3', 'bg-tree-title', `${selected.name}  ·  ${selected.kind}`));
      detail.append(el('div', 'bg-card-sub', `Cost: ${formatCost(selected.cost)}`));
      detail.append(el('div', 'bg-card-sub', `Build time: ${selected.timeSec || 0}s  ·  Stamina: ${selected.staminaCost ?? 10}  ·  Durability: ${selected.durability}  ·  Insulation: ${selected.insulation}`));
      detail.append(el('div', 'bg-card-sub', `Fire risk: ${selected.fireRisk}  ·  Upkeep: ${selected.upkeepPerDay}/day`));
      const merits = el('ul', 'bg-merits');
      (selected.merits || []).forEach((m) => merits.append(el('li', '', m)));
      const demerits = el('ul', 'bg-demerits');
      (selected.demerits || []).forEach((m) => demerits.append(el('li', '', m)));
      detail.append(el('div', 'bg-card-sub', 'Merits:'), merits);
      detail.append(el('div', 'bg-card-sub', 'Demerits:'), demerits);
      if (selected.kind === 'roof' || selected.kind === 'stairs') detail.append(el('div', 'bg-warning', 'Needs support below within one grid cell.'));
      const locked = pieceLockedReason(selected);
      const missing = Object.entries(selected.cost || {}).filter(([id, qty]) => !hasResource(state, id, qty));
      if (locked) {
        detail.classList.add('is-locked');
        detail.append(el('div', 'bg-locked', locked));
        const lockedBtn = button('Locked', () => {}, 'bg-btn is-disabled');
        lockedBtn.disabled = true;
        detail.append(lockedBtn);
      } else if (missing.length) {
        detail.append(el('div', 'bg-locked', `Needs ${missing.map(([id, qty]) => `${qty} ${resourceName(id)}`).join(', ')}`));
        const waitBtn = button('Place piece', () => callbacks.toast(`Gather ${missing.map(([id, qty]) => `${qty} ${resourceName(id)}`).join(', ')} first.`), 'bg-btn is-disabled');
        detail.append(waitBtn);
      } else {
        const placeBtn = button('Place piece', () => {
          placeBtn.disabled = true;
          placeBtn.textContent = `Building... ${selected.timeSec || 0}s`;
          // Placement takes the listed build time. The piece only
          // lands when the timer ends, and the button shows progress.
          const total = (selected.timeSec || 0) * 1000;
          const started = Date.now();
          const tick = setInterval(() => {
            const left = Math.max(0, Math.ceil((total - (Date.now() - started)) / 1000));
            placeBtn.textContent = `Building... ${left}s`;
          }, 250);
          setTimeout(() => {
            clearInterval(tick);
            let result = null;
            if (building && typeof building.place === 'function') {
              result = building.place(selected.id, nextGridFor(state, selected));
            } else {
              Object.entries(selected.cost || {}).forEach(([id, qty]) => { state.inv[id] = Math.max(0, Number(state.inv[id] || 0) - qty); });
              if (state.player) state.player.stamina = Math.max(0, Number(state.player.stamina || 0) - Number(selected.staminaCost || 0));
              state.buildings = [...(state.buildings || []), { id: selected.id, kind: selected.kind }];
              result = { ok: true };
            }
            if (result && result.ok) {
              pulse(detail, 'good');
              callbacks.toast(result.warning ? `Placed ${selected.name}. ${result.warning}` : `Placed ${selected.name}.`);
            } else {
              callbacks.toast(placeErrorText(result, selected.name));
            }
            renderBuild();
            callbacks.refreshHud();
          }, total);
        }, 'bg-btn bg-wide');
        detail.append(placeBtn);
      }
      body.append(detail);
    }
  }

  function renderFarm() {
    setTitle('Farm  [G]');
    body.replaceChildren();
    body.append(el('p', 'bg-note', 'Till soil near the river, plant a seed, water it daily, and harvest after it grows. Berries take 2 days, wheat 4 days.'));
    const playerApi = callbacks.player || null;
    body.append(button('Till soil here', () => {
      if (!playerApi || typeof playerApi.till !== 'function') { callbacks.toast('No player to till with.'); return; }
      const res = playerApi.till(playerApi.position.x, playerApi.position.z);
      callbacks.toast(res.ok ? `Tilled ${res.plot.id}.` : `Cannot till: ${res.reason || 'unknown reason'}.`);
      renderFarm();
      callbacks.refreshHud();
    }, 'bg-btn bg-wide'));
    const plots = (state && state.farm) || [];
    if (!plots.length) {
      body.append(el('p', 'bg-empty', 'No plots yet. Till soil to start one.'));
      return;
    }
    const list = el('div', 'bg-list');
    plots.forEach((plot) => {
      const card = el('div', 'bg-card');
      const crop = plot.crop || 'empty';
      const growth = plot.crop ? `growth ${plot.growth || 0} days, watered: ${plot.watered ? 'yes' : 'no'}` : 'tilled, nothing planted';
      card.append(el('div', 'bg-card-name', `${plot.id} · ${crop}`));
      card.append(el('div', 'bg-card-sub', growth));
      if (!plot.crop) {
        for (const seed of ['seed_berry', 'seed_wheat']) {
          const has = Number((state.inv && state.inv[seed]) || 0);
          if (has > 0) {
            card.append(button(`Plant ${seed}`, () => {
              const res = playerApi.plant(plot.id, seed);
              callbacks.toast(res.ok ? `Planted ${seed}.` : `Cannot plant: ${res.reason || 'unknown reason'}.`);
              renderFarm();
              callbacks.refreshHud();
            }, 'bg-btn'));
          }
        }
        if (!Number((state.inv && state.inv.seed_berry) || 0) && !Number((state.inv && state.inv.seed_wheat) || 0)) {
          card.append(el('div', 'bg-card-sub', 'No seeds in the pack.'));
        }
      } else {
        card.append(button('Water', () => {
          const res = playerApi.water(plot.id);
          callbacks.toast(res.ok ? 'Watered the plot.' : `Cannot water: ${res.reason || 'unknown reason'}.`);
          renderFarm();
          callbacks.refreshHud();
        }, 'bg-btn'));
        card.append(button('Harvest', () => {
          const res = playerApi.harvest(plot.id);
          callbacks.toast(res.ok ? `Harvested ${JSON.stringify(res.yielded || {})}.` : `Cannot harvest: ${res.reason || 'unknown reason'}.`);
          renderFarm();
          callbacks.refreshHud();
        }, 'bg-btn'));
      }
      list.append(card);
    });
    body.append(list);
  }

  function renderMap() {
    setTitle('Map  [M]');
    body.replaceChildren();
    const locations = LOCATIONS;
    const map = el('div', 'bg-map');
    map.setAttribute('role', 'img');
    map.setAttribute('aria-label', 'World map with named locations');
    // Simple terrain shading: a river line and a hill patch, so the
    // map is not only a flat gradient.
    const riverLine = el('div', 'bg-map-river');
    map.append(riverLine);
    const hillPatch = el('div', 'bg-map-hill');
    map.append(hillPatch);
    locations.forEach((loc) => {
      const pin = el('button', 'bg-pin', `📍 ${loc.name}`);
      pin.type = 'button';
      // Clamp inside the box so edge pins such as the Quarry never clip.
      // The pin is centred on its point, so the band leaves room for
      // half the pin width on each side.
      pin.style.left = `${Math.max(14, Math.min(84, clamp01(loc.x)))}%`;
      pin.style.top = `${Math.max(9, Math.min(91, clamp01(loc.y)))}%`;
      pin.title = loc.note || loc.name;
      pin.addEventListener('click', () => callbacks.toast(`${loc.name}: ${loc.note || ''}`));
      map.append(pin);
    });
    // Player marker. World coordinates run -128 to 128 on each axis.
    const playerPos = state.player && state.player.pos;
    if (playerPos) {
      const px = Array.isArray(playerPos) ? playerPos[0] : playerPos.x;
      const pz = Array.isArray(playerPos) ? playerPos[2] : playerPos.z;
      const you = el('div', 'bg-pin bg-pin-you', '● You');
      const youLeft = Math.max(6, Math.min(94, ((px + 128) / 256) * 100));
      const youTop = Math.max(6, Math.min(94, ((pz + 128) / 256) * 100));
      you.style.left = `${youLeft}%`;
      you.style.top = `${youTop}%`;
      // Offset the marker below the pin point so it never sits on top
      // of the Spawn Meadow label at the same coordinates. The pin is
      // centred on its point and about 28 px tall, so 34 px clears it.
      you.title = 'You are here';
      map.append(you);
    }
    body.append(map);
    // Location labels must not overlap each other. The You pass below
    // only checks the marker against labels, so a label on label
    // collision slipped through: the Quarry pill sat on the right end
    // of Spawn Meadow. Measure the real rects in the DOM and push a
    // later label down in 28 px steps until it clears every earlier
    // label. Shifting down only never re-creates an overlap above.
    {
      const labels = [...map.querySelectorAll('.bg-pin')];
      const rectsOverlap = (a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return !(ra.right <= rb.left || ra.left >= rb.right || ra.bottom <= rb.top || ra.top >= rb.bottom);
      };
      for (let i = 0; i < labels.length; i++) {
        for (let j = 0; j < i; j++) {
          let guard = 0;
          while (rectsOverlap(labels[i], labels[j]) && guard < 6) {
            const cur = parseFloat(labels[i].style.marginTop || '0') || 0;
            labels[i].style.marginTop = `${cur + 28}px`;
            guard++;
          }
        }
      }
    }
    // The marker must not overlap any label pin. A fixed offset only
    // trades one collision for another: down and right of the Forest
    // label sits Spawn Meadow. Measure the real rects in the DOM and
    // try offsets in order until one clears every label. This pass
    // runs after the map is in the document: measuring while the map
    // is still detached returns zero rects and the first offset wins
    // even when it collides.
    const you = map.querySelector('.bg-pin-you');
    if (you) {
      const pins = [...map.querySelectorAll('.bg-pin')].filter((p) => p !== you);
      const overlaps = () => {
        const yr = you.getBoundingClientRect();
        return pins.some((p) => {
          const r = p.getBoundingClientRect();
          return !(r.right <= yr.left || r.left >= yr.right || r.bottom <= yr.top || r.top >= yr.bottom);
        });
      };
      const offsets = [[0, 34], [0, 64], [20, 64], [-20, 64], [0, -44], [20, 34], [-20, 34], [40, 64], [-40, 64], [0, 96]];
      for (const [mx, my] of offsets) {
        you.style.marginLeft = `${mx}px`;
        you.style.marginTop = `${my}px`;
        if (!overlaps()) break;
      }
    }
    const legend = el('div', 'bg-list');
    locations.forEach((loc) => {
      legend.append(el('div', 'bg-card-sub', `${loc.name} — ${loc.note || ''}`));
    });
    body.append(legend);
    body.append(el('p', 'bg-note', 'The HUD minimap shows the same locations. This overlay is the full world map.'));
  }

  function renderQuests() {
    setTitle('Quest Log  [Q]');
    body.replaceChildren();
    const questsApi = systems && systems.quests;
    const liveList = (questsApi && typeof questsApi.list === 'function') ? questsApi.list() : null;
    const stateQuests = (state && state.quests) || {};
    const list = el('div', 'bg-list');
    QUESTS.forEach((quest, i) => {
      const live = liveList ? liveList.find((q) => q.id === quest.id) : null;
      const saved = stateQuests[quest.id];
      const done = live ? live.done : Boolean(saved && saved.done);
      const stage = live ? live.stage : (saved ? saved.stage || 0 : 0);
      const card = el('div', 'bg-card');
      card.dataset.stagger = '';
      card.append(el('div', 'bg-card-name', quest.title));
      (quest.steps || []).forEach((step) => card.append(el('div', 'bg-card-sub', `• ${step.text}`)));
      card.append(el('div', 'bg-card-sub', `Reward: ${quest.reward || ''}`));
      card.append(el('div', done ? 'bg-unlocked' : 'bg-card-sub', done ? 'Done' : `Stage ${stage} of ${quest.steps.length}`));
      list.append(card);
      animateIn(card, i);
    });
    body.append(list);
  }

  function renderPause() {
    setTitle('Paused  [Esc]');
    body.replaceChildren();
    const list = el('div', 'bg-list');
    list.append(button('Resume', () => callbacks.close(), 'bg-btn bg-wide'));
    list.append(button('Save game', () => {
      let saved = false;
      if (systems && typeof systems.save === 'function') {
        try { systems.save(); saved = true; } catch (_e) { saved = false; }
      } else if (typeof localStorage !== 'undefined') {
        try { localStorage.setItem('builder-game-save-v1', JSON.stringify({ version: 1, seed: state.seed, state })); saved = true; } catch (_e) { saved = false; }
      }
      callbacks.toast(saved ? 'Game saved.' : 'Save failed.');
    }, 'bg-btn bg-wide'));
    list.append(button('Settings', () => show('settings'), 'bg-btn bg-wide'));
    list.append(button('Quit to loading screen', () => { callbacks.close(); callbacks.showLoading('Builder-game'); }, 'bg-btn bg-wide'));
    body.append(list);
    body.append(el('p', 'bg-note', 'Progress saves to localStorage. Nothing is uploaded.'));
  }

  function renderSettings() {
    setTitle('Settings');
    body.replaceChildren();
    const saved = (() => {
      try { return JSON.parse(localStorage.getItem('builder-game-settings') || '{}'); } catch (_e) { return {}; }
    })();
    const settings = { quality: saved.quality || 'high', adaptive: saved.adaptive !== false, ...(systems && systems.settings ? systems.settings : {}) };
    const list = el('div', 'bg-list');
    const qualityRow = el('label', 'bg-setting', 'Quality');
    const quality = el('select', 'bg-select');
    ['low', 'medium', 'high'].forEach((q) => {
      const opt = el('option', '', q);
      opt.value = q;
      if (q === settings.quality) opt.selected = true;
      quality.append(opt);
    });
    quality.addEventListener('change', () => applySettings({ quality: quality.value }));
    qualityRow.append(quality);
    list.append(qualityRow);
    // No volume slider. The game has no audio, and a slider that
    // nothing reads would fake a feature that does not exist.
    const adaptiveRow = el('label', 'bg-setting', 'Adaptive resolution');
    const adaptive = el('input', 'bg-check');
    adaptive.type = 'checkbox';
    adaptive.checked = Boolean(settings.adaptive);
    adaptive.addEventListener('change', () => applySettings({ adaptive: adaptive.checked }));
    adaptiveRow.append(adaptive);
    list.append(adaptiveRow);
    body.append(list);
    body.append(el('p', 'bg-note', 'Adaptive resolution drops render resolution before framerate dies. Settings save on this device.'));

    function applySettings(patch) {
      const next = { ...settings, ...patch };
      Object.assign(settings, patch);
      try { localStorage.setItem('builder-game-settings', JSON.stringify(next)); } catch (_e) { /* storage may be unavailable */ }
      if (systems && systems.settings && typeof systems.settings.apply === 'function') systems.settings.apply(next);
      callbacks.toast('Settings saved.');
    }
  }

  const renderers = {
    inventory: renderInventory,
    crafting: renderCrafting,
    skills: renderSkills,
    build: renderBuild,
    farm: renderFarm,
    map: renderMap,
    quests: renderQuests,
    pause: renderPause,
    settings: renderSettings,
  };

  function show(screen) {
    if (!renderers[screen]) return false;
    if (screen === 'skills' && callbacks.openBook) {
      hide();
      callbacks.openBook('gathering');
      return true;
    }
    current = screen;
    overlay.classList.add('is-open');
    document.body.classList.add('bg-panel-open');
    renderers[screen]();
    animatePanel(panel);
    staggerChildren(body);
    return true;
  }

  function hide() {
    current = null;
    overlay.classList.remove('is-open');
    document.body.classList.remove('bg-panel-open');
  }

  function refresh() {
    if (current && renderers[current]) renderers[current]();
  }

  return { element: overlay, show, hide, refresh, get current() { return current; } };
}
