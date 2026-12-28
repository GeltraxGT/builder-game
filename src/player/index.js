// Third person player controller. Plain JS module. No framework.
// Data shape first. Player state lives on the shared GameState object:
// state.player { pos, stamina }. Core stores pos as an array [x, y, z].
// An object {x, y, z} is also accepted. Inventory is state.inv.
// state.flags.hasAxe switches punch to axe rules. Everything else the
// controller needs is passed in. world is optional. When the world lane has
// not landed yet, heightAt defaults to flat ground and there are no
// gatherable nodes to find.
//
// Movement. WASD plus mouse look. Walk 4 m/s. Sprint 7 m/s while Shift is
// held and stamina remains. Sprint drains 10 stamina per second. Rest
// regens 8 stamina per second. Punch costs stamina per gather.js.
// Animation is procedural bob and limb swing only. No IK rig.
//
// Gathering. gather(target) punches, chops, or picks one node. Range is
// 3.2 m. Yield math lives in gather.js. Yields go into state.inv and an
// event goes out on the bus. The bus is opts.bus, state.bus, or
// world.bus, in that order. With no bus, events are dropped silently and
// the inventory still updates.
//
// Hunting. Stage 2b. spearAttack is short range and always hits in range.
// bowAttack reaches 18 m, consumes one arrow per shot, and hits on a roll
// against the hunting skill level. Both cost stamina. Crouch (C key) moves
// at 45 percent speed and halves animal detection radii. Sprinting is the
// stamina cost of chasing. Weapon math lives in weapons.js. Damage reaches
// the herd through opts.animals, or goes out as an attack-hit event.
//
// THREE is optional. Pass opts.THREE to get real meshes. Without it the
// controller builds stub meshes with the same position and rotation fields,
// so the logic runs in plain node for tests. A custom mesh comes from
// opts.meshFactory(THREE) when supplied.

import { applyGatherHit, freshProgress, gatherRule, staminaCostFor, cooldownFor } from './gather.js';
import { freshPose, stepWalk, startPunch, stepPunch, applyPose } from './animation.js';
import { weaponDef, ownsWeapon, rollHit, CROUCH_SPEED_FACTOR } from './weapons.js';
import { toolUsable, useTool, ensureTools } from './tools.js';
import { freshPlot, plantSeed, waterPlot, harvestPlot, advancePlotDay, isHarvestReady, TILL_STAMINA, PLANT_STAMINA, WATER_STAMINA, HARVEST_STAMINA, TILL_RANGE } from './farming.js';
import { getResource, MAX_CARRY_WEIGHT } from '../systems/resources.js';
import { BUTCHER_RANGE } from '../animals/index.js';

function currentWeight(inv) {
  let total = 0;
  for (const [id, qty] of Object.entries(inv || {})) {
    const res = getResource(id);
    if (res) total += res.weight * qty;
  }
  return total;
}

function yieldWeight(yielded) {
  let total = 0;
  for (const [id, qty] of Object.entries(yielded || {})) {
    const res = getResource(id);
    if (res) total += res.weight * qty;
  }
  return total;
}
import { freshFishing, castLine, stepFishing, reelIn as reelInLine, advanceFishingDay, BITE_MIN_SEC, BITE_MAX_SEC, CAST_STAMINA } from './fishing.js';
import { sleepNight } from './sleep.js';

export const WALK_SPEED = 4;
export const SPRINT_SPEED = 7;
export const SPRINT_DRAIN_PER_SEC = 10;
export const STAMINA_REGEN_PER_SEC = 8;
export const GATHER_RANGE = 3.2;
export const MAX_STAMINA = 100;

function ensurePlayerState(state) {
  if (!state || typeof state !== 'object') throw new Error('createPlayer needs a state object');
  if (!state.player || typeof state.player !== 'object') state.player = {};
  const p = state.player;
  if (!p.pos || typeof p.pos !== 'object') p.pos = { x: 0, y: 0, z: 0 };
  if (typeof p.stamina !== 'number') p.stamina = MAX_STAMINA;
  if (typeof p.sleep !== 'number') p.sleep = 100;
  if (!state.inv || typeof state.inv !== 'object') state.inv = {};
  if (!state.flags || typeof state.flags !== 'object') state.flags = {};
  if (!Array.isArray(state.farm)) state.farm = [];
  return state;
}

function resolveBus(state, world, opts) {
  return opts.bus || opts.events || state.bus || state.events || (world && (world.bus || world.events)) || null;
}

function emit(bus, name, payload) {
  if (!bus) return;
  if (typeof bus.emit === 'function') bus.emit(name, payload);
  else if (typeof bus.dispatch === 'function') bus.dispatch(name, payload);
  else if (typeof bus.publish === 'function') bus.publish(name, payload);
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

// Stub group used when THREE is absent. Same fields the controller writes.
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

// Simple low poly humanoid. Boxes only. Head, torso, two arms, two legs.
function buildPlayerMesh(THREE) {
  if (!THREE) {
    const group = stubGroup();
    const parts = { body: stubPart(), head: stubPart(), armL: stubPart(), armR: stubPart(), legL: stubPart(), legR: stubPart() };
    group.userData = { parts };
    return { group, parts };
  }
  const group = new THREE.Group();
  const skin = 0xd9a066;
  const shirt = 0x4a7c59;
  const pants = 0x5a4a3a;
  const parts = {};
  parts.legL = box(THREE, 0.22, 0.8, 0.24, pants, -0.14, 0.4, 0);
  parts.legR = box(THREE, 0.22, 0.8, 0.24, pants, 0.14, 0.4, 0);
  parts.body = box(THREE, 0.62, 0.7, 0.36, shirt, 0, 1.15, 0);
  parts.head = box(THREE, 0.4, 0.38, 0.38, skin, 0, 1.72, 0);
  const eyeMat = new THREE.MeshLambertMaterial({ color: 0x1d1d1d, flatShading: true });
  for (const ex of [-0.09, 0.09]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.02), eyeMat);
    eye.position.set(ex, 1.76, 0.2);
    group.add(eye);
  }
  parts.armL = box(THREE, 0.18, 0.68, 0.2, skin, -0.42, 1.2, 0);
  parts.armR = box(THREE, 0.18, 0.68, 0.2, skin, 0.42, 1.2, 0);
  for (const part of Object.values(parts)) group.add(part);
  group.userData = { parts };
  return { group, parts };
}

// Read a key from either a Set of codes or a plain object of booleans.
function keyDown(keys, codes) {
  if (!keys) return false;
  if (keys instanceof Set) {
    for (const c of codes) if (keys.has(c)) return true;
    return false;
  }
  if (typeof keys === 'object') {
    for (const c of codes) if (keys[c]) return true;
    return false;
  }
  return false;
}

function targetKind(target) {
  if (!target || typeof target !== 'object') return null;
  return target.kind || target.type || target.resource || null;
}

function targetId(target, kind) {
  if (target.id !== undefined) return target.id;
  if (target.pos) return `${kind}@${target.pos.x},${target.pos.z}`;
  return `${kind}@${target.x},${target.z}`;
}

function targetPos(target) {
  if (target.pos) return target.pos;
  return { x: target.x || 0, y: target.y || 0, z: target.z || 0 };
}

export function createPlayer(scene, state, world, opts = {}) {
  ensurePlayerState(state);
  ensureTools(state);
  const THREE = opts.THREE || null;
  const bus = resolveBus(state, world, opts);
  const skillsApi = opts.systems && opts.systems.skills;
  const camera = opts.camera || null;
  // A null spawn means the position already in state is a loaded save.
  // It must be kept, not overwritten with the spawn point.
  const spawn = opts.spawn === null ? null : (opts.spawn || { x: 0, z: 0 });
  // Core state stores pos as an array [x, y, z]. Tests and other callers
  // may pass an object {x, y, z}. Keep one local vec and sync it back to
  // whichever container the state uses, so saves keep the real position.
  let rawPos = state.player.pos;
  let posIsArray = Array.isArray(rawPos);
  const pos = {
    x: posIsArray ? (rawPos[0] ?? (spawn ? spawn.x : 0)) : (rawPos.x ?? (spawn ? spawn.x : 0)),
    y: posIsArray ? (rawPos[1] ?? 0) : (rawPos.y ?? 0),
    z: posIsArray ? (rawPos[2] ?? (spawn ? spawn.z : 0)) : (rawPos.z ?? (spawn ? spawn.z : 0)),
  };
  function syncPos() {
    if (posIsArray) {
      rawPos[0] = pos.x;
      rawPos[1] = pos.y;
      rawPos[2] = pos.z;
    } else {
      rawPos.x = pos.x;
      rawPos.y = pos.y;
      rawPos.z = pos.z;
    }
  }
  if (spawn) {
    pos.x = spawn.x;
    pos.z = spawn.z;
  }
  pos.y = heightAt(world, pos.x, pos.z);
  syncPos();

  const built = opts.meshFactory ? opts.meshFactory(THREE) : buildPlayerMesh(THREE);
  const mesh = built.group;
  const parts = built.parts || (mesh.userData && mesh.userData.parts) || {};
  mesh.position.x = pos.x;
  mesh.position.y = pos.y;
  mesh.position.z = pos.z;
  if (scene && typeof scene.add === 'function') scene.add(mesh);

  const pose = freshPose();
  const progressByNode = new Map();
  const attackCooldowns = new Map();
  const rng = opts.rng || Math.random;
  let yaw = opts.yaw || 0;
  let pitch = opts.pitch || 0.15;
  let time = 0;
  let lastHitAt = -Infinity;
  let lastSprintAt = -Infinity;
  let crouched = false;
  let noise = 0;

  function hasAxe() {
    return state.flags.hasAxe === true && toolUsable(state, 'stone-axe');
  }

  function hasPick() {
    return (state.flags.hasPick === true || (state.inv && state.inv['stone-pick'] > 0)) && toolUsable(state, 'stone-pick');
  }

  // Stamina lock. At 0 stamina the player cannot sprint, chop, or attack
  // until stamina rises above 20. The flag is maintained by update().
  function staminaLocked() {
    if (state.player.stamina <= 0) {
      state.player.exhausted = true;
      return true;
    }
    if (state.player.exhausted) {
      if (state.player.stamina <= 20) return true;
      state.player.exhausted = false;
    }
    return false;
  }
  // Spend 1 durability on a tool use. On break the ownership flag clears
  // and a tool-broke event goes out. Returns true when the tool broke.
  function spendTool(toolId, flag) {
    const spent = useTool(state, toolId);
    if (spent.broke) {
      if (flag) state.flags[flag] = false;
      emit(bus, 'tool-broke', { toolId, durability: 0 });
    }
    return spent.broke;
  }

  function listGatherables() {
    if (!world) return [];
    if (Array.isArray(world.gatherables)) return world.gatherables;
    if (typeof world.getGatherables === 'function') {
      try { return world.getGatherables() || []; } catch { return []; }
    }
    if (Array.isArray(world.objects)) return world.objects.filter((o) => gatherRule(targetKind(o)));
    return [];
  }

  function nearestGatherable(maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const node of listGatherables()) {
      const p = targetPos(node);
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < bestD) { best = node; bestD = d; }
    }
    return best;
  }

  function gather(target) {
    const kind = targetKind(target);
    const rule = kind ? gatherRule(kind) : null;
    if (!rule) return { ok: false, yielded: {}, reason: 'not-gatherable' };
    const p = targetPos(target);
    const dist = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (dist > GATHER_RANGE) return { ok: false, yielded: {}, reason: 'out-of-range' };
    if (staminaLocked()) return { ok: false, yielded: {}, reason: 'exhausted' };
    const axe = hasAxe();
    const cost = staminaCostFor(kind, axe);
    if (state.player.stamina < cost) return { ok: false, yielded: {}, reason: 'exhausted' };
    const cd = cooldownFor(kind, axe);
    if (time - lastHitAt < cd) return { ok: false, yielded: {}, reason: 'cooling-down' };
    const id = targetId(target, kind);
    if (!progressByNode.has(id)) progressByNode.set(id, freshProgress(kind));
    const before = progressByNode.get(id);
    // Carry cap. A hit that would yield over the cap is refused before
    // the node is spent, so gathering stops at full instead of silently
    // dropping the yield.
    const wouldYield = before.hits + 1 >= (axe ? rule.axe.hitsPerYield : rule.bare.hitsPerYield);
    if (wouldYield) {
      const yieldRes = axe ? rule.axe.yield : rule.bare.yield;
      if (currentWeight(state.inv) + yieldWeight(yieldRes) > MAX_CARRY_WEIGHT) {
        // The refusal reaches the HUD as a toast. Without the emit the
        // E press fails silently and the player has no idea why.
        emit(bus, 'gather-refused', { reason: 'carry-full' });
        return { ok: false, yielded: {}, reason: 'carry-full' };
      }
    }
    const result = applyGatherHit(kind, before, axe);
    progressByNode.set(id, result.progress);
    state.player.stamina = Math.max(0, state.player.stamina - cost);
    lastHitAt = time;
    // Tool durability. An axe chop costs 1 stone axe durability. A pick
    // swing costs 1 stone pick durability. Bare hands cost nothing.
    if (kind === 'tree' && axe) spendTool('stone-axe', 'hasAxe');
    if (kind === 'stone' && hasPick()) spendTool('stone-pick', 'hasPick');
    startPunch(pose);
    emit(bus, 'player-punch', { kind, targetId: id, stamina: state.player.stamina });
    if (!result.ok) {
      return { ok: false, yielded: {}, reason: result.reason, depleted: result.depleted };
    }
    if (result.reason === 'yield') {
      for (const [res, qty] of Object.entries(result.yielded)) {
        state.inv[res] = (state.inv[res] || 0) + qty;
      }
      // XP by doing, per PLAN.md. Fibre is Gathering 2, a loose stone
      // picked by hand is Gathering 1, a punch harvest is Woodcutting 3,
      // an axe chop is Woodcutting 5, a stone mined with the pick is
      // Mining 3. The XP goes through the systems skill API when it is
      // supplied, so level-ups fire. Without systems, nothing is faked.
      const skillsApi = opts.systems && opts.systems.skills;
      if (skillsApi && typeof skillsApi.award === 'function') {
        if (kind === 'tree') skillsApi.award('woodcutting', axe ? 'chop' : 'punch');
        else if (kind === 'stone') {
          skillsApi.award(hasPick() ? 'mining' : 'gathering', 'stone');
          // Loose stones are the Mining entry point. A pick needs Mining
          // level 2, so a stone picked by hand also grants 1 Mining XP.
          // Without this no fresh player can ever reach Mining level 2.
          if (!hasPick() && typeof skillsApi.addXp === 'function') skillsApi.addXp('mining', 1);
        }
        else if (kind === 'bush' || kind === 'leaf') skillsApi.award('gathering', 'fibre');
      }
      if (kind === 'tree') {
        state.flags.treesPunched = (state.flags.treesPunched || 0) + 1;
        state.flags.woodChopped = (state.flags.woodChopped || 0) + (result.yielded.wood || 0);
      }
      emit(bus, 'gather', { kind, targetId: id, yielded: result.yielded, depleted: result.depleted, inv: { ...state.inv } });
      emit(bus, 'inventory-changed', { yielded: result.yielded, inv: { ...state.inv } });
      if (result.depleted) emit(bus, 'node-depleted', { kind, targetId: id });
    }
    return { ok: true, yielded: result.yielded, reason: result.reason, depleted: result.depleted };
  }

  // Collect river water. The river is the gameplay water source: press
  // E near it, or use the HUD Water button. One water per press, capped
  // by carry weight. Returns { ok, reason }.
  function collectWater() {
    const rd = world && typeof world.riverDistance === 'function' ? world.riverDistance(pos.x, pos.z) : null;
    const near = rd === null ? true : rd < 6;
    if (!near) return { ok: false, reason: 'not-at-river' };
    if (currentWeight(state.inv) + 1 > MAX_CARRY_WEIGHT) {
      emit(bus, 'gather-refused', { reason: 'carry-full' });
      return { ok: false, reason: 'carry-full' };
    }
    state.inv.water = (state.inv.water || 0) + 1;
    emit(bus, 'gather', { kind: 'water', yielded: { water: 1 }, inv: { ...state.inv } });
    emit(bus, 'inventory-changed', { yielded: { water: 1 }, inv: { ...state.inv } });
    return { ok: true, reason: 'collected' };
  }

  function nearRiverForWater() {
    if (!world || typeof world.riverDistance !== 'function') return false;
    return world.riverDistance(pos.x, pos.z) < 6;
  }

  // A trunk is solid even to a teleport. A position adopted from
  // outside (debug teleport, a save) that lands inside a trunk radius
  // is pushed out to the trunk edge, so the player never stands
  // inside a trunk where no camera angle can show them.
  function pushOutOfTrunks() {
    if (!world || !Array.isArray(world.gatherables)) return;
    for (const g of world.gatherables) {
      if (g.kind !== 'tree') continue;
      const gx = g.pos ? g.pos.x : g.x;
      const gz = g.pos ? g.pos.z : g.z;
      const r = 0.55 * (g.s || 1) + 0.35;
      let dx = pos.x - gx;
      let dz = pos.z - gz;
      const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d < 0.001) { dx = r; dz = 0; }
      else { dx = (dx / d) * r; dz = (dz / d) * r; }
      pos.x = gx + dx;
      pos.z = gz + dz;
    }
  }

  // Butchery. The nearest carcass within BUTCHER_RANGE, or null.
  function nearestCarcass(maxDist) {
    const herd = opts.animals;
    if (!herd || !Array.isArray(herd.carcasses)) return null;
    const limit = maxDist === undefined ? BUTCHER_RANGE : maxDist;
    let best = null;
    let bestD = limit;
    for (const c of herd.carcasses) {
      if (!c || !c.pos) continue;
      const d = Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z);
      if (d <= bestD) { best = c; bestD = d; }
    }
    return best;
  }

  // Carcass pointer data for the HUD. The nearest carcass at any
  // distance, not only inside butcher range: a spear kill at 6 m
  // leaves the carcass outside the 2.5 m butcher range, and without
  // this the player has no on-screen pointer to it.
  function nearestCarcassInfo() {
    const herd = opts.animals;
    if (!herd || !Array.isArray(herd.carcasses)) return null;
    let best = null;
    let bestD = Infinity;
    for (const c of herd.carcasses) {
      if (!c || !c.pos) continue;
      const d = Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z);
      if (d < bestD) { best = c; bestD = d; }
    }
    if (!best) return null;
    return { species: best.species, dist: bestD, inRange: bestD <= BUTCHER_RANGE };
  }

  // Butcher the nearest carcass through the real UI path. Calls the
  // animals butcher logic, grants the drops, awards Butchering XP
  // (5 skin, 3 meat when meat drops), records the bestiary drops,
  // and removes the carcass. A carry-full pack refuses before the
  // carcass is touched, so nothing is lost.
  function butcherCarcass() {
    const herd = opts.animals;
    if (!herd || typeof herd.butcher !== 'function') return { ok: false, reason: 'no-carcass' };
    const carcass = nearestCarcass();
    if (!carcass) return { ok: false, reason: 'no-carcass' };
    const dropWeight = yieldWeight(carcass.drops || {});
    if (currentWeight(state.inv) + dropWeight > MAX_CARRY_WEIGHT) {
      return { ok: false, reason: 'carry-full' };
    }
    const res = herd.butcher(carcass.id, { ...pos });
    if (!res.ok) return res;
    if (skillsApi && typeof skillsApi.award === 'function') {
      skillsApi.award('butchering', 'skin');
      if ((res.drops.meat_raw || 0) > 0) skillsApi.award('butchering', 'meat');
    }
    if (state.huntedDrops && typeof state.huntedDrops === 'object') {
      const total = state.huntedDrops[carcass.species] || { meat: 0, hide: 0, bone: 0 };
      total.meat += res.drops.meat_raw || 0;
      total.hide += res.drops.hide || 0;
      total.bone += res.drops.bone || 0;
      state.huntedDrops[carcass.species] = total;
    }
    emit(bus, 'inventory-changed', { yielded: { ...res.drops }, inv: { ...state.inv } });
    return res;
  }

  function update(dt, input = {}) {
    if (!(dt > 0)) dt = 0;
    // Adopt an externally changed position (debug teleport, save load).
    // Without this a direct write to state.player.pos is overwritten by
    // the stale local vec on the next tick. This was caught by the smoke
    // test: a teleported player punched at the old spot and missed.
    // The reference itself is re-read each tick, since a load may replace
    // the pos object wholesale instead of mutating it in place.
    rawPos = state.player.pos;
    posIsArray = Array.isArray(rawPos);
    if (posIsArray) {
      if (rawPos[0] !== pos.x || rawPos[1] !== pos.y || rawPos[2] !== pos.z) {
        pos.x = rawPos[0] ?? pos.x;
        pos.y = rawPos[1] ?? pos.y;
        pos.z = rawPos[2] ?? pos.z;
      }
    } else if (rawPos.x !== pos.x || rawPos.y !== pos.y || rawPos.z !== pos.z) {
      pos.x = rawPos.x ?? pos.x;
      pos.y = rawPos.y ?? pos.y;
      pos.z = rawPos.z ?? pos.z;
    }
    pushOutOfTrunks();
    time += dt;
    staminaLocked();
    // A new day advances farm growth and returns one fish per stretch.
    if (state.day !== undefined && state.day !== lastDay) {
      lastDay = state.day;
      advanceFarmDay(state.season);
    }
    // Fishing wait and bite window advance with the frame.
    if (fishing.state === 'waiting' || fishing.state === 'bite') {
      const stepped = stepFishing(fishing, dt);
      fishing = stepped.fishing;
      if (stepped.event === 'bite') emit(bus, 'fish-bite', { pos: { ...pos } });
      if (stepped.event === 'escaped') emit(bus, 'fish-escaped', { pos: { ...pos } });
    }
    const keys = input.keys || input;
    if (typeof input.lookDX === 'number') yaw -= input.lookDX * 0.003;
    if (typeof input.lookDY === 'number') pitch = Math.max(-0.6, Math.min(0.9, pitch + input.lookDY * 0.003));

    let mx = 0;
    let mz = 0;
    if (keyDown(keys, ['KeyW', 'w', 'ArrowUp', 'forward'])) mz -= 1;
    if (keyDown(keys, ['KeyS', 's', 'ArrowDown', 'back'])) mz += 1;
    if (keyDown(keys, ['KeyA', 'a', 'ArrowLeft', 'left'])) mx -= 1;
    if (keyDown(keys, ['KeyD', 'd', 'ArrowRight', 'right'])) mx += 1;
    if (input.move) {
      mx += input.move.x || 0;
      mz += input.move.z || 0;
    }
    const len = Math.hypot(mx, mz);
    const moving = len > 0.01;
    // Crouch shares the C key with the Crafting panel. While any panel or
    // the book is open, the key opens the panel and must not crouch.
    crouched = !input.uiOpen && (keyDown(keys, ['KeyC', 'c', 'ControlLeft', 'ControlRight', 'crouch']) || input.crouch === true);
    state.player.crouched = crouched;
    const wantSprint = (keyDown(keys, ['ShiftLeft', 'ShiftRight', 'shift', 'sprint']) || input.sprint === true) && !crouched && !staminaLocked();
    const sprinting = moving && wantSprint && state.player.stamina > 0;
    const speed = crouched ? WALK_SPEED * CROUCH_SPEED_FACTOR : (sprinting ? SPRINT_SPEED : WALK_SPEED);
    noise = crouched ? (moving ? 0.5 : 0) : (sprinting ? 2 : (moving ? 1 : 0));
    if (moving) {
      const nx = mx / (len || 1);
      const nz = mz / (len || 1);
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      const dx = (nx * cos - nz * sin) * speed * dt;
      const dz = (nx * sin + nz * cos) * speed * dt;
      let nxPos = pos.x + dx;
      let nzPos = pos.z + dz;
      if (world && world.bounds) {
        const b = world.bounds;
        nxPos = Math.max(b.minX ?? -Infinity, Math.min(b.maxX ?? Infinity, nxPos));
        nzPos = Math.max(b.minZ ?? -Infinity, Math.min(b.maxZ ?? Infinity, nzPos));
      }
      // A tree trunk is solid. Block walking into it, axis by axis so the
      // player slides along the trunk instead of stopping dead. This keeps
      // the player out of the trunk volume, where no camera angle can show
      // them at all.
      const blockedByTree = (x, z) => {
        if (!world || !Array.isArray(world.gatherables)) return false;
        for (const g of world.gatherables) {
          if (g.kind !== 'tree') continue;
          const gx = g.pos ? g.pos.x : g.x;
          const gz = g.pos ? g.pos.z : g.z;
          const r = 0.55 * (g.s || 1) + 0.35;
          const dxT = x - gx;
          const dzT = z - gz;
          if (dxT * dxT + dzT * dzT < r * r) return true;
        }
        return false;
      };
      if (blockedByTree(nxPos, nzPos)) {
        if (!blockedByTree(nxPos, pos.z)) nzPos = pos.z;
        else if (!blockedByTree(pos.x, nzPos)) nxPos = pos.x;
        else { nxPos = pos.x; nzPos = pos.z; }
      }
      pos.x = nxPos;
      pos.z = nzPos;
      if (sprinting) {
        state.player.stamina = Math.max(0, state.player.stamina - SPRINT_DRAIN_PER_SEC * dt);
        lastSprintAt = time;
      }
    }
    if (!sprinting && time - lastSprintAt > 0.5) {
      state.player.stamina = Math.min(MAX_STAMINA, state.player.stamina + STAMINA_REGEN_PER_SEC * dt);
    }
    pos.y = heightAt(world, pos.x, pos.z);
    syncPos();
    mesh.position.x = pos.x;
    mesh.position.y = pos.y;
    mesh.position.z = pos.z;
    mesh.rotation.y = yaw;

    stepWalk(pose, moving ? speed : 0, dt);
    stepPunch(pose, dt, 0.45);
    applyPose(parts, pose, moving);

    if (camera) {
      const baseDist = 6;
      let camDist = baseDist;
      let cx = pos.x - Math.sin(yaw) * Math.cos(pitch) * camDist;
      let cz = pos.z - Math.cos(yaw) * Math.cos(pitch) * camDist;
      let cy = pos.y + 2.2 + Math.sin(pitch) * camDist;
      // Camera collision. The old check only pushed the camera when a
      // trunk stood within 1.5 metres of it, so a trunk or a canopy
      // between the camera and the player still hid the player. Now
      // the whole line from camera to player is tested against every
      // nearby tree, trunk radius near the ground and canopy radius
      // up high. A blocked line pulls the camera toward the player
      // until the line clears, then lifts it above the canopy.
      if (world && Array.isArray(world.gatherables)) {
        const eyeY = pos.y + 1.4;
        const segBlocked = (ax, az, ay) => {
          for (const node of world.gatherables) {
            if (node.kind !== 'tree' || !node.pos) continue;
            const s = node.s || 1;
            const dx = node.pos.x - pos.x;
            const dz = node.pos.z - pos.z;
            if (Math.hypot(dx, dz) > 14) continue;
            const segX = pos.x - ax;
            const segZ = pos.z - az;
            const len2 = segX * segX + segZ * segZ;
            if (len2 === 0) continue;
            let t = ((node.pos.x - ax) * segX + (node.pos.z - az) * segZ) / len2;
            t = Math.max(0, Math.min(1, t));
            const nearX = ax + segX * t;
            const nearZ = az + segZ * t;
            const d = Math.hypot(node.pos.x - nearX, node.pos.z - nearZ);
            const lineY = ay + (eyeY - ay) * t;
            const treeY = heightAt(world, node.pos.x, node.pos.z);
            const canopyR = 2.4 * s;
            const trunkR = 0.6 * s;
            if (lineY < treeY + 3.5 * s && d < trunkR + 0.4) return true;
            if (lineY >= treeY + 3 * s && lineY < treeY + 9 * s && d < canopyR) return true;
          }
          return false;
        };
        // A camera spot is unusable when the camera itself sits
        // inside a canopy cone or a trunk, even if the line to the
        // player clears. A camera inside a cone fills the whole
        // frame with dark green leaves, faded or not, because the
        // cone surrounds the lens. Those spots are rejected so the
        // high look-down fallback is used instead.
        const camInsideTree = (ax, az, ay) => {
          for (const node of world.gatherables) {
            if (node.kind !== 'tree' || !node.pos) continue;
            const s = node.s || 1;
            const d = Math.hypot(node.pos.x - ax, node.pos.z - az);
            const treeY = heightAt(world, node.pos.x, node.pos.z);
            if (d < 0.9 * s && ay > treeY && ay < treeY + 3.5 * s) return true;
            if (d < 2.4 * s && ay > treeY + 3 * s && ay < treeY + 9 * s) return true;
          }
          return false;
        };
        // Try candidate camera spots in order and keep the first
        // whose line to the player clears every tree. A straight
        // pull-in, a step sideways either way, and a high look-down
        // are all tried, because in a dense forest one sideways step
        // can land behind another tree. No candidate sits closer than
        // 4 metres: at 2 metres the player fills most of the frame
        // and the framing is unreadable, so the pull-in stops at 4.
        const candidates = [];
        for (let d = baseDist; d >= 4; d -= 0.5) candidates.push({ dist: d, side: 0, lift: 0 });
        for (const side of [4, -4]) {
          candidates.push({ dist: 4, side, lift: 1.3 });
          candidates.push({ dist: 4, side, lift: 2 });
        }
        candidates.push({ dist: 4, side: 0, lift: 10 });
        // The trunk case: the player stands pressed against a trunk, so
        // its own canopy sits on every camera line and the world fade
        // drops the whole canopy to 0.02. A line through faded canopy
        // reads clearly, so the close candidates are accepted even when
        // the line is geometrically blocked. Without this every candidate
        // is rejected and the fallback looks down from 14 metres, so
        // the player is a speck on a dark forest floor. The condition
        // matches the fade trigger in setCanopyFade, widened to the
        // distance a walking player actually stops at: the trunk blocks
        // movement at 0.55 * s + 0.35, and the measured walk case stopped
        // 1.4 m from a 1.37 scale trunk, outside the old 1.0 * s test.
        const onTrunk = (() => {
          for (const node of world.gatherables) {
            if (node.kind !== 'tree' || !node.pos) continue;
            const s = node.s || 1;
            if (Math.hypot(node.pos.x - pos.x, node.pos.z - pos.z) < 1.5 * s) return true;
          }
          return false;
        })();
        let placed = false;
        for (const c of candidates) {
          const px = Math.cos(yaw);
          const pz = -Math.sin(yaw);
          const nx = pos.x - Math.sin(yaw) * Math.cos(pitch) * c.dist + px * c.side;
          const nz = pos.z - Math.cos(yaw) * Math.cos(pitch) * c.dist + pz * c.side;
          const ny = pos.y + 2.2 + Math.sin(pitch) * c.dist + c.lift;
          // A camera inside a faded canopy still reads when the player
          // is pressed against a trunk, because the trunk fade drops
          // every canopy to near transparent. Rejecting those spots is
          // what stranded the walk case at the top-down fallback.
          if (camInsideTree(nx, nz, ny) && !onTrunk) continue;
          if (!segBlocked(nx, nz, ny) || onTrunk) {
            cx = nx; cz = nz; cy = ny; camDist = c.dist; placed = true;
            break;
          }
        }
        if (!placed) {
          if (onTrunk) {
            // Pressed against a trunk, take the close camera instead of
            // the top-down view. The trunk camera measured 6.69 m and
            // reads clearly, while the 14.56 m fallback leaves the
            // player a speck in a dark green wash.
            cx = pos.x - Math.sin(yaw) * Math.cos(pitch) * baseDist;
            cz = pos.z - Math.cos(yaw) * Math.cos(pitch) * baseDist;
            cy = pos.y + 2.2 + Math.sin(pitch) * baseDist;
            camDist = baseDist;
          } else {
            // Above the canopy tops, looking down at the player. A
            // camera below the canopy tops still looks through leaves.
            // The fallback keeps the 4 metre minimum distance too.
            cx = pos.x - Math.sin(yaw) * 4;
            cz = pos.z - Math.cos(yaw) * 4;
            cy = pos.y + 14;
          }
        }
      }
      if (camera.position && typeof camera.position.set === 'function') camera.position.set(cx, cy, cz);
      else { camera.position.x = cx; camera.position.y = cy; camera.position.z = cz; }
      if (typeof camera.lookAt === 'function') {
        if (THREE && THREE.Vector3) camera.lookAt(new THREE.Vector3(pos.x, pos.y + 1.4, pos.z));
        else if (camera.lookAt.length >= 1) camera.lookAt({ x: pos.x, y: pos.y + 1.4, z: pos.z });
      }
    }

    if (input.weaponAttack) {
      attack(input.weaponAttack);
    } else if (input.attack) {
      // A carcass in range is butchered first. E is the interact key,
      // and butchery is the only UI path to the hunt drops.
      if (nearestCarcass()) {
        const res = butcherCarcass();
        emit(bus, res.ok ? 'butchered-ui' : 'butcher-failed', { ok: res.ok, reason: res.reason, drops: res.drops || null });
        return { pos: { ...pos }, stamina: state.player.stamina, yaw, sprinting, moving, crouched, noise };
      }
      const target = nearestGatherable(GATHER_RANGE);
      if (target) gather(target);
      else if (nearRiverForWater()) {
        const res = collectWater();
        emit(bus, 'water-collect', { ok: res.ok, reason: res.reason });
      }
      else if (ownsWeapon(state, 'spear')) attack('spear');
      else if (ownsWeapon(state, 'bow')) attack('bow');
      else emit(bus, 'player-attack', { pos: { ...pos }, range: GATHER_RANGE });
    }
    return { pos: { ...pos }, stamina: state.player.stamina, yaw, sprinting, moving, crouched, noise };
  }

  // Hunting attack. Spear is short range and always hits in range. Bow
  // reaches 18 m, consumes one arrow per shot, and hits on a roll against
  // the bow skill. target is an animal record with a pos, or null to pick
  // the nearest animal from opts.animals. A shot with no target in range
  // is a miss. It still costs stamina and alerts nearby animals.
  function nearestAnimal(maxDist) {
    const herd = opts.animals;
    if (!herd || !Array.isArray(herd.animals)) return null;
    let best = null;
    let bestD = maxDist;
    for (const a of herd.animals) {
      if (!a || !a.pos) continue;
      const d = Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z);
      if (d < bestD) { best = a; bestD = d; }
    }
    return best;
  }

  function attack(weapon, target) {
    const def = weaponDef(weapon);
    if (!def) return { ok: false, hit: false, damage: 0, reason: 'unknown-weapon' };
    if (!ownsWeapon(state, weapon)) return { ok: false, hit: false, damage: 0, reason: `no-${weapon}` };
    const toolId = weapon === 'spear' ? 'wooden-spear' : 'bow';
    if (!toolUsable(state, toolId)) return { ok: false, hit: false, damage: 0, reason: 'tool-broken' };
    if (staminaLocked()) return { ok: false, hit: false, damage: 0, reason: 'exhausted' };
    if (state.player.stamina < def.stamina) return { ok: false, hit: false, damage: 0, reason: 'exhausted' };
    const lastAt = attackCooldowns.get(weapon) ?? -Infinity;
    if (time - lastAt < def.cooldownSec) return { ok: false, hit: false, damage: 0, reason: 'cooling-down' };
    if (def.arrows && (state.inv[def.arrows] || 0) <= 0) {
      return { ok: false, hit: false, damage: 0, reason: 'no-arrows' };
    }
    const resolved = target || nearestAnimal(def.range);
    state.player.stamina = Math.max(0, state.player.stamina - def.stamina);
    attackCooldowns.set(weapon, time);
    if (def.arrows) state.inv[def.arrows] -= 1;
    // Every spear throw and bow shot costs 1 durability. At 0 the tool
    // breaks and the flag clears, so the next attack reports no weapon.
    spendTool(toolId, weapon === 'spear' ? 'hasSpear' : 'hasBow');
    startPunch(pose);
    emit(bus, 'player-attack', { weapon, pos: { ...pos }, range: def.range });
    if (!resolved) {
      emit(bus, 'attack-miss', { weapon, pos: { ...pos }, range: def.range });
      return { ok: true, hit: false, damage: 0, reason: 'miss' };
    }
    const p = resolved.pos;
    const dist = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (dist > def.range) {
      emit(bus, 'attack-miss', { weapon, pos: { ...pos }, range: def.range });
      return { ok: true, hit: false, damage: 0, reason: 'miss' };
    }
    const hit = rollHit(weapon, state, rng());
    if (!hit) {
      emit(bus, 'attack-miss', { weapon, pos: { ...pos }, range: def.range, targetId: resolved.id });
      return { ok: true, hit: false, damage: 0, reason: 'miss', targetId: resolved.id };
    }
    if (opts.animals && typeof opts.animals.damage === 'function' && opts.animals.animals.includes(resolved)) {
      const outcome = opts.animals.damage(resolved, def.damage);
      // The world hit and the systems hunt are one hunt. A hit awards
      // the 10 hunting XP, a kill records the counters, the bestiary,
      // and the kill XP through the systems hunt. Drops stay with the
      // carcass, so the player butchers it for meat, hide, and bone.
      const huntingApi = opts.systems && opts.systems.hunting;
      if (huntingApi) {
        if (outcome.down && typeof huntingApi.recordWorldKill === 'function') huntingApi.recordWorldKill(resolved.species);
        else if (typeof huntingApi.recordWorldHit === 'function') huntingApi.recordWorldHit();
      }
      emit(bus, 'attack-hit', { weapon, targetId: resolved.id, damage: def.damage, down: outcome.down, applied: true });
      return { ok: true, hit: true, damage: def.damage, reason: 'hit', targetId: resolved.id, down: outcome.down };
    }
    emit(bus, 'attack-hit', { weapon, targetId: resolved.id, damage: def.damage });
    return { ok: true, hit: true, damage: def.damage, reason: 'hit', targetId: resolved.id };
  }

  // Farming. Plots live on state.farm. Growth takes days and needs daily
  // water. Winter stops outdoor growth. Day advance runs from update()
  // when state.day changes. Stamina costs follow farming.js.
  let nextPlotId = 1;
  let lastDay = state.day ?? 1;
  let fishing = freshFishing(opts.fishStock);

  function soilTillable(x, z) {
    if (!world) return true;
    if (typeof world.isTillable === 'function') return world.isTillable(x, z);
    if (typeof world.tillableAt === 'function') return world.tillableAt(x, z);
    return true;
  }

  function till(x, z) {
    const d = Math.hypot(x - pos.x, z - pos.z);
    if (d > TILL_RANGE) return { ok: false, reason: 'out-of-range' };
    if (staminaLocked()) return { ok: false, reason: 'exhausted' };
    if (state.player.stamina < TILL_STAMINA) return { ok: false, reason: 'exhausted' };
    if (!soilTillable(x, z)) return { ok: false, reason: 'not-tillable' };
    if (state.farm.some((p) => Math.hypot(p.pos.x - x, p.pos.z - z) < 1)) {
      return { ok: false, reason: 'already-tilled' };
    }
    state.player.stamina = Math.max(0, state.player.stamina - TILL_STAMINA);
    const plot = freshPlot(`plot-${nextPlotId}`, x, z);
    nextPlotId += 1;
    state.farm.push(plot);
    if (skillsApi && typeof skillsApi.award === 'function') skillsApi.award('farming', 'till');
    emit(bus, 'farm-till', { plotId: plot.id, pos: { ...plot.pos } });
    return { ok: true, plot, reason: 'tilled' };
  }

  function plant(plotId, seedId) {
    const plot = state.farm.find((p) => p.id === plotId);
    if (!plot) return { ok: false, reason: 'unknown-plot' };
    if (staminaLocked()) return { ok: false, reason: 'exhausted' };
    if (state.player.stamina < PLANT_STAMINA) return { ok: false, reason: 'exhausted' };
    const res = plantSeed(plot, seedId, state.inv);
    if (!res.ok) return res;
    state.player.stamina = Math.max(0, state.player.stamina - PLANT_STAMINA);
    state.farm[state.farm.indexOf(plot)] = res.plot;
    // The plant-crop quest counts this flag. The systems farming path
    // sets it too; the player path is the one the UI uses, so it sets
    // it here as well.
    state.flags.cropsPlanted = (state.flags.cropsPlanted || 0) + 1;
    if (skillsApi && typeof skillsApi.award === 'function') skillsApi.award('farming', 'plant');
    emit(bus, 'farm-plant', { plotId, seed: seedId });
    return res;
  }

  function water(plotId) {
    const plot = state.farm.find((p) => p.id === plotId);
    if (!plot) return { ok: false, reason: 'unknown-plot' };
    if (staminaLocked()) return { ok: false, reason: 'exhausted' };
    if (state.player.stamina < WATER_STAMINA) return { ok: false, reason: 'exhausted' };
    const res = waterPlot(plot, state.inv);
    if (!res.ok) return res;
    state.player.stamina = Math.max(0, state.player.stamina - WATER_STAMINA);
    state.farm[state.farm.indexOf(plot)] = res.plot;
    if (skillsApi && typeof skillsApi.award === 'function') skillsApi.award('farming', 'water');
    emit(bus, 'farm-water', { plotId });
    return res;
  }

  function harvest(plotId) {
    const plot = state.farm.find((p) => p.id === plotId);
    if (!plot) return { ok: false, yielded: {}, reason: 'unknown-plot' };
    if (staminaLocked()) return { ok: false, yielded: {}, reason: 'exhausted' };
    if (state.player.stamina < HARVEST_STAMINA) return { ok: false, yielded: {}, reason: 'exhausted' };
    const res = harvestPlot(plot, state.inv);
    if (!res.ok) return res;
    state.player.stamina = Math.max(0, state.player.stamina - HARVEST_STAMINA);
    state.farm[state.farm.indexOf(plot)] = res.plot;
    if (skillsApi && typeof skillsApi.award === 'function') skillsApi.award('farming', 'harvest');
    emit(bus, 'farm-harvest', { plotId, yielded: res.yielded, inv: { ...state.inv } });
    emit(bus, 'inventory-changed', { yielded: res.yielded, inv: { ...state.inv } });
    return res;
  }

  function advanceFarmDay(season) {
    const s = season || state.season || 'spring';
    state.farm = state.farm.map((p) => advancePlotDay(p, s));
    fishing = advanceFishingDay(fishing);
    emit(bus, 'farm-day', { day: state.day, season: s });
    return state.farm;
  }

  // Fishing. Cast only at a river spot. The world reports river distance
  // or fishing spots when it can. With no river info available the cast
  // is allowed, so the action still works before the world lane lands.
  function nearRiver(x, z) {
    if (!world) return null;
    if (typeof world.riverDistance === 'function') return world.riverDistance(x, z) < 6;
    if (typeof world.heightmap?.riverDistance === 'function') return world.heightmap.riverDistance(x, z) < 6;
    if (Array.isArray(world.fishingSpots)) {
      return world.fishingSpots.some((s) => Math.hypot((s.x ?? s.pos?.x ?? 0) - x, (s.z ?? s.pos?.z ?? 0) - z) < 3);
    }
    if (typeof world.biomeAt === 'function') return world.biomeAt(x, z) === 'river';
    if (typeof world.heightmap?.biomeAt === 'function') return world.heightmap.biomeAt(x, z) === 'river';
    return null;
  }

  function castFishing() {
    const near = nearRiver(pos.x, pos.z);
    if (near === false) return { ok: false, reason: 'not-at-river' };
    if (staminaLocked()) return { ok: false, reason: 'exhausted' };
    if (state.player.stamina < CAST_STAMINA) return { ok: false, reason: 'exhausted' };
    if (!toolUsable(state, 'fishing-rod')) return { ok: false, reason: 'no-rod' };
    const res = castLine(fishing, BITE_MIN_SEC + rng() * (BITE_MAX_SEC - BITE_MIN_SEC));
    if (!res.ok) return res;
    fishing = res.fishing;
    state.player.stamina = Math.max(0, state.player.stamina - CAST_STAMINA);
    spendTool('fishing-rod', 'hasFishingRod');
    if (skillsApi && typeof skillsApi.award === 'function') skillsApi.award('fishing', 'cast');
    emit(bus, 'fish-cast', { pos: { ...pos } });
    return { ok: true, reason: 'cast' };
  }

  function reelInFishing() {
    const res = reelInLine(fishing);
    fishing = res.fishing;
    if (res.ok && res.caught) {
      state.inv[res.caught] = (state.inv[res.caught] || 0) + 1;
      // The Catch a Fish quest counts this flag. The live reel path is
      // the one the UI uses, so it increments the flag here. The
      // systems catchFish does the same for its own path.
      state.flags.fishCaught = (state.flags.fishCaught || 0) + 1;
      if (skillsApi && typeof skillsApi.award === 'function') skillsApi.award('fishing', 'catch');
      emit(bus, 'fish-caught', { caught: res.caught, inv: { ...state.inv } });
      emit(bus, 'inventory-changed', { yielded: { [res.caught]: 1 }, inv: { ...state.inv } });
    } else {
      emit(bus, 'fish-missed', { reason: res.reason });
    }
    return res;
  }

  // Sleep. Bed restores 80 sleep. Rough ground restores 30 and costs 20
  // warmth on waking. See sleep.js for the numbers.
  function sleep(kind) {
    const res = sleepNight(state, kind);
    if (res.ok) emit(bus, 'sleep', { kind: res.kind, restored: res.restored, coldPenalty: res.coldPenalty });
    return res;
  }

  function dispose() {
    if (scene && typeof scene.remove === 'function') scene.remove(mesh);
  }

  const player = {
    mesh,
    parts,
    get position() { return pos; },
    get stamina() { return state.player.stamina; },
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    get crouched() { return crouched; },
    get noise() { return noise; },
    // A node is depleted once its remaining yield stock is gone. The
    // nearest-node helper skips depleted nodes so a gather loop moves on
    // instead of punching the same empty rock forever.
    isNodeDepleted: (id) => {
      const p = progressByNode.get(id);
      return !!p && p.stockLeft <= 0;
    },
    update,
    gather,
    collectWater,
    nearRiverForWater,
    nearestCarcass,
    nearestCarcassInfo,
    butcherCarcass,
    attack,
    spearAttack: (target) => attack('spear', target),
    bowAttack: (target) => attack('bow', target),
    till,
    plant,
    water,
    harvest,
    advanceFarmDay,
    castFishing,
    reelInFishing,
    sleep,
    get fishing() { return fishing; },
    get farm() { return state.farm; },
    findTarget: nearestGatherable,
    listGatherables,
    dispose,
  };
  return player;
}
