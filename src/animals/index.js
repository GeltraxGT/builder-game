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
// removed and an animal-down event carries its drops (meat, hide, bone).
// Drops are emitted only, never written to state.inv here, because
// meat, hide, and bone are not in the resource registry yet. The systems
// lane grants drops when it registers those resources.
//
// THREE is optional. Without it the controller builds stub meshes with the
// same position and rotation fields, so the logic runs in plain node.

import { SPECIES, DEFAULT_HERD, speciesDef } from './species.js';
import { stepAnimal, freshAnimal, MAX_SLOPE } from './states.js';

export const HOME_RADIUS = 40;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

// Drops per species on a kill. Emitted only, never granted here.
const DROPS = {
  cow: { meat: 2, hide: 1, bone: 1 },
  sheep: { meat: 1, hide: 1, bone: 1 },
  pig: { meat: 2, hide: 0, bone: 1 },
  horse: { meat: 2, hide: 1, bone: 1 },
  llama: { meat: 1, hide: 1, bone: 1 },
};

export function createAnimals(scene, state, world, opts = {}) {
  const THREE = opts.THREE || null;
  const bus = opts.bus || opts.events || (state && (state.bus || state.events)) || (world && (world.bus || world.events)) || null;
  const seed = (state && state.seed) || 1337;
  const rng = mulberry32(seed);
  const home = opts.home || { x: 0, z: 0, r: HOME_RADIUS };
  const herd = opts.herd || DEFAULT_HERD;
  const animals = [];
  let nextId = 1;
  let lastPlayerPos = readPlayerPos(state);
  const attacked = new Set();

  if (bus && typeof bus.on === 'function') {
    bus.on('player-attack', (payload) => {
      if (!payload || !payload.pos) return;
      for (const a of animals) {
        const d = Math.hypot(a.pos.x - payload.pos.x, a.pos.z - payload.pos.z);
        if (d <= (payload.range || 3)) attacked.add(a.id);
      }
    });
  }

  function addAnimal(species, x, z) {
    const def = speciesDef(species);
    if (!def) return null;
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

  // Hunting hook. Lowers hp. At 0 the animal is removed and its drops are
  // emitted for the systems lane to grant. Returns the outcome.
  function damage(animal, amount) {
    if (!animal || !animals.includes(animal)) return { ok: false, reason: 'unknown-animal' };
    animal.hp = Math.max(0, (animal.hp || 0) - amount);
    attacked.add(animal.id);
    emit(bus, 'animal-hit', { id: animal.id, species: animal.species, hp: animal.hp });
    if (animal.hp > 0) return { ok: true, hp: animal.hp, down: false };
    const drops = { ...DROPS[animal.species] };
    removeAnimal(animal);
    emit(bus, 'animal-down', { id: animal.id, species: animal.species, drops });
    return { ok: true, hp: 0, down: true, drops };
  }

  for (const species of herd) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * home.r;
    addAnimal(species, home.x + Math.cos(a) * r, home.z + Math.sin(a) * r);
  }

  function update(dt) {
    if (!(dt > 0)) dt = 0;
    const playerPos = readPlayerPos(state);
    let playerSpeed = 0;
    if (playerPos && lastPlayerPos) {
      const moved = Math.hypot(playerPos.x - lastPlayerPos.x, playerPos.z - lastPlayerPos.z);
      playerSpeed = dt > 0 ? moved / dt : 0;
    }
    if (playerPos) lastPlayerPos = { ...playerPos };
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
      const events = stepAnimal(animal, {
        dt,
        playerPos: playerPos ? { x: playerPos.x, z: playerPos.z } : null,
        playerSpeed,
        attacked: attacked.has(animal.id),
        rng,
        walkable,
        home,
      });
      attacked.delete(animal.id);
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
      if (events.length > 0) emit(bus, 'animal-state', { id: animal.id, species: animal.species, state: animal.state, events });
    }
    return animals.map((a) => ({ id: a.id, species: a.species, state: a.state, pos: { ...a.pos } }));
  }

  function dispose() {
    for (const animal of [...animals]) removeAnimal(animal);
  }

  return {
    animals,
    update,
    addAnimal,
    removeAnimal,
    provoke,
    damage,
    dispose,
  };
}

export { SPECIES };
