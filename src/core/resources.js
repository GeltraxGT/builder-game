// Resource registry. The one place resource ids, names, and limits live.
// Resource: { id, name, icon, weight, stackMax }.
// Icons are plain text symbols for now. The UI lane replaces them with art.
export const RESOURCES = [
  { id: 'wood', name: 'Wood', icon: '≡', weight: 1.0, stackMax: 999 },
  { id: 'stone', name: 'Stone', icon: '◆', weight: 2.0, stackMax: 999 },
  { id: 'fibre', name: 'Fibre', icon: '≋', weight: 0.1, stackMax: 999 },
  { id: 'leaf', name: 'Leaf', icon: '❧', weight: 0.1, stackMax: 999 },
  { id: 'food', name: 'Food', icon: '●', weight: 0.5, stackMax: 999 },
  { id: 'water', name: 'Water', icon: '≈', weight: 1.0, stackMax: 999 },
  { id: 'clay', name: 'Clay', icon: '▣', weight: 1.5, stackMax: 999 },
  { id: 'iron', name: 'Iron', icon: '⬢', weight: 3.0, stackMax: 999 },
  { id: 'rope', name: 'Rope', icon: '∿', weight: 0.3, stackMax: 999 },
  { id: 'plank', name: 'Plank', icon: '▬', weight: 1.2, stackMax: 999 },
  { id: 'thatch', name: 'Thatch', icon: '≣', weight: 0.4, stackMax: 999 },
  { id: 'glass', name: 'Glass', icon: '◇', weight: 0.8, stackMax: 999 },
]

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
