// Seeded RNG. Same seed gives the same world, every run.
// mulberry32 is small, fast, and deterministic across engines.
export function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Float in [min, max).
export function range(rng, min, max) {
  return min + rng() * (max - min)
}

// Integer in [min, max] inclusive.
export function int(rng, min, max) {
  return Math.floor(range(rng, min, max + 1))
}

// One element of a non-empty array.
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)]
}

// Deterministic string seed to a uint32, so a word can seed a world.
export function hashSeed(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
