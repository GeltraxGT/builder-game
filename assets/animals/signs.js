// Tracking signs for hunting (Stage 2b). Pure data and query logic.
// No renderer import here, so Lane 2 (player and animals) and Lane 1 (world)
// can import this from a plain Node test as well as from the game.
// Import path from src/animals/ or src/player/:
//   import { createSignRegistry, getSignsNear } from '../../assets/animals/signs.js'
// Signs are small meshes or decals laid where an animal walked, grazed, or
// dropped dung. Each sign fades over time and is pruned after its TTL.
// Coordinates are world metres on the ground plane (x, z). y is terrain height
// at placement time and is the renderer's job, not this module's.

// Sign kinds. mesh is the Sculta GLB under assets/sculta/<kind>/, scale is a
// uniform multiplier the renderer applies to that GLB.
export const SIGN_TYPES = {
  footprint: {
    label: 'Footprints',
    mesh: 'assets/sculta/footprint/footprint.glb',
    scale: 1.0,
    ttlMs: 120000,
    hint: 'Fresh tracks. The animal passed this way recently.',
  },
  droppings: {
    label: 'Droppings',
    mesh: 'assets/sculta/droppings/droppings.glb',
    scale: 1.0,
    ttlMs: 300000,
    hint: 'Dung. An animal feeds or rests nearby.',
  },
  trampled_grass: {
    label: 'Trampled grass',
    mesh: 'assets/sculta/trampled-grass/trampled-grass.glb',
    scale: 1.0,
    ttlMs: 180000,
    hint: 'Flattened grass. Something grazed or bedded down here.',
  },
};

// Where each species spawns, per PLAN.md. Hill species arrive later in the
// progression, so hill signs only appear once boar and wolf are enabled.
export const SPAWN_AREAS = {
  forest: { species: ['deer', 'rabbit'], note: 'Deer and rabbits live here.' },
  clearing: { species: ['deer', 'rabbit'], note: 'Deer and rabbits graze here.' },
  meadow: { species: ['chicken'], note: 'Chickens peck around the meadow.' },
  hill: { species: ['boar', 'wolf'], note: 'Boar and wolf arrive later. Dangerous.' },
};

export function spawnAreasForSpecies(species) {
  return Object.entries(SPAWN_AREAS)
    .filter(([, area]) => area.species.includes(species))
    .map(([name]) => name);
}

export function speciesForArea(area) {
  return SPAWN_AREAS[area] ? [...SPAWN_AREAS[area].species] : [];
}

let nextId = 1;

// A sign: { id, type, species, x, z, heading, createdAt, ttlMs }.
// heading is radians around Y. createdAt and nowMs are ms timestamps.
export function createSignRegistry() {
  const signs = new Map();
  return {
    addSign({ type, species, x, z, heading = 0, createdAt = Date.now(), ttlMs }) {
      if (!SIGN_TYPES[type]) throw new Error('unknown sign type: ' + type);
      const sign = {
        id: nextId++,
        type,
        species,
        x,
        z,
        heading,
        createdAt,
        ttlMs: ttlMs ?? SIGN_TYPES[type].ttlMs,
      };
      signs.set(sign.id, sign);
      return sign;
    },
    removeSign(id) {
      return signs.delete(id);
    },
    // Drop every sign older than its TTL at nowMs. Returns the pruned count.
    prune(nowMs = Date.now()) {
      let n = 0;
      for (const sign of signs.values()) {
        if (nowMs - sign.createdAt >= sign.ttlMs) {
          signs.delete(sign.id);
          n++;
        }
      }
      return n;
    },
    count() {
      return signs.size;
    },
    list() {
      return [...signs.values()];
    },
  };
}

// Freshness of one sign at nowMs: 1 when just laid, 0 at expiry.
export function freshnessOf(sign, nowMs = Date.now()) {
  const age = nowMs - sign.createdAt;
  if (age <= 0) return 1;
  if (age >= sign.ttlMs) return 0;
  return 1 - age / sign.ttlMs;
}

// The function Lane 2 calls. Returns signs near (x, z) within radius, nearest
// first, each with freshness 0..1 and opacity (same as freshness: signs fade
// out over time). Expired signs are excluded. Optional species filter.
export function getSignsNear(registry, x, z, radius, nowMs = Date.now(), species = null) {
  const out = [];
  for (const sign of registry.list()) {
    if (species && sign.species !== species) continue;
    const dx = sign.x - x;
    const dz = sign.z - z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > radius) continue;
    const freshness = freshnessOf(sign, nowMs);
    if (freshness <= 0) continue;
    out.push({ ...sign, distance: dist, freshness, opacity: freshness });
  }
  out.sort((a, b) => a.distance - b.distance);
  return out;
}
