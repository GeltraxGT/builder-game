// Save and load. Serializes the whole GameState as JSON under the key
// builder-game-save-v1. The payload carries a version and the seed so a
// load can be checked before it replaces live state. Version 2 is the
// survival-first shape: per-tree XP and levels, no generic skill
// points, sleep, tools, farm, and spoilage. Version 1 payloads still
// load and are normalized to the version 2 shape on load.
import { ensureState } from './state.js';

// Storage is injected so node tests can pass an in-memory store. It
// defaults to globalThis.localStorage when present, else an in-memory
// fallback that lives only for this session.
export const SAVE_KEY = 'builder-game-save-v1';
export const SAVE_VERSION = 2;

function memoryStorage() {
  const store = {};
  return {
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, value) => { store[key] = String(value); },
    removeItem: (key) => { delete store[key]; },
  };
}

export function resolveStorage(provided) {
  if (provided) return provided;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
  return memoryStorage();
}

export function createSaveLoad(state, emit, storage) {
  const store = resolveStorage(storage);

  // Serialize the live state. Returns the JSON string written.
  function save() {
    const payload = { version: SAVE_VERSION, savedAt: Date.now(), seed: state.seed, state };
    const json = JSON.stringify(payload);
    store.setItem(SAVE_KEY, json);
    emit('save', { seed: state.seed, bytes: json.length });
    return json;
  }

  // Read the saved payload without touching live state. Returns the
  // parsed payload or null when nothing valid is stored.
  function read() {
    const json = store.getItem(SAVE_KEY);
    if (!json) return null;
    let payload;
    try {
      payload = JSON.parse(json);
    } catch (err) {
      return null;
    }
    if (!payload || (payload.version !== SAVE_VERSION && payload.version !== 1) || !payload.state) return null;
    return payload;
  }

  // Load the saved state into the live state object in place, so every
  // system holding the same state reference sees the restored values.
  // Returns { ok, reason, seed }. Fails cleanly when nothing is stored.
  function load() {
    const payload = read();
    if (!payload) return { ok: false, reason: 'no save found', seed: null };
    const saved = payload.state;
    for (const key of Object.keys(state)) delete state[key];
    for (const key of Object.keys(saved)) state[key] = saved[key];
    ensureState(state);
    emit('load', { seed: state.seed });
    return { ok: true, reason: null, seed: state.seed };
  }

  function clear() {
    store.removeItem(SAVE_KEY);
    emit('save:clear', {});
  }

  return { save, read, load, clear, key: SAVE_KEY };
}
