// GameState. The one shared mutable state object. Lanes read and write
// state only through this module, the event bus, and the resource registry.
// The canonical shape and save format live in src/systems: defaultState
// and ensureState define the shape, save version 2 is the format. This
// module delegates to them so core and systems never hold two states.
import { defaultState, ensureState } from '../systems/state.js'
import { SAVE_KEY as SYSTEMS_SAVE_KEY, SAVE_VERSION as SYSTEMS_SAVE_VERSION } from '../systems/save.js'

export const SAVE_KEY = SYSTEMS_SAVE_KEY
export const SAVE_VERSION = SYSTEMS_SAVE_VERSION
export const DEFAULT_SEED = 1337

export function createGameState(seed = DEFAULT_SEED) {
  return defaultState(seed)
}

function readPayload() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object') return null
    if (data.version !== SAVE_VERSION && data.version !== 1) return null
    const saved = data.state || data
    if (!saved || typeof saved !== 'object' || typeof saved.seed !== 'number') return null
    return saved
  } catch {
    return null
  }
}

// Saves to localStorage in the systems save version 2 payload shape.
// Returns true on success, false when storage is unavailable or throws.
export function saveGame(state) {
  try {
    const payload = JSON.stringify({ version: SAVE_VERSION, savedAt: Date.now(), seed: state.seed, state })
    localStorage.setItem(SAVE_KEY, payload)
    return true
  } catch {
    return false
  }
}

// Loads from localStorage. Returns the normalized state, or null when
// there is no save, the save is corrupt, or storage is unavailable.
export function loadGame() {
  const saved = readPayload()
  if (!saved) return null
  return ensureState(saved)
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY)
    return true
  } catch {
    return false
  }
}

export function hasSave() {
  return loadGame() !== null
}
