// GameState. The one shared mutable state object. Lanes read and write
// state only through this module, the event bus, and the resource registry.
// GameState: { seed, timeOfDay, day, weather, player, inv, skills, quests,
//   buildings, flags }.
import { createInventory } from './resources.js'

export const SAVE_KEY = 'builder-game-save-v1'
export const SAVE_VERSION = 1
export const DEFAULT_SEED = 1337

export function createGameState(seed = DEFAULT_SEED) {
  return {
    version: SAVE_VERSION,
    seed,
    timeOfDay: 8,
    day: 1,
    weather: 'clear',
    player: {
      pos: [0, 0, 0],
      stamina: 100,
      hunger: 100,
      thirst: 100,
      warmth: 100,
      health: 100,
    },
    inv: createInventory(),
    skills: {
      gathering: { xp: 0, level: 0, unlocked: [] },
      crafting: { xp: 0, level: 0, unlocked: [] },
      building: { xp: 0, level: 0, unlocked: [] },
    },
    quests: {},
    buildings: [],
    flags: {
      hasFire: false,
      hasAxe: false,
    },
  }
}

function isValidSave(data) {
  return (
    data &&
    typeof data === 'object' &&
    data.version === SAVE_VERSION &&
    typeof data.seed === 'number' &&
    data.player &&
    typeof data.player === 'object' &&
    data.inv &&
    typeof data.inv === 'object' &&
    data.skills &&
    typeof data.skills === 'object' &&
    Array.isArray(data.buildings)
  )
}

// Saves to localStorage. Returns true on success, false when storage is
// unavailable or the write throws.
export function saveGame(state) {
  try {
    const payload = JSON.stringify({ ...state, savedAt: Date.now() })
    localStorage.setItem(SAVE_KEY, payload)
    return true
  } catch {
    return false
  }
}

// Loads from localStorage. Returns the saved state, or null when there is
// no save, the save is corrupt, or storage is unavailable.
export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!isValidSave(data)) return null
    const state = createGameState(data.seed)
    return { ...state, ...data, inv: { ...state.inv, ...data.inv } }
  } catch {
    return null
  }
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
