// Node tests for the animals lane. Run with: node src/animals/animals.test.mjs
// No THREE, no DOM, no browser. Stub scene and a flat fake world.
import assert from 'node:assert/strict';
import { createAnimals } from './index.js';
import { stepAnimal, freshAnimal } from './states.js';
import { SPECIES } from './species.js';

let passed = 0;
let failed = 0;
let total = 0;
function check(name, fn) {
  total += 1;
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL ${name}: ${err.message}`);
    process.exitCode = 1;
  }
}

function stubScene() {
  return { added: [], add(m) { this.added.push(m); }, remove(m) { this.added = this.added.filter((x) => x !== m); } };
}

function freshState() {
  return {
    seed: 1337,
    day: 1,
    season: 'spring',
    player: { pos: [0, 0, 0], stamina: 100, health: 100 },
    inv: {},
    flags: {},
  };
}

const flatWorld = { heightAt: () => 0 };
const rng = () => 0.5;

check('at least 5 animals spawn', () => {
  const herd = createAnimals(stubScene(), freshState(), flatWorld, {});
  assert.ok(herd.animals.length >= 5);
  assert.equal(herd.animals.length, 22);
});

check('all five species spawn', () => {
  const herd = createAnimals(stubScene(), freshState(), flatWorld, {});
  const species = new Set(herd.animals.map((a) => a.species));
  for (const s of ['cow', 'sheep', 'pig', 'horse', 'llama']) assert.ok(species.has(s));
});

check('animals wander toward a target', () => {
  const state = freshState();
  state.player.pos = [100, 0, 100];
  const herd = createAnimals(stubScene(), state, flatWorld, {});
  const a = herd.animals[0];
  a.state = 'wander';
  a.stateTime = 0;
  a.target = { x: a.pos.x + 10, z: a.pos.z };
  const before = { ...a.pos };
  herd.update(1);
  assert.ok(Math.abs(a.pos.x - before.x) > 0.5);
});

check('animals graze then return to idle', () => {
  const state = freshState();
  state.player.pos = [100, 0, 100];
  const herd = createAnimals(stubScene(), state, flatWorld, {});
  const a = herd.animals[0];
  a.state = 'graze';
  a.stateTime = 0;
  a.grazeFor = 1;
  herd.update(0.5);
  assert.equal(a.state, 'graze');
  herd.update(1);
  assert.equal(a.state, 'idle');
});

check('flee triggers inside radius', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, {});
  const a = herd.animals.find((x) => x.species === 'sheep');
  state.player.pos = [a.pos.x + 2, 0, a.pos.z];
  herd.update(0.1);
  assert.equal(a.state, 'flee');
});

check('graze resumes after flee ends', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, {});
  const a = herd.animals.find((x) => x.species === 'sheep');
  state.player.pos = [a.pos.x + 2, 0, a.pos.z];
  herd.update(0.1);
  assert.equal(a.state, 'flee');
  state.player.pos = [a.pos.x + 100, 0, a.pos.z + 100];
  let next = a.state;
  for (let i = 0; i < 60 && next === 'flee'; i++) {
    herd.update(0.1);
    next = a.state;
  }
  assert.equal(next, 'graze');
});

check('llama lets a slow player approach without fleeing', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, {});
  const a = herd.animals.find((x) => x.species === 'llama');
  state.player.pos = [a.pos.x + 4, 0, a.pos.z];
  herd.update(0);
  herd.update(0.1);
  assert.notEqual(a.state, 'flee');
  state.player.pos = [a.pos.x + 1, 0, a.pos.z];
  herd.update(0.1);
  assert.equal(a.state, 'flee');
});

check('llama flees from a fast player at range', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, {});
  const a = herd.animals.find((x) => x.species === 'llama');
  state.player.pos = [a.pos.x + 50, 0, a.pos.z];
  herd.update(0);
  state.player.pos = [a.pos.x + 4, 0, a.pos.z];
  herd.update(0.1);
  assert.equal(a.state, 'flee');
});

check('horse chases when provoked instead of fleeing at once', () => {
  const state = freshState();
  state.player.pos = [100, 0, 100];
  const herd = createAnimals(stubScene(), state, flatWorld, {});
  const a = herd.animals.find((x) => x.species === 'horse');
  herd.provoke(a);
  herd.update(0.1);
  assert.equal(a.state, 'chase');
  let next = a.state;
  for (let i = 0; i < 60 && next === 'chase'; i++) {
    herd.update(0.1);
    next = a.state;
  }
  assert.equal(next, 'flee');
});

check('pure state machine flees then grazes', () => {
  const a = freshAnimal('t1', 'sheep', SPECIES.sheep, 0, 0, 0, rng);
  let events = stepAnimal(a, { dt: 0.1, playerPos: { x: 2, z: 0 }, playerSpeed: 0, attacked: false, rng, home: { x: 0, z: 0, r: 40 } });
  assert.equal(a.state, 'flee');
  assert.ok(events.includes('flee'));
  events = stepAnimal(a, { dt: 4, playerPos: { x: 100, z: 100 }, playerSpeed: 0, attacked: false, rng, home: { x: 0, z: 0, r: 40 } });
  assert.equal(a.state, 'graze');
});

check('damage lowers hp and a kill emits drops', () => {
  const state = freshState();
  const events = [];
  const bus = { emit: (n, p) => events.push([n, p]), on: () => {} };
  const herd = createAnimals(stubScene(), state, flatWorld, { bus });
  const a = herd.animals.find((x) => x.species === 'cow');
  const hit = herd.damage(a, 4);
  assert.equal(hit.ok, true);
  assert.equal(hit.hp, 6);
  const kill = herd.damage(a, 6);
  assert.equal(kill.down, true);
  assert.deepEqual(kill.drops, { meat_raw: 2, hide: 1, bone: 1 });
  assert.ok(!herd.animals.includes(a));
  assert.ok(events.some(([n, p]) => n === 'animal-down' && p.drops.meat_raw === 2));
});

check('meshFactory swaps the procedural mesh', () => {
  const state = freshState();
  const custom = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
  const herd = createAnimals(stubScene(), state, flatWorld, {
    herd: ['pig'],
    meshFactory: () => ({ group: custom, parts: {} }),
  });
  assert.equal(herd.animals[0].mesh, custom);
});

check('animals stay on heightAt terrain', () => {
  const state = freshState();
  state.player.pos = [100, 0, 100];
  const world = { heightAt: (x, z) => 2 + Math.sin(x * 0.1) };
  const herd = createAnimals(stubScene(), state, world, {});
  const a = herd.animals[0];
  a.state = 'wander';
  a.target = { x: a.pos.x + 5, z: a.pos.z };
  herd.update(0.5);
  assert.equal(a.pos.y, world.heightAt(a.pos.x, a.pos.z));
});

check('population cap blocks a fifth deer', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['deer'] });
  assert.equal(herd.addAnimal('deer', 5, 5).species, 'deer');
  assert.equal(herd.addAnimal('deer', 6, 5).species, 'deer');
  assert.equal(herd.addAnimal('deer', 7, 5).species, 'deer');
  assert.equal(herd.addAnimal('deer', 8, 5), null);
  assert.equal(herd.animals.filter((a) => a.species === 'deer').length, 4);
});

check('respawn takes days and stays 60 metres from the player', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['deer'] });
  const a = herd.animals[0];
  herd.damage(a, 10);
  assert.equal(herd.animals.length, 0);
  assert.equal(herd.respawnQueue.length, 1);
  state.day = 2;
  herd.update(0.1);
  assert.equal(herd.animals.length, 0);
  state.day = 10;
  herd.update(0.1);
  assert.equal(herd.animals.length, 1);
  const back = herd.animals[0];
  const d = Math.hypot(back.pos.x - state.player.pos[0], back.pos.z - state.player.pos[2]);
  assert.ok(d >= 60);
});

check('winter halves the deer cap to 2', () => {
  const state = freshState();
  state.season = 'winter';
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['deer'] });
  assert.equal(herd.addAnimal('deer', 5, 5).species, 'deer');
  assert.equal(herd.addAnimal('deer', 6, 5), null);
  assert.equal(herd.animals.filter((a) => a.species === 'deer').length, 2);
});

check('winter delays respawn by 2 extra days', () => {
  const state = freshState();
  state.season = 'winter';
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['deer'] });
  herd.damage(herd.animals[0], 10);
  const atDay = herd.respawnQueue[0].atDay;
  assert.ok(atDay >= 1 + 2 + 2);
});

check('deer enters alert inside alert radius but outside flee radius', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['deer'] });
  const a = herd.animals[0];
  state.player.pos = [a.pos.x + 15, 0, a.pos.z];
  herd.update(0);
  herd.update(0.1);
  assert.equal(a.state, 'alert');
});

check('boar attacks at close range and hurts the player', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['boar'] });
  const a = herd.animals[0];
  state.player.pos = [a.pos.x + 1.5, 0, a.pos.z];
  herd.update(0);
  herd.update(0.1);
  assert.equal(a.state, 'attack');
  herd.update(1.2);
  assert.ok(state.player.health < 100);
  assert.equal(state.player.health, 92);
});

check('crouched player alerts later than a standing player', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['deer'] });
  const a = herd.animals[0];
  state.player.pos = [a.pos.x + 12, 0, a.pos.z];
  state.player.crouched = true;
  herd.update(0);
  herd.update(0.1);
  assert.notEqual(a.state, 'flee');
  assert.notEqual(a.state, 'alert');
  state.player.crouched = false;
  herd.update(0.1);
  assert.equal(a.state, 'alert');
});

check('wandering animals leave signs the player can spot', () => {
  const state = freshState();
  state.player.pos = [100, 0, 100];
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['deer'] });
  const a = herd.animals[0];
  a.state = 'wander';
  a.target = { x: a.pos.x + 20, z: a.pos.z };
  for (let i = 0; i < 30; i++) herd.update(0.5);
  const signs = herd.getSigns(a.pos, 15);
  assert.ok(signs.length >= 1);
  assert.equal(signs[0].species, 'deer');
  assert.ok(signs[0].ageSec >= 0);
});

check('butcher grants meat hide bone only in range', () => {
  const state = freshState();
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['deer'] });
  const a = herd.animals[0];
  const kill = herd.damage(a, 10);
  assert.equal(kill.down, true);
  assert.equal(herd.carcasses.length, 1);
  const carcassId = kill.carcassId;
  assert.equal(herd.butcher(carcassId, { x: 100, z: 100 }).reason, 'out-of-range');
  const res = herd.butcher(carcassId, { x: a.pos.x, z: a.pos.z });
  assert.equal(res.ok, true);
  assert.deepEqual(res.drops, { meat_raw: 2, hide: 1, bone: 1 });
  assert.equal(state.inv.meat_raw, 2);
  assert.equal(state.inv.hide, 1);
  assert.equal(state.inv.bone, 1);
  assert.equal(herd.carcasses.length, 0);
});

check('missed hit nearby makes a passive animal flee', () => {
  const state = freshState();
  const events = [];
  const bus = { emit: (n, p) => events.push([n, p]), on: (n, h) => { bus._h = bus._h || {}; bus._h[n] = h; } };
  const herd = createAnimals(stubScene(), state, flatWorld, { herd: ['rabbit'], bus });
  const a = herd.animals[0];
  state.player.pos = [a.pos.x + 11, 0, a.pos.z];
  herd.update(0);
  herd.update(0.1);
  assert.equal(a.state, 'alert');
  bus._h['attack-miss']({ pos: { x: a.pos.x + 2, z: a.pos.z }, range: 2.5 });
  herd.update(0.1);
  assert.equal(a.state, 'flee');
});

console.log(`${passed} of ${total} animal checks passed`);
if (failed > 0) console.log(`${failed} animal checks failed`);
