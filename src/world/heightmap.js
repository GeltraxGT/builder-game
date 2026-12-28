// Pure deterministic heightfield. No THREE import here so node can test it
// directly. The seed alone decides every height, biome and location.
import { mulberry32 } from '../core/rng.js';

export { mulberry32 };
export const WORLD_SIZE = 256;
export const WATER_LEVEL = 1.1;
export const DEFAULT_SEED = 1337;

function hash2(ix, iz, seed) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function valueNoise(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

function fbm(x, z, seed, octaves) {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function dist2d(x, z, p) {
  const dx = x - p.x;
  const dz = z - p.z;
  return Math.sqrt(dx * dx + dz * dz);
}

function gauss(d, sigma) {
  const t = d / sigma;
  return Math.exp(-t * t);
}

export function createHeightmap(seed = DEFAULT_SEED) {
  const rng = mulberry32(seed);
  const jitter = (amt) => (rng() * 2 - 1) * amt;
  const riverPhase = rng() * Math.PI * 2;
  const riverAmp = 16 + rng() * 8;

  const locations = {
    spawn: { x: 0, z: 0, name: 'Spawn Meadow' },
    forest: { x: -62 + jitter(6), z: -42 + jitter(6), r: 44, name: 'Forest' },
    river: { x: -24, z: 0, name: 'River' },
    quarry: { x: 56 + jitter(5), z: 38 + jitter(5), r: 26, name: 'Stone Field' },
    hill: { x: 68 + jitter(5), z: -58 + jitter(5), r: 30, name: 'Hill' },
    clearing: { x: -58 + jitter(5), z: 56 + jitter(5), r: 20, name: 'Clearing' },
  };

  const paths = [
    [locations.spawn, locations.forest],
    [locations.spawn, locations.quarry],
    [locations.spawn, { x: -24, z: 20 }],
    [locations.spawn, locations.hill],
    [locations.spawn, locations.clearing],
    [locations.forest, locations.clearing],
    [locations.quarry, locations.hill],
  ];

  function riverX(z) {
    return -24 + Math.sin(z * 0.018 + riverPhase) * riverAmp;
  }

  function riverDistance(x, z) {
    return Math.abs(x - riverX(z));
  }

  function segDistance(x, z, a, b) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    let t = len2 === 0 ? 0 : ((x - a.x) * dx + (z - a.z) * dz) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const ex = x - px;
    const ez = z - pz;
    return Math.sqrt(ex * ex + ez * ez);
  }

  function pathDistance(x, z) {
    let best = Infinity;
    for (const [a, b] of paths) {
      const d = segDistance(x, z, a, b);
      if (d < best) best = d;
    }
    return best;
  }

  function heightAt(x, z) {
    const rolling = fbm(x * 0.012 + 7.3, z * 0.012 + 2.9, seed, 4);
    const detail = fbm(x * 0.05 + 1.7, z * 0.05 + 8.4, seed + 77, 3);
    let h = 1.5 + rolling * 5.5 + (detail - 0.5) * 1.2;
    h += gauss(dist2d(x, z, locations.hill), 30) * 15;
    const rd = riverDistance(x, z);
    if (rd < 8) {
      // The channel floor must sit at or below the water level, so
      // the blue water shows instead of a dry tan trench. The banks
      // stay grass green (see the river palette), so the dip reads
      // as a river, not a sandy scar.
      const carve = (1 - rd / 8) * (1 - rd / 8);
      h -= carve * 3.4;
    }
    const spawnD = dist2d(x, z, locations.spawn);
    if (spawnD < 20) h += (3.0 - h) * (1 - spawnD / 20) * 0.7;
    const clearD = dist2d(x, z, locations.clearing);
    if (clearD < 18) h += (3.2 - h) * (1 - clearD / 18) * 0.6;
    const pd = pathDistance(x, z);
    // A path is a gentle flatten, not a trench. The blend runs wide
    // (2.5 m) and shallow, so the banks meet the grass flush instead
    // of dropping into steep gully walls at the path edge.
    if (pd < 2.5) h += (3.0 - h) * (1 - pd / 2.5) * 0.35;
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge > WORLD_SIZE / 2 - 12) {
      h += (edge - (WORLD_SIZE / 2 - 12)) * 0.55;
    }
    return h;
  }

  function moistureAt(x, z) {
    const m = fbm(x * 0.02 + 4.1, z * 0.02 + 9.6, seed + 31, 3);
    const nearRiver = Math.max(0, 1 - riverDistance(x, z) / 30);
    return Math.max(0, Math.min(1, m * 0.7 + nearRiver * 0.45));
  }

  function biomeAt(x, z) {
    const h = heightAt(x, z);
    const rd = riverDistance(x, z);
    if (h < WATER_LEVEL + 0.15 || rd < 3.5) return 'river';
    if (dist2d(x, z, locations.quarry) < locations.quarry.r) return 'stone';
    if (h > 11 || dist2d(x, z, locations.hill) < 18) return 'hill';
    if (dist2d(x, z, locations.forest) < locations.forest.r && moistureAt(x, z) > 0.35) return 'forest';
    if (dist2d(x, z, locations.clearing) < locations.clearing.r) return 'clearing';
    if (dist2d(x, z, locations.spawn) < 8) return 'meadow';
    if (rd < 1.2 || pathDistance(x, z) < 0.45) return 'sand';
    return 'meadow';
  }

  function locationAt(x, z) {
    let best = null;
    let bestD = Infinity;
    for (const key of Object.keys(locations)) {
      const loc = locations[key];
      const d = dist2d(x, z, loc);
      if (d < bestD) {
        bestD = d;
        best = key;
      }
    }
    return best;
  }

  return {
    seed,
    locations,
    paths,
    riverX,
    riverDistance,
    pathDistance,
    heightAt,
    moistureAt,
    biomeAt,
    locationAt,
  };
}
