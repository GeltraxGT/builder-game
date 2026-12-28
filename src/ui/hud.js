// HUD: survival bars, hotbar, clock, weather, day counter, quest tracker.
// Reads GameState only. It never writes state except through systems callbacks.
import { LOCATIONS, QUESTS, TOOLS, clamp01, resourceIcon, resourceName, seasonLabel, treeLevel } from './data.js';
import { pulse } from './motion.js';

const BARS = [
  { key: 'hunger', label: 'Hunger', icon: '🍖' },
  { key: 'thirst', label: 'Thirst', icon: '💧' },
  { key: 'warmth', label: 'Warmth', icon: '🔥' },
  { key: 'health', label: 'Health', icon: '❤️' },
  { key: 'stamina', label: 'Stamina', icon: '⚡' },
  { key: 'sleep', label: 'Sleep', icon: '😴' },
];

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function formatTime(timeOfDay) {
  const t = Number(timeOfDay);
  if (Number.isNaN(t)) return '--:--';
  const hours = Math.floor(((t % 24) + 24) % 24);
  const minutes = Math.floor((((t % 24) + 24) % 24 - hours) * 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function timeLabel(timeOfDay) {
  const h = Number(timeOfDay);
  if (Number.isNaN(h)) return 'Day';
  if (h < 5) return 'Night';
  if (h < 8) return 'Dawn';
  if (h < 12) return 'Morning';
  if (h < 17) return 'Afternoon';
  if (h < 20) return 'Evening';
  return 'Night';
}

function questProgress(questId, state) {
  const inv = (state && state.inv) || {};
  const flags = (state && state.flags) || {};
  const buildings = (state && state.buildings) || [];
  const kindCount = (kind) => buildings.filter((b) => b && b.pieceId && b.pieceId.indexOf(kind) === 0).length;
  const counts = {
    'first-wood': [inv.wood || 0, 1, 'wood'],
    'gather-fibre': [inv.fibre || 0, 3, 'fibre'],
    'pick-stone': [inv.stone || 0, 1, 'stone'],
    'chop-wood': [flags.woodChopped || 0, 10, 'wood chopped'],
    'hunt-first': [flags.animalsHunted || 0, 1, 'hunted'],
    'hunt-dangerous': [flags.dangerousHunted || 0, 1, 'hunted'],
    'catch-fish': [flags.fishCaught || 0, 1, 'fish caught'],
    'plant-crop': [flags.cropsPlanted || 0, 1, 'planted'],
    'build-lean-to': [kindCount('wall') + kindCount('roof'), 5, 'pieces'],
    'build-hut': [kindCount('wall') + kindCount('roof') + kindCount('door'), 6, 'pieces'],
    'build-timber-house': [buildings.length, 15, 'pieces'],
    'build-mansion': [buildings.length, 80, 'pieces'],
  };
  const c = counts[questId];
  if (!c) return null;
  return `${Math.min(c[0], c[1])} of ${c[1]} ${c[2]}`;
}

export function createHud(root, state, onHotbarSelect, onBookOpen, onAction, weightFn, nearCarcassFn, carcassInfoFn) {
  const hud = el('div', 'bg-hud');
  hud.setAttribute('aria-label', 'Heads up display');

  const barsBox = el('div', 'bg-bars');
  const barEls = {};
  for (const bar of BARS) {
    const row = el('div', 'bg-bar-row');
    row.append(el('span', 'bg-bar-icon', bar.icon));
    row.append(el('span', 'bg-bar-label', bar.label));
    const track = el('div', `bg-bar-track bg-bar-${bar.key}`);
    const fill = el('div', 'bg-bar-fill');
    const value = el('span', 'bg-bar-value', '100');
    track.append(fill, value);
    row.append(track);
    barsBox.append(row);
    barEls[bar.key] = { fill, value, row };
  }
  hud.append(barsBox);

  const clockBox = el('div', 'bg-clock');
  const dayEl = el('div', 'bg-day', 'Day 1');
  const seasonEl = el('div', 'bg-season', '🌱 Spring');
  const timeEl = el('div', 'bg-time', '--:--');
  const phaseEl = el('div', 'bg-phase', 'Day');
  const weatherEl = el('div', 'bg-weather', '☀️ Clear');
  const weightEl = el('div', 'bg-weight', 'Weight 0 / 60');
  const forecastEl = el('div', 'bg-forecast', 'Forecast: reach Survival 3');
  clockBox.append(dayEl, seasonEl, timeEl, phaseEl, weatherEl, weightEl, forecastEl);
  hud.append(clockBox);

  const questBox = el('div', 'bg-quest-tracker');
  questBox.append(el('div', 'bg-quest-title', 'Quest'));
  const questText = el('div', 'bg-quest-text', 'No active quest yet.');
  questBox.append(questText);
  hud.append(questBox);

  const minimap = el('button', 'bg-minimap', '');
  minimap.type = 'button';
  minimap.setAttribute('aria-label', 'Minimap, open the world map');
  const northEl = el('span', 'bg-minimap-north', 'N ↑');
  minimap.append(northEl);
  LOCATIONS.forEach((loc) => {
    const dot = el('span', 'bg-minimap-dot');
    dot.style.left = `${clamp01(loc.x)}%`;
    dot.style.top = `${clamp01(loc.y)}%`;
    dot.title = loc.name;
    minimap.append(dot);
  });
  const playerDot = el('span', 'bg-minimap-you');
  playerDot.title = 'You';
  minimap.append(playerDot);
  minimap.addEventListener('click', () => onHotbarSelect(-1));
  hud.append(minimap);
  const minimapLegend = el('div', 'bg-minimap-legend', '● You  •  N up');
  hud.append(minimapLegend);

  const journalBtn = el('button', 'bg-journal-btn', '📖 Journal [J]');
  journalBtn.type = 'button';
  journalBtn.setAttribute('aria-label', 'Open the codex journal');
  journalBtn.addEventListener('click', () => { if (typeof onBookOpen === 'function') onBookOpen(); });
  hud.append(journalBtn);

  // Action buttons. These are the only way to attack, fish, and farm
  // without a keyboard, so they call the same player actions as the
  // hotbar and the keys. Attack uses the equipped spear or bow.
  const actionRow = el('div', 'bg-action-row');
  const actionDefs = [
    { id: 'attack', label: '⚔️ Attack [F]' },
    { id: 'butcher', label: '🥩 Butcher [E]' },
    { id: 'fish', label: '🎣 Fish' },
    { id: 'farm', label: '🌾 Farm [G]' },
    { id: 'water', label: '💧 Water' },
    { id: 'rubfire', label: '🔥 Rub Fire' },
  ];
  const actionBtns = {};
  for (const def of actionDefs) {
    const btn = el('button', 'bg-action-btn', def.label);
    btn.type = 'button';
    btn.setAttribute('aria-label', def.label);
    btn.addEventListener('click', () => { if (typeof onAction === 'function') onAction(def.id); });
    actionRow.append(btn);
    actionBtns[def.id] = btn;
  }
  hud.append(actionRow);

  const hotbar = el('div', 'bg-hotbar');
  hotbar.setAttribute('role', 'toolbar');
  hotbar.setAttribute('aria-label', 'Hotbar');
  const slotEls = [];
  for (let i = 0; i < 9; i += 1) {
    const slot = el('button', 'bg-slot');
    slot.type = 'button';
    slot.dataset.slot = String(i);
    slot.setAttribute('aria-label', `Hotbar slot ${i + 1}`);
    slot.append(el('span', 'bg-slot-key', String(i + 1)));
    slot.append(el('span', 'bg-slot-icon', '·'));
    slot.append(el('span', 'bg-slot-count', ''));
    const durTrack = el('div', 'bg-slot-durability');
    const durFill = el('div', 'bg-slot-durability-fill');
    durTrack.append(durFill);
    slot.append(durTrack);
    slot.addEventListener('click', () => onHotbarSelect(i));
    hotbar.append(slot);
    slotEls.push(slot);
  }
  hud.append(hotbar);

  const levelup = el('div', 'bg-levelup');
  levelup.setAttribute('aria-live', 'polite');
  hud.append(levelup);
  let levelupTimer = null;
  function showLevelUp(treeName, level, unlocks) {
    levelup.textContent = `🎉 ${treeName} reached level ${level}!${unlocks ? ` Unlocked: ${unlocks}` : ''}`;
    levelup.classList.add('is-visible');
    pulse(levelup, 'good');
    if (levelupTimer) clearTimeout(levelupTimer);
    levelupTimer = setTimeout(() => levelup.classList.remove('is-visible'), 4000);
  }

  const toast = el('div', 'bg-toast');
  toast.setAttribute('aria-live', 'polite');
  hud.append(toast);

  // Carcass pointer. Shown when a carcass lies outside butcher range
  // but close enough to walk to, so a long-range kill stays findable.
  const carcassPointer = el('div', 'bg-carcass-pointer');
  carcassPointer.setAttribute('aria-live', 'polite');
  hud.append(carcassPointer);
  let toastTimer = null;
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
  }

  const prev = {};
  function update() {
    const player = (state && state.player) || {};
    // The Butcher button only exists when a carcass is in range, so
    // the player sees the action exactly when it can be used.
    if (actionBtns.butcher) {
      let near = false;
      if (typeof nearCarcassFn === 'function') {
        try { near = !!nearCarcassFn(); } catch (_e) { near = false; }
      }
      actionBtns.butcher.style.display = near ? '' : 'none';
    }
    // Carcass pointer. A kill outside butcher range shows its species
    // and distance until the player walks within range, when the
    // Butcher button takes over. Beyond 20 m the pointer hides: the
    // carcass is a later trip, not a prompt.
    if (carcassPointer) {
      let info = null;
      if (typeof carcassInfoFn === 'function') {
        try { info = carcassInfoFn(); } catch (_e) { info = null; }
      }
      const show = !!(info && !info.inRange && info.dist <= 20);
      carcassPointer.textContent = show
        ? `🥩 ${info.species} carcass ${info.dist.toFixed(1)} m away — walk closer to butcher`
        : '';
      carcassPointer.classList.toggle('is-visible', show);
    }
    for (const bar of BARS) {
      const value = clamp01(player[bar.key] ?? 100);
      const parts = barEls[bar.key];
      parts.fill.style.width = `${value}%`;
      parts.value.textContent = String(Math.round(value));
      parts.fill.dataset.level = value < 25 ? 'low' : value < 55 ? 'mid' : 'high';
      parts.row.classList.toggle('is-low', value < 25);
      if (prev[bar.key] !== undefined && prev[bar.key] - value >= 15) pulse(parts.row, 'bad');
      prev[bar.key] = value;
    }
    dayEl.textContent = `Day ${state && state.day ? state.day : 1}`;
    seasonEl.textContent = seasonLabel(state ? state.day : 1, state ? state.season : undefined);
    timeEl.textContent = formatTime(state ? state.timeOfDay : 0);
    phaseEl.textContent = timeLabel(state ? state.timeOfDay : 0);
    const weather = (state && state.weather) || 'clear';
    const hour = Number(state ? state.timeOfDay : 12);
    const night = hour >= 20 || hour < 6;
    const weatherMap = { clear: night ? '🌙 Clear' : '☀️ Clear', rain: '🌧️ Rain', storm: '⛈️ Storm', snow: '❄️ Snow', fog: '🌫️ Fog', cloudy: '☁️ Cloudy' };
    weatherEl.textContent = weatherMap[weather] || `🌤️ ${weather}`;
    if (typeof weightFn === 'function') {
      try {
        const w = weightFn();
        const over = w > 60;
        weightEl.textContent = over
          ? `Weight ${w.toFixed(1)} / 60 ⚠ Over cap`
          : `Weight ${w.toFixed(1)} / 60`;
        weightEl.classList.toggle('is-over', over);
      } catch (_e) { /* weight display is best effort */ }
    }
    if (treeLevel(state, 'survival') >= 3) {
      forecastEl.textContent = `Forecast: ${state && state.forecast ? state.forecast : 'not yet known'}`;
      forecastEl.style.display = '';
    } else {
      // A locked feature stays hidden instead of occupying the clock.
      forecastEl.textContent = '';
      forecastEl.style.display = 'none';
    }

    const quests = (state && state.quests) || {};
    const active = Object.entries(quests).find(([, q]) => q && !q.done);
    const activeQuest = active ? QUESTS.find((q) => q.id === active[0]) : null;
    if (activeQuest) {
      // Real progress counts, not the stage number. Chop 10 Wood reads
      // as wood chopped so far, and a build quest reads as pieces so far.
      const progress = questProgress(activeQuest.id, state);
      questText.textContent = progress
        ? `${activeQuest.title} (${progress})`
        : `${activeQuest.title} (${active[1].stage || 0} of ${activeQuest.steps.length})`;
    } else {
      questText.textContent = active ? active[0] : 'No active quest yet.';
    }

    // Player marker on the minimap. World coordinates run -128 to 128.
    const playerPos = state.player && state.player.pos;
    if (playerPos) {
      const px = Array.isArray(playerPos) ? playerPos[0] : playerPos.x;
      const pz = Array.isArray(playerPos) ? playerPos[2] : playerPos.z;
      playerDot.style.left = `${Math.max(4, Math.min(96, ((px + 128) / 256) * 100))}%`;
      playerDot.style.top = `${Math.max(4, Math.min(96, ((pz + 128) / 256) * 100))}%`;
    }

    // Tools first, then resources. A tool slot shows its durability bar.
    const tools = (state && state.tools) || {};
    const toolItems = Object.entries(tools).map(([id, tool]) => ({ id, qty: Number(tool && tool.durability) || 0, tool: TOOLS[id] || { name: id, durabilityMax: Number(tool && tool.durabilityMax) || 0 } }));
    const inv = (state && state.inv) || {};
    const resourceItems = Object.entries(inv).filter(([, qty]) => Number(qty) > 0).map(([id, qty]) => ({ id, qty: Number(qty), tool: null }));
    const items = [...toolItems, ...resourceItems].slice(0, 9);
    slotEls.forEach((slot, i) => {
      const item = items[i];
      const icon = slot.querySelector('.bg-slot-icon');
      const count = slot.querySelector('.bg-slot-count');
      const durFill = slot.querySelector('.bg-slot-durability-fill');
      const durTrack = slot.querySelector('.bg-slot-durability');
      if (item) {
        icon.textContent = item.tool ? (item.tool.icon || '🔧') : resourceIcon(item.id);
        if (item.tool) {
          const max = Number(item.tool.durabilityMax) || 0;
          const cur = Number(item.qty) || 0;
          count.textContent = max ? `${cur}/${max}` : String(cur);
          slot.title = `${item.tool.name}: ${cur}${max ? ` of ${max}` : ''} durability${cur === 0 ? ' (broken)' : ''}`;
          durTrack.style.display = 'block';
          durFill.style.width = max ? `${Math.max(0, Math.min(100, (cur / max) * 100))}%` : '0%';
          durFill.dataset.level = max && cur / max < 0.25 ? 'low' : 'high';
          slot.classList.toggle('is-broken', cur === 0);
        } else {
          count.textContent = String(item.qty);
          slot.title = `${resourceName(item.id)} x${item.qty}`;
          durTrack.style.display = 'none';
          slot.classList.toggle('is-broken', false);
        }
        slot.classList.toggle('is-filled', true);
      } else {
        icon.textContent = '·';
        count.textContent = '';
        slot.title = 'Empty slot';
        durTrack.style.display = 'none';
        slot.classList.toggle('is-filled', false);
        slot.classList.toggle('is-broken', false);
      }
      slot.classList.toggle('is-selected', i === 0);
    });
  }

  root.append(hud);
  update();
  return { element: hud, update, showToast, showLevelUp };
}
