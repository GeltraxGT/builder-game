// Resource registry. Canonical home is src/systems/resources.js, which
// holds the full resource list with stack limits and spoilage. This module
// re-exports that table as the array shape the scaffold lane defined, so
// core and systems never drift into two registries again.
import { RESOURCES as SYSTEM_RESOURCES } from '../systems/resources.js'

export const RESOURCES = Object.values(SYSTEM_RESOURCES)

export const RESOURCE_IDS = RESOURCES.map((r) => r.id)

const BY_ID = new Map(RESOURCES.map((r) => [r.id, r]))

export function getResource(id) {
  return BY_ID.get(id) || null
}

export function isResourceId(id) {
  return BY_ID.has(id)
}

// An empty inventory: every known id present at zero, so lookups never
// need a missing-key check.
export function createInventory() {
  const inv = {}
  for (const r of RESOURCES) inv[r.id] = 0
  return inv
}

// Adds qty, clamped to stackMax. Returns the amount actually added.
export function addToInventory(inv, id, qty) {
  const res = getResource(id)
  if (!res || qty <= 0) return 0
  const room = res.stackMax - (inv[id] || 0)
  const added = Math.min(room, qty)
  inv[id] = (inv[id] || 0) + added
  return added
}

// Removes qty if the inventory holds enough. Returns true on success.
export function removeFromInventory(inv, id, qty) {
  if (!isResourceId(id) || qty <= 0) return false
  if ((inv[id] || 0) < qty) return false
  inv[id] -= qty
  return true
}

export function hasResources(inv, needs) {
  return Object.entries(needs).every(([id, qty]) => (inv[id] || 0) >= qty)
}

export function inventoryWeight(inv) {
  let total = 0
  for (const r of RESOURCES) total += (inv[r.id] || 0) * r.weight
  return total
}
