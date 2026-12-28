// Animal herd controller. Plain JS module. No framework.
// Data shape first. Animal: { id, species, state, pos, hp, tame } per
// PLAN.md, plus def (species row), stateTime, target, heading, phase, and
// mesh. States are idle, wander, graze, flee, chase. The state machine
// lives in states.js. This file only spawns, renders, and ticks it.
//
// Meshes are simple low poly procedural builds (boxes and prisms, flat
// shaded) so the game works before the GLB animal assets land. Pass
// opts.meshFactory(def, THREE) to swap a procedural mesh for a loaded GLB
// later. The factory must return { group, parts } where parts holds
// { body, head, legFL, legFR, legBL, legBR } when it can, or just a group.
//
// Wandering uses the NavMesh-lite simplification stated in states.js.
// There is no navmesh. Walkable steps are checked against terrain slope
// and world obstacles.
//
// Hunting hook. damage(animal, amount) lowers hp. At hp 0 the animal is
// removed, a carcass is left for the butchery step, and a respawn is
// scheduled. Drops are the HuntDrop { meat, hide, bone } from the species
// row. They are granted only by butcher(), never at the kill, so the
// player must walk to the carcass and butcher it.
//
// Respawn rule. A killed animal comes back only after 2 to 4 in-game
// days, never instantly, and only at a spot at least MIN_RESPAWN_DISTANCE
// (60 metres) from the player. Winter adds 2 days and halves the caps,
// so animals grow scarcer. Population caps per species live in species.js.
//
// Tracking signs. Moving animals leave footprint signs every few seconds.
// getSigns(pos, radius) returns the signs near a point, freshest first.
//
// THREE is optional. Without it the controller builds stub meshes with the
// same position and rotation fields, so the logic runs in plain node.

import { SPECIES, DEFAULT_HERD, RESPAWN_POOL, populationCap, speciesDef } from './species.js';
import { mulberry32 } from '../core/rng.js';
import { stepAnimal, freshAnimal, MAX_SLOPE } from './states.js';

export const HOME_RADIUS = 40;
export const RESPAWN_DAYS_MIN = 2;
export const RESPAWN_DAYS_MAX = 4;
export const WINTER_RESPAWN_EXTRA_DAYS = 2;
export const MIN_RESPAWN_DISTANCE = 60;
export const SIGN_INTERVAL_SEC = 2;
export const SIGN_MAX_AGE_SEC = 90;
export const CARCASS_EXPIRE_SEC = 120;
export const BUTCHER_RANGE = 2.5;
export const MISS_HEARING_RADIUS = 12;

function heightAt(world, x, z) {
  if (world && typeof world.heightAt === 'function') {
    const h = world.heightAt(x, z);
    return typeof h === 'number' && Number.isFinite(h) ? h : 0;
  }
  if (world && world.heightmap && typeof world.heightmap.heightAt === 'function') {
    const h = world.heightmap.heightAt(x, z);
    return typeof h === 'number' && Number.isFinite(h) ? h : 0;
  }
  return 0;
}

function readPlayerPos(state) {
  const p = state && state.player && state.player.pos;
  if (!p) return null;
  if (Array.isArray(p)) return { x: p[0] || 0, y: p[1] || 0, z: p[2] || 0 };
  return { x: p.x || 0, y: p.y || 0, z: p.z || 0 };
}

function emit(bus, name, payload) {
  if (!bus) return;
  if (typeof bus.emit === 'function') bus.emit(name, payload);
  else if (typeof bus.dispatch === 'function') bus.dispatch(name, payload);
  else if (typeof bus.publish === 'function') bus.publish(name, payload);
}

function stubGroup() {
  const g = {
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    children: [],
    add(child) { this.children.push(child); return this; },
    remove(child) { this.children = this.children.filter((c) => c !== child); return this; },
  };
  return g;
}

function stubPart() {
  return {
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
  };
}

function box(THREE, w, h, d, color, x, y, z) {
  const mat = new THREE.MeshLambertMaterial({ color, flatShading: true });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

// Procedural low poly animal. Body, head, four legs, species extras.
// Cow gets horns. Horse and llama get a long neck. Sheep gets a wool puff.
function buildAnimalMesh(THREE, def) {
  const s = def.size;
  if (!THREE) {
    const group = stubGroup();
    const parts = {
      body: stubPart(), head: stubPart(),
      legFL: stubPart(), legFR: stubPart(), legBL: stubPart(), legBR: stubPart(),
    };
    group.userData = { parts };
    return { group, parts };
  }
  const group = new THREE.Group();
  const parts = {};
  const bodyLen = 1.3 * s;
  const bodyH = 0.7 * s;
  const bodyY = 0.85 * s;
  parts.body = box(THREE, 0.7 * s, bodyH, bodyLen, def.bodyColor, 0, bodyY, 0);
  group.add(parts.body);
  const neckLen = def.longNeck ? 0.55 * s : 0.25 * s;
  const headY = bodyY + bodyH / 2 + neckLen;
  const headZ = bodyLen / 2 + 0.1 * s;
  if (def.longNeck) {
    const neck = box(THREE, 0.28 * s, neckLen, 0.3 * s, def.bodyColor, 0, bodyY + bodyH / 2 + neckLen / 2, headZ - 0.15 * s);
    neck.rotation.x = 0.35;
    group.add(neck);
  }
  parts.head = box(THREE, 0.42 * s, 0.4 * s, 0.5 * s, def.bodyColor, 0, headY, headZ);
  group.add(parts.head);
  const eyeMat = new THREE.MeshLambertMaterial({ color: 0x1d1d1d, flatShading: true });
  for (const ex of [-0.13 * s, 0.13 * s]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.08 * s, 0.03 * s), eyeMat);
    eye.position.set(ex, headY + 0.05 * s, headZ + 0.26 * s);
    group.add(eye);
  }
  if (def.species === 'boar') {
    const snout = box(THREE, 0.24 * s, 0.18 * s, 0.14 * s, def.bellyColor, 0, headY - 0.06 * s, headZ + 0.3 * s);
    group.add(snout);
  }
  if (def.horns) {
    const hornL = box(THREE, 0.08 * s, 0.3 * s, 0.08 * s, 0xd9d2c2, -0.25 * s, headY + 0.3 * s, headZ);
    hornL.rotation.z = 0.5;
    const hornR = box(THREE, 0.08 * s, 0.3 * s, 0.08 * s, 0xd9d2c2, 0.25 * s, headY + 0.3 * s, headZ);
    hornR.rotation.z = -0.5;
    group.add(hornL);
    group.add(hornR);
  }
  if (def.species === 'sheep') {
    const wool = box(THREE, 0.85 * s, 0.55 * s, 1.1 * s, 0xf2eee4, 0, bodyY + 0.25 * s, 0);
    group.add(wool);
  }
  if (def.species === 'pig') {
    const snout = box(THREE, 0.2 * s, 0.16 * s, 0.12 * s, def.bellyColor, 0, headY - 0.05 * s, headZ + 0.28 * s);
    group.add(snout);
  }
  const legH = 0.8 * s;
  const legY = legH / 2;
  const lx = 0.24 * s;
  const lz = bodyLen / 2 - 0.2 * s;
  parts.legFL = box(THREE, 0.16 * s, legH, 0.16 * s, def.bellyColor, -lx, legY, lz);
  parts.legFR = box(THREE, 0.16 * s, legH, 0.16 * s, def.bellyColor, lx, legY, lz);
  parts.legBL = box(THREE, 0.16 * s, legH, 0.16 * s, def.bellyColor, -lx, legY, -lz);
  parts.legBR = box(THREE, 0.16 * s, legH, 0.16 * s, def.bellyColor, lx, legY, -lz);
  for (const leg of [parts.legFL, parts.legFR, parts.legBL, parts.legBR]) group.add(leg);
  group.userData = { parts };
  return { group, parts };
}

// Drops per species live on the species row as def.drops.

// Small dark carcass mesh left where an animal died. Butcher it or it
// expires after CARCASS_EXPIRE_SEC.
function buildCarcassMesh(THREE, def) {
  if (!THREE) {
    const g = stubGroup();
    return { group: g, parts: {} };
  }
  const group = new THREE.Group();
  const body = box(THREE, 0.8 * def.size, 0.3, 0.5 * def.size, 0x4a2e22, 0, 0.15, 0);
  group.add(body);
  // Floating red marker above the carcass, so a kill at spear range
  // reads in the world from a distance instead of blending into the
  // ground. The HUD pointer carries the exact distance.
  const marker = box(THREE, 0.28 * def.size, 0.28 * def.size, 0.28 * def.size, 0xe33d2e, 0, 1.0, 0);
  marker.rotation.y = Math.PI / 4;
  group.add(marker);
  return { group, parts: {} };
}

export function createAnimals(scene, state, world, opts = {}) {
  const THREE = opts.THREE || null;
  const bus = opts.bus || opts.events || (state && (state.bus || state.events)) || (world && (world.bus || world.events)) || null;
  const seed = (state && state.seed) || 1337;
  const rng = mulberry32(seed);
  const home = opts.home || { x: 0, z: 0, r: HOME_RADIUS };
  const herd = opts.herd || DEFAULT_HERD;
  const animals = [];
  const carcasses = [];
  const respawnQueue = [];
  const signs = [];
  const attacked = new Set();
  const missed = new Set();
  let nextId = 1;
  let nextCarcassId = 1;
  let clock = 0;
  let lastPlayerPos = readPlayerPos(state);
  const minRespawnDistance = opts.minRespawnDistance ?? MIN_RESPAWN_DISTANCE;
  const respawnDays = opts.respawnDays || [RESPAWN_DAYS_MIN, RESPAWN_DAYS_MAX];

  function seasonNow() {
    return state?.season || 'spring';
  }

  function countSpecies(species) {
    return animals.filter((a) => a.species === species).length;
  }

  function atCap(species) {
    return countSpecies(species) >= populationCap(species, seasonNow());
  }

  if (bus && typeof bus.on === 'function') {
    bus.on('player-attack', (payload) => {
      if (!payload || !payload.pos) return;
      for (const a of animals) {
        const d = Math.hypot(a.pos.x - payload.pos.x, a.pos.z - payload.pos.z);
        if (d <= (payload.range || 3)) attacked.add(a.id);
      }
    });
    bus.on('attack-miss', (payload) => {
      if (!payload || !payload.pos) return;
      for (const a of animals) {
        const d = Math.hypot(a.pos.x - payload.pos.x, a.pos.z - payload.pos.z);
        if (d <= MISS_HEARING_RADIUS) missed.add(a.id);
      }
    });
    bus.on('attack-hit', (payload) => {
      // Fallback path for a player with no herd reference. A hit the
      // player already applied directly carries applied true and is skipped,
      // so damage is never counted twice.
      if (!payload || !payload.animalId || payload.applied) return;
      const a = animals.find((x) => x.id === payload.animalId);
      if (a) damage(a, payload.damage || 0);
    });
  }

  function addAnimal(species, x, z) {
    const def = speciesDef(species);
    if (!def) return null;
    if (atCap(species)) return null;
    const y = heightAt(world, x, z);
    const animal = freshAnimal(`animal-${nextId}`, species, def, x, z, y, rng);
    nextId += 1;
    const built = opts.meshFactory
      ? opts.meshFactory(def, THREE)
      : buildAnimalMesh(THREE, def);
    const mesh = built.group || built;
    const parts = built.parts || (mesh.userData && mesh.userData.parts) || {};
    mesh.position.x = x;
    mesh.position.y = y;
    mesh.position.z = z;
    animal.mesh = mesh;
    animal.parts = parts;
    animal.headBaseY = parts.head ? parts.head.position.y : 0;
    animal.lastSignPos = { x, z };
    animal.lastSignAt = 0;
    // Every animal leaves footprints from the moment it spawns, so
    // tracking signs exist before the first wander step.
    signs.push({ species, x, z, t: clock });
    if (signs.length > 60) signs.shift();
    if (scene && typeof scene.add === 'function') scene.add(mesh);
    animals.push(animal);
    return animal;
  }

  function removeAnimal(animal) {
    const i = animals.indexOf(animal);
    if (i >= 0) animals.splice(i, 1);
    if (animal.mesh && scene && typeof scene.remove === 'function') scene.remove(animal.mesh);
  }

  function provoke(animal) {
    if (animal) attacked.add(animal.id);
  }

  // Hunting hook. Lowers hp. At 0 the animal is removed, a carcass is left
  // for the butchery step, and a respawn is scheduled after the delay.
  // Returns the outcome.
  function damage(animal, amount) {
    if (!animal || !animals.includes(animal)) return { ok: false, reason: 'unknown-animal' };
    animal.hp = Math.max(0, (animal.hp || 0) - amount);
    attacked.add(animal.id);
    emit(bus, 'animal-hit', { id: animal.id, species: animal.species, hp: animal.hp });
    if (animal.hp > 0) return { ok: true, hp: animal.hp, down: false };
    const drops = { ...(animal.def.drops || { meat_raw: 0, hide: 0, bone: 0 }) };
    const carcassId = `carcass-${nextCarcassId}`;
    nextCarcassId += 1;
    const built = buildCarcassMesh(THREE, animal.def);
    const mesh = built.group;
    mesh.position.x = animal.pos.x;
    mesh.position.y = animal.pos.y;
    mesh.position.z = animal.pos.z;
    if (scene && typeof scene.add === 'function') scene.add(mesh);
    const carcass = {
      id: carcassId,
      species: animal.species,
      pos: { ...animal.pos },
      drops,
      mesh,
      createdAt: clock,
    };
    carcasses.push(carcass);
    removeAnimal(animal);
    // Slow respawn. 2 to 4 days from today, plus 2 more in winter.
    const delay = respawnDays[0] + rng() * (respawnDays[1] - respawnDays[0]);
    const extra = seasonNow() === 'winter' ? WINTER_RESPAWN_EXTRA_DAYS : 0;
    const atDay = (state.day ?? 1) + Math.ceil(delay) + extra;
    respawnQueue.push({ species: pickRespawnSpecies(), atDay });
    emit(bus, 'animal-down', { id: animal.id, species: animal.species, carcassId, drops });
    return { ok: true, hp: 0, down: true, drops, carcassId };
  }

  function pickRespawnSpecies() {
    return RESPAWN_POOL[Math.floor(rng() * RESPAWN_POOL.length)];
  }

  // Butchery step. Grants the carcass drops into state.inv. The player
  // must stand within BUTCHER_RANGE of the carcass. Returns the outcome.
  function butcher(carcassId, playerPos) {
    const carcass = typeof carcassId === 'string'
      ? carcasses.find((c) => c.id === carcassId)
      : carcassId;
    if (!carcass) return { ok: false, reason: 'unknown-carcass' };
    const p = playerPos || readPlayerPos(state);
    if (!p) return { ok: false, reason: 'no-player-pos' };
    const d = Math.hypot(carcass.pos.x - p.x, carcass.pos.z - p.z);
    if (d > BUTCHER_RANGE) return { ok: false, reason: 'out-of-range' };
    if (!state.inv || typeof state.inv !== 'object') state.inv = {};
    for (const [res, qty] of Object.entries(carcass.drops)) {
      if (qty > 0) state.inv[res] = (state.inv[res] || 0) + qty;
    }
    const i = carcasses.indexOf(carcass);
    if (i >= 0) carcasses.splice(i, 1);
    if (carcass.mesh && scene && typeof scene.remove === 'function') scene.remove(carcass.mesh);
    emit(bus, 'butchered', { carcassId: carcass.id, species: carcass.species, drops: { ...carcass.drops }, inv: { ...state.inv } });
    return { ok: true, drops: { ...carcass.drops } };
  }

  // Tracking signs near a point. Returns { species, x, z, ageSec, fresh },
  // freshest first. A sign is fresh for its first 30 seconds.
  function getSigns(pos, radius = 15) {
    if (!pos) return [];
    const out = [];
    for (const s of signs) {
      const d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d > radius) continue;
      const ageSec = clock - s.t;
      out.push({ species: s.species, x: s.x, z: s.z, ageSec, fresh: ageSec < 30 });
    }
    out.sort((a, b) => a.ageSec - b.ageSec);
    return out;
  }

  for (const species of herd) {
    // The initial herd keeps its distance. Animals spawned on top of
    // the player notice the player at once and go alert for no reason,
    // so the herd starts 25 to 40 metres from home.
    const a = rng() * Math.PI * 2;
    const r = 25 + Math.sqrt(rng()) * 15;
    addAnimal(species, home.x + Math.cos(a) * r, home.z + Math.sin(a) * r);
  }

  // A respawn spot must be at least minRespawnDistance from the player.
  // The home radius alone may not reach that far when the player stands
  // near home, so the search radius expands until a spot qualifies.
  function pickRespawnSpot(playerPos) {
    const radii = [home.r, home.r + minRespawnDistance, home.r + minRespawnDistance * 2];
    for (const radius of radii) {
      for (let i = 0; i < 10; i++) {
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * radius;
        const x = home.x + Math.cos(a) * r;
        const z = home.z + Math.sin(a) * r;
        if (!playerPos || Math.hypot(x - playerPos.x, z - playerPos.z) >= minRespawnDistance) return { x, z };
      }
    }
    return null;
  }

  function processRespawns(playerPos) {
    const day = state.day ?? 1;
    for (const job of [...respawnQueue]) {
      if (day < job.atDay) continue;
      if (atCap(job.species)) continue;
      const spot = pickRespawnSpot(playerPos);
      if (!spot) continue;
      respawnQueue.splice(respawnQueue.indexOf(job), 1);
      const a = addAnimal(job.species, spot.x, spot.z);
      if (a) emit(bus, 'animal-spawn', { id: a.id, species: a.species, pos: { ...a.pos } });
    }
  }

  function update(dt) {
    if (!(dt > 0)) dt = 0;
    clock += dt;
    processRespawns(readPlayerPos(state));
    for (let i = signs.length - 1; i >= 0; i--) {
      if (clock - signs[i].t > SIGN_MAX_AGE_SEC) signs.splice(i, 1);
    }
    for (let i = carcasses.length - 1; i >= 0; i--) {
      if (clock - carcasses[i].createdAt > CARCASS_EXPIRE_SEC) {
        const c = carcasses[i];
        carcasses.splice(i, 1);
        if (c.mesh && scene && typeof scene.remove === 'function') scene.remove(c.mesh);
        emit(bus, 'carcass-expired', { carcassId: c.id, species: c.species });
      }
    }
    const playerPos = readPlayerPos(state);
    let playerSpeed = 0;
    if (playerPos && lastPlayerPos) {
      const moved = Math.hypot(playerPos.x - lastPlayerPos.x, playerPos.z - lastPlayerPos.z);
      playerSpeed = dt > 0 ? moved / dt : 0;
    }
    if (playerPos) lastPlayerPos = { ...playerPos };
    const playerCrouch = !!(state && state.player && state.player.crouched);
    for (const animal of [...animals]) {
      const walkable = (x, z) => {
        if (world && typeof world.isBlocked === 'function' && world.isBlocked(x, z)) return false;
        if (world && Array.isArray(world.obstacles)) {
          for (const o of world.obstacles) {
            const ox = o.x ?? (o.pos && o.pos.x) ?? 0;
            const oz = o.z ?? (o.pos && o.pos.z) ?? 0;
            const or = (o.r ?? o.radius ?? 1) + 0.5;
            if (Math.hypot(x - ox, z - oz) < or) return false;
          }
        }
        const hNow = heightAt(world, animal.pos.x, animal.pos.z);
        const hNew = heightAt(world, x, z);
        return Math.abs(hNew - hNow) <= MAX_SLOPE;
      };
      const ctx = {
        dt,
        playerPos: playerPos ? { x: playerPos.x, z: playerPos.z } : null,
        playerSpeed,
        playerCrouch,
        attacked: attacked.has(animal.id),
        missedHit: missed.has(animal.id),
        rng,
        walkable,
        home,
        damageToPlayer: 0,
      };
      const events = stepAnimal(animal, ctx);
      attacked.delete(animal.id);
      missed.delete(animal.id);
      if (ctx.damageToPlayer > 0 && state && state.player) {
        state.player.health = Math.max(0, (state.player.health ?? 100) - ctx.damageToPlayer);
        emit(bus, 'player-hurt', { amount: ctx.damageToPlayer, health: state.player.health, species: animal.species, id: animal.id });
      }
      animal.pos.y = heightAt(world, animal.pos.x, animal.pos.z);
      if (animal.mesh) {
        animal.mesh.position.x = animal.pos.x;
        animal.mesh.position.y = animal.pos.y;
        animal.mesh.position.z = animal.pos.z;
        animal.mesh.rotation.y = animal.heading;
      }
      const parts = animal.parts || {};
      const moving = animal.state === 'wander' || animal.state === 'flee' || animal.state === 'chase';
      const swing = moving ? Math.sin(animal.phase || 0) * 0.5 : 0;
      if (parts.legFL) parts.legFL.rotation.x = swing;
      if (parts.legBR) parts.legBR.rotation.x = swing;
      if (parts.legFR) parts.legFR.rotation.x = -swing;
      if (parts.legBL) parts.legBL.rotation.x = -swing;
      if (parts.head) {
        if (animal.state === 'graze') {
          parts.head.position.y = animal.headBaseY - 0.35 * animal.def.size;
          parts.head.rotation.x = 0.6;
        } else {
          parts.head.position.y = animal.headBaseY;
          parts.head.rotation.x = 0;
        }
      }
      if (animal.state === 'wander' || animal.state === 'flee' || animal.state === 'chase') {
        const last = animal.lastSignPos || { x: animal.pos.x, z: animal.pos.z };
        const moved = Math.hypot(animal.pos.x - last.x, animal.pos.z - last.z);
        if (moved > 1 && clock - (animal.lastSignAt || 0) >= SIGN_INTERVAL_SEC) {
          signs.push({ species: animal.species, x: animal.pos.x, z: animal.pos.z, t: clock });
          if (signs.length > 60) signs.shift();
          animal.lastSignAt = clock;
          animal.lastSignPos = { x: animal.pos.x, z: animal.pos.z };
        }
      }
      if (events.length > 0) emit(bus, 'animal-state', { id: animal.id, species: animal.species, state: animal.state, events });
    }
    return animals.map((a) => ({ id: a.id, species: a.species, state: a.state, pos: { ...a.pos } }));
  }

  function dispose() {
    for (const animal of [...animals]) removeAnimal(animal);
    for (const c of [...carcasses]) {
      carcasses.splice(carcasses.indexOf(c), 1);
      if (c.mesh && scene && typeof scene.remove === 'function') scene.remove(c.mesh);
    }
    respawnQueue.length = 0;
    signs.length = 0;
  }

  return {
    animals,
    carcasses,
    respawnQueue,
    signs,
    update,
    addAnimal,
    removeAnimal,
    provoke,
    damage,
    butcher,
    getSigns,
    dispose,
  };
}

export { SPECIES };
