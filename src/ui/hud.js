// HUD: survival bars, hotbar, clock, weather, day counter, quest tracker.
// Reads GameState only. It never writes state except through systems callbacks.
import { LOCATIONS, QUESTS, clamp01, resourceIcon, resourceName } from './data.js';
import { pulse } from './motion.js';

const BARS = [
  { key: 'health', label: 'Health', icon: '❤️' },
  { key: 'hunger', label: 'Hunger', icon: '🍖' },
  { key: 'thirst', label: 'Thirst', icon: '💧' },
  { key: 'warmth', label: 'Warmth', icon: '🔥' },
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

export function createHud(root, state, onHotbarSelect, onBookOpen) {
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
  const timeEl = el('div', 'bg-time', '--:--');
  const phaseEl = el('div', 'bg-phase', 'Day');
  const weatherEl = el('div', 'bg-weather', '☀️ Clear');
  clockBox.append(dayEl, timeEl, phaseEl, weatherEl);
  hud.append(clockBox);

  const questBox = el('div', 'bg-quest-tracker');
  questBox.append(el('div', 'bg-quest-title', 'Quest'));
  const questText = el('div', 'bg-quest-text', 'No active quest yet.');
  questBox.append(questText);
  hud.append(questBox);

  const minimap = el('button', 'bg-minimap', 'Map [M]');
  minimap.type = 'button';
  minimap.setAttribute('aria-label', 'Minimap, open the world map');
  LOCATIONS.forEach((loc) => {
    const dot = el('span', 'bg-minimap-dot');
    dot.style.left = `${clamp01(loc.x)}%`;
    dot.style.top = `${clamp01(loc.y)}%`;
    dot.title = loc.name;
    minimap.append(dot);
  });
  minimap.addEventListener('click', () => onHotbarSelect(-1));
  hud.append(minimap);

  const journalBtn = el('button', 'bg-journal-btn', '📖 Journal [J]');
  journalBtn.type = 'button';
  journalBtn.setAttribute('aria-label', 'Open the codex journal');
  journalBtn.addEventListener('click', () => { if (typeof onBookOpen === 'function') onBookOpen(); });
  hud.append(journalBtn);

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
    slot.addEventListener('click', () => onHotbarSelect(i));
    hotbar.append(slot);
    slotEls.push(slot);
  }
  hud.append(hotbar);

  const toast = el('div', 'bg-toast');
  toast.setAttribute('aria-live', 'polite');
  hud.append(toast);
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
    timeEl.textContent = formatTime(state ? state.timeOfDay : 0);
    phaseEl.textContent = timeLabel(state ? state.timeOfDay : 0);
    const weather = (state && state.weather) || 'clear';
    const weatherMap = { clear: '☀️ Clear', rain: '🌧️ Rain', storm: '⛈️ Storm', snow: '❄️ Snow', fog: '🌫️ Fog', cloudy: '☁️ Cloudy' };
    weatherEl.textContent = weatherMap[weather] || `🌤️ ${weather}`;

    const quests = (state && state.quests) || {};
    const active = Object.entries(quests).find(([, q]) => q && !q.done);
    const activeQuest = active ? QUESTS.find((q) => q.id === active[0]) : null;
    questText.textContent = activeQuest ? activeQuest.title : (active ? active[0] : 'No active quest yet.');

    const inv = (state && state.inv) || {};
    const items = Object.entries(inv).filter(([, qty]) => Number(qty) > 0).slice(0, 9);
    slotEls.forEach((slot, i) => {
      const item = items[i];
      const icon = slot.querySelector('.bg-slot-icon');
      const count = slot.querySelector('.bg-slot-count');
      if (item) {
        icon.textContent = resourceIcon(item[0]);
        count.textContent = String(item[1]);
        slot.title = `${resourceName(item[0])} x${item[1]}`;
        slot.classList.toggle('is-filled', true);
      } else {
        icon.textContent = '·';
        count.textContent = '';
        slot.title = 'Empty slot';
        slot.classList.toggle('is-filled', false);
      }
      slot.classList.toggle('is-selected', i === 0);
    });
  }

  root.append(hud);
  update();
  return { element: hud, update, showToast };
}
