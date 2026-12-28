// Node tests for the player lane. Run with: node src/player/player.test.mjs
// No THREE, no DOM, no browser. Stub scene and a flat fake world.
// Each check prints PASS or FAIL and the process exits nonzero on failure.
import assert from 'node:assert/strict';
import { createPlayer } from './index.js';
import { applyGatherHit, freshProgress } from './gather.js';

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
    player: { pos: { x: 0, y: 0, z: 0 }, stamina: 100, sleep: 100, warmth: 100, health: 100 },
    inv: {},
    flags: { hasAxe: false },
    tools: {},
    skills: { hunting: { xp: 0, level: 0 } },
    quests: {},
    buildings: [],
    farm: [],
  };
}

const flatWorld = { heightAt: () => 0 };

check('punch yields 1 wood per 3 hits bare handed', () => {
  let p = freshProgress('tree');
  let out = applyGatherHit('tree', p, false);
  assert.equal(out.reason, 'hit');
  assert.deepEqual(out.yielded, {});
  out = applyGatherHit('tree', out.progress, false);
  assert.equal(out.reason, 'hit');
  out = applyGatherHit('tree', out.progress, false);
  assert.equal(out.reason, 'yield');
  assert.deepEqual(out.yielded, { wood: 1 });
});

check('axe yields 1 wood per hit', () => {
  const out = applyGatherHit('tree', freshProgress('tree'), true);
  assert.equal(out.reason, 'yield');
  assert.deepEqual(out.yielded, { wood: 1 });
});

check('tree depletes after 3 yields', () => {
  let p = freshProgress('tree');
  let yields = 0;
  for (let i = 0; i < 12; i++) {
    const out = applyGatherHit('tree', p, true);
    p = out.progress;
    if (out.reason === 'yield') yields += 1;
    if (out.depleted) break;
  }
  assert.equal(yields, 3);
  const out = applyGatherHit('tree', p, true);
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'depleted');
});

check('stone pick yields 1 stone in one hit', () => {
  const out = applyGatherHit('stone', freshProgress('stone'), false);
  assert.equal(out.reason, 'yield');
  assert.deepEqual(out.yielded, { stone: 1 });
});

check('bush and leaf spine yield fibre and seeds', () => {
  assert.deepEqual(applyGatherHit('bush', freshProgress('bush'), false).yielded, { fibre: 1, seed_berry: 1 });
  assert.deepEqual(applyGatherHit('leaf', freshProgress('leaf'), false).yielded, { fibre: 1, leaf: 1, seed_wheat: 1 });
});

check('player punch puts wood in state.inv.wood and emits gather', () => {
  const state = freshState();
  const events = [];
  const bus = { emit: (n, p) => events.push([n, p]) };
  const world = { heightAt: () => 0, gatherables: [{ kind: 'tree', id: 't1', pos: { x: 1, y: 0, z: 0 } }] };
  const player = createPlayer(stubScene(), state, world, { bus });
  player.update(1, {});
  assert.equal(player.gather(world.gatherables[0]).reason, 'hit');
  player.update(1, {});
  assert.equal(player.gather(world.gatherables[0]).reason, 'hit');
  player.update(1, {});
  const res = player.gather(world.gatherables[0]);
  assert.equal(res.reason, 'yield');
  assert.equal(state.inv.wood, 1);
  assert.ok(events.some(([n, p]) => n === 'gather' && p.yielded.wood === 1));
});

check('player punch costs 5 stamina per hit', () => {
  const state = freshState();
  const world = { heightAt: () => 0, gatherables: [{ kind: 'tree', id: 't1', pos: { x: 1, y: 0, z: 0 } }] };
  const player = createPlayer(stubScene(), state, world, {});
  player.gather(world.gatherables[0]);
  assert.equal(state.player.stamina, 95);
});

check('player cannot punch when exhausted', () => {
  const state = freshState();
  state.player.stamina = 4;
  const world = { heightAt: () => 0, gatherables: [{ kind: 'tree', id: 't1', pos: { x: 1, y: 0, z: 0 } }] };
  const player = createPlayer(stubScene(), state, world, {});
  assert.equal(player.gather(world.gatherables[0]).reason, 'exhausted');
});

check('player cannot gather out of range', () => {
  const state = freshState();
  const world = { heightAt: () => 0, gatherables: [{ kind: 'tree', id: 't1', pos: { x: 50, y: 0, z: 0 } }] };
  const player = createPlayer(stubScene(), state, world, {});
  assert.equal(player.gather(world.gatherables[0]).reason, 'out-of-range');
});

check('picking a stone yields stone', () => {
  const state = freshState();
  const world = { heightAt: () => 0, gatherables: [{ kind: 'stone', id: 's1', pos: { x: 1, y: 0, z: 0 } }] };
  const player = createPlayer(stubScene(), state, world, {});
  const res = player.gather(world.gatherables[0]);
  assert.equal(res.reason, 'yield');
  assert.equal(state.inv.stone, 1);
});

check('sprint drains stamina and rest regens it', () => {
  const state = freshState();
  const player = createPlayer(stubScene(), state, flatWorld, {});
  const sprint = player.update(1, { keys: new Set(['KeyW', 'ShiftLeft']) });
  assert.equal(sprintingCheck(sprint), true);
  assert.equal(state.player.stamina, 90);
  player.update(1, { keys: new Set() });
  player.update(1, { keys: new Set() });
  assert.ok(state.player.stamina > 90);
  function sprintingCheck(s) { return s.sprinting; }
});

check('player stays on heightAt terrain', () => {
  const state = freshState();
  const world = { heightAt: (x, z) => 3 + Math.sin(x) };
  const player = createPlayer(stubScene(), state, world, {});
  player.update(0.5, { keys: new Set(['KeyW']) });
  assert.equal(state.player.pos.y, world.heightAt(state.player.pos.x, state.player.pos.z));
});

check('WASD moves the player forward', () => {
  const state = freshState();
  const player = createPlayer(stubScene(), state, flatWorld, {});
  const before = { ...state.player.pos };
  player.update(1, { keys: new Set(['KeyW']) });
  assert.ok(Math.hypot(state.player.pos.x - before.x, state.player.pos.z - before.z) > 3);
});

check('walking into a tree trunk stops at the trunk', () => {
  const state = freshState();
  const world = { heightAt: () => 0, gatherables: [{ kind: 'tree', id: 'tree-0', pos: { x: 0, z: -3 }, s: 1 }] };
  const player = createPlayer(stubScene(), state, world, {});
  player.update(1, { keys: new Set(['KeyW']) });
  const d = Math.hypot(state.player.pos.x - 0, state.player.pos.z - (-3));
  assert.ok(state.player.pos.z < -1, 'player moved toward the tree');
  assert.ok(d >= 0.9, `player stopped at trunk radius, distance ${d}`);
});

check('a stone node reports depleted after its stock is picked', () => {
  const state = freshState();
  const player = createPlayer(stubScene(), state, flatWorld, {});
  const stone = { kind: 'stone', id: 'stone-0', pos: { x: 0, z: -1 } };
  // Stock is 2. Cooldown is 0.5s, so advance the clock between hits.
  player.update(1, {});
  assert.deepEqual(player.gather(stone).yielded, { stone: 1 });
  player.update(1, {});
  assert.deepEqual(player.gather(stone).yielded, { stone: 1 });
  assert.equal(player.isNodeDepleted('stone-0'), true);
});

check('core array pos [x,y,z] stays in sync after movement', () => {
  const state = freshState();
  state.player.pos = [0, 0, 0];
  const player = createPlayer(stubScene(), state, flatWorld, {});
  player.update(1, { keys: new Set(['KeyW']) });
  assert.ok(Array.isArray(state.player.pos));
  assert.ok(state.player.pos[2] !== 0 || state.player.pos[0] !== 0);
  assert.equal(state.player.pos[1], 0);
});

check('axe chop costs 1 stone axe durability per hit', () => {
  const state = freshState();
  state.flags.hasAxe = true;
  const world = { heightAt: () => 0, gatherables: [{ kind: 'tree', id: 't1', pos: { x: 1, y: 0, z: 0 } }] };
  const player = createPlayer(stubScene(), state, world, {});
  player.gather(world.gatherables[0]);
  assert.equal(state.tools['stone-axe'].durability, 39);
  player.update(1, {});
  player.gather(world.gatherables[0]);
  assert.equal(state.tools['stone-axe'].durability, 38);
});

check('spear throw costs 1 durability and breaks at 0', () => {
  const state = freshState();
  state.flags.hasSpear = true;
  state.tools['wooden-spear'] = { durability: 1 };
  const herd = { animals: [{ id: 'a1', pos: { x: 1, y: 0, z: 0 }, hp: 10 }], damage(a, d) { a.hp -= d; return { ok: true, hp: a.hp, down: a.hp <= 0 }; } };
  const events = [];
  const bus = { emit: (n, p) => events.push([n, p]) };
  const player = createPlayer(stubScene(), state, flatWorld, { bus, animals: herd });
  const res = player.spearAttack();
  assert.equal(res.hit, true);
  assert.equal(state.tools['wooden-spear'].durability, 0);
  assert.equal(state.flags.hasSpear, false);
  assert.ok(events.some(([n]) => n === 'tool-broke'));
  const again = player.spearAttack();
  assert.equal(again.reason, 'no-spear');
});

check('bow shot consumes one arrow and one bow durability', () => {
  const state = freshState();
  state.flags.hasBow = true;
  state.inv.arrow = 2;
  state.tools.bow = { durability: 60 };
  const herd = { animals: [{ id: 'a1', pos: { x: 5, y: 0, z: 0 }, hp: 10 }], damage(a, d) { a.hp -= d; return { ok: true, hp: a.hp, down: a.hp <= 0 }; } };
  const player = createPlayer(stubScene(), state, flatWorld, { animals: herd, rng: () => 0.1 });
  const res = player.bowAttack();
  assert.equal(res.hit, true);
  assert.equal(state.inv.arrow, 1);
  assert.equal(state.tools.bow.durability, 59);
});

check('bow misses without arrows', () => {
  const state = freshState();
  state.flags.hasBow = true;
  const player = createPlayer(stubScene(), state, flatWorld, {});
  assert.equal(player.bowAttack().reason, 'no-arrows');
});

check('bow accuracy rises with hunting level', () => {
  const state = freshState();
  state.flags.hasBow = true;
  state.inv.arrow = 5;
  state.skills.hunting.level = 0;
  const herd = { animals: [{ id: 'a1', pos: { x: 5, y: 0, z: 0 }, hp: 10 }], damage(a, d) { a.hp -= d; return { ok: true, hp: a.hp, down: a.hp <= 0 }; } };
  const low = createPlayer(stubScene(), state, flatWorld, { animals: herd, rng: () => 0.6 });
  assert.equal(low.bowAttack().hit, false);
  state.skills.hunting.level = 4;
  state.inv.arrow = 5;
  const high = createPlayer(stubScene(), state, flatWorld, { animals: herd, rng: () => 0.6 });
  assert.equal(high.bowAttack().hit, true);
});

check('stamina lock blocks gather at 0 until above 20', () => {
  const state = freshState();
  const world = { heightAt: () => 0, gatherables: [{ kind: 'tree', id: 't1', pos: { x: 1, y: 0, z: 0 } }] };
  const player = createPlayer(stubScene(), state, world, {});
  for (let i = 0; i < 10; i++) player.update(1, { keys: new Set(['KeyW', 'ShiftLeft']) });
  assert.equal(state.player.stamina, 0);
  state.player.pos = { x: 0, y: 0, z: 0 };
  player.update(0.1, { keys: new Set() });
  assert.equal(player.gather(world.gatherables[0]).reason, 'exhausted');
  player.update(1, { keys: new Set() });
  assert.equal(player.gather(world.gatherables[0]).reason, 'exhausted');
  player.update(1, { keys: new Set() });
  player.update(1, { keys: new Set() });
  assert.ok(state.player.stamina > 20);
  assert.equal(player.gather(world.gatherables[0]).reason, 'hit');
});

check('crouch is slower and sets the crouched flag', () => {
  const state = freshState();
  const player = createPlayer(stubScene(), state, flatWorld, {});
  const res = player.update(1, { keys: new Set(['KeyW', 'KeyC']) });
  assert.equal(res.crouched, true);
  assert.equal(state.player.crouched, true);
  assert.ok(Math.hypot(state.player.pos.x, state.player.pos.z) < 4);
  assert.ok(Math.hypot(state.player.pos.x, state.player.pos.z) > 1);
});

check('till plant water harvest takes days, not instants', () => {
  const state = freshState();
  state.inv.seed_wheat = 2;
  state.inv.water = 10;
  const player = createPlayer(stubScene(), state, flatWorld, {});
  const tilled = player.till(1, 0);
  assert.equal(tilled.ok, true);
  const plotId = tilled.plot.id;
  assert.equal(player.plant(plotId, 'seed_wheat').ok, true);
  assert.equal(state.inv.seed_wheat, 1);
  assert.equal(state.flags.cropsPlanted, 1, 'planting through the player counts one crop planted');
  assert.equal(player.harvest(plotId).reason, 'not-ready');
  for (let day = 2; day <= 5; day++) {
    assert.equal(player.water(plotId).ok, true);
    state.day = day;
    player.update(0.1, {});
  }
  const res = player.harvest(plotId);
  assert.equal(res.ok, true);
  assert.deepEqual(res.yielded, { crop_wheat: 2 });
  assert.equal(state.inv.crop_wheat, 2);
});

check('winter stops outdoor crop growth', () => {
  const state = freshState();
  state.inv.seed_berry = 1;
  state.inv.water = 5;
  state.season = 'winter';
  const player = createPlayer(stubScene(), state, flatWorld, {});
  const plotId = player.till(1, 0).plot.id;
  player.plant(plotId, 'seed_berry');
  player.water(plotId);
  state.day = 2;
  player.update(0.1, {});
  state.day = 3;
  player.update(0.1, {});
  assert.equal(state.farm[0].growth, 0);
  assert.equal(player.harvest(plotId).reason, 'not-ready');
});

check('planting without seeds fails and watering without water fails', () => {
  const state = freshState();
  const player = createPlayer(stubScene(), state, flatWorld, {});
  const plotId = player.till(1, 0).plot.id;
  assert.equal(player.plant(plotId, 'seed_wheat').reason, 'no-seeds');
  state.inv.seed_wheat = 1;
  assert.equal(player.plant(plotId, 'seed_wheat').ok, true);
  assert.equal(player.water(plotId).reason, 'no-water');
});

check('fishing casts, waits, bites, and catches one raw fish', () => {
  const state = freshState();
  state.flags.hasFishingRod = true;
  const player = createPlayer(stubScene(), state, flatWorld, { rng: () => 0 });
  assert.equal(player.castFishing().ok, true);
  assert.equal(player.reelInFishing().reason, 'too-early');
  assert.equal(player.castFishing().ok, true);
  player.update(5.1, {});
  assert.equal(player.fishing.state, 'bite');
  const res = player.reelInFishing();
  assert.equal(res.reason, 'caught');
  assert.equal(state.inv.fish_raw, 1);
  assert.equal(state.flags.fishCaught, 1);
  assert.equal(player.fishing.stock, 7);
});

check('fishing without a rod fails', () => {
  const state = freshState();
  const player = createPlayer(stubScene(), state, flatWorld, {});
  assert.equal(player.castFishing().reason, 'no-rod');
});

check('bed sleep restores 80 sleep', () => {
  const state = freshState();
  state.player.sleep = 10;
  state.flags.hasBed = true;
  const player = createPlayer(stubScene(), state, flatWorld, {});
  const res = player.sleep('bed');
  assert.equal(res.ok, true);
  assert.equal(state.player.sleep, 90);
  assert.equal(state.player.warmth, 100);
});

check('rough sleep restores 30 and costs 20 warmth', () => {
  const state = freshState();
  state.player.sleep = 10;
  state.player.warmth = 100;
  const player = createPlayer(stubScene(), state, flatWorld, {});
  const res = player.sleep('rough');
  assert.equal(res.ok, true);
  assert.equal(state.player.sleep, 40);
  assert.equal(state.player.warmth, 80);
});

check('bed sleep without a bed fails', () => {
  const state = freshState();
  const player = createPlayer(stubScene(), state, flatWorld, {});
  assert.equal(player.sleep('bed').reason, 'no-bed');
});

check('butcher grants carcass drops and Butchering XP through the player', () => {
  const state = freshState();
  state.skills.butchering = { xp: 0, level: 1 };
  state.huntedDrops = {};
  const carcasses = [{ id: 'carcass-1', species: 'rabbit', pos: { x: 1, y: 0, z: 0 }, drops: { meat_raw: 1, hide: 0, bone: 1 } }];
  const herd = {
    animals: [],
    carcasses,
    butcher(id) {
      const i = carcasses.findIndex((c) => c.id === id);
      if (i < 0) return { ok: false, reason: 'unknown-carcass' };
      const [c] = carcasses.splice(i, 1);
      for (const [res, qty] of Object.entries(c.drops)) if (qty > 0) state.inv[res] = (state.inv[res] || 0) + qty;
      return { ok: true, drops: { ...c.drops } };
    },
  };
  const skillsApi = { award(tree, action) { state.skills[tree].xp += action === 'skin' ? 5 : 3; return { level: 1 }; } };
  const player = createPlayer(stubScene(), state, flatWorld, { animals: herd, systems: { skills: skillsApi } });
  assert.equal(player.nearestCarcass() && player.nearestCarcass().id, 'carcass-1');
  const res = player.butcherCarcass();
  assert.equal(res.ok, true);
  assert.equal(state.inv.meat_raw, 1);
  assert.equal(state.inv.bone, 1);
  assert.equal(state.inv.hide || 0, 0);
  assert.equal(carcasses.length, 0);
  assert.equal(state.skills.butchering.xp, 8);
  assert.equal(player.nearestCarcass(), null);
  assert.equal(player.butcherCarcass().reason, 'no-carcass');
});

check('butcher refuses when the pack is full and keeps the carcass', () => {
  const state = freshState();
  state.inv.stone = 120;
  const carcasses = [{ id: 'carcass-1', species: 'rabbit', pos: { x: 1, y: 0, z: 0 }, drops: { meat_raw: 1, hide: 0, bone: 1 } }];
  const herd = { animals: [], carcasses, butcher() { throw new Error('must not butcher when full'); } };
  const player = createPlayer(stubScene(), state, flatWorld, { animals: herd });
  assert.equal(player.butcherCarcass().reason, 'carry-full');
  assert.equal(carcasses.length, 1);
});

check('a loaded save keeps its position instead of resetting to spawn', () => {
  const state = freshState();
  state.player.pos = { x: 30, y: 0, z: 30 };
  const player = createPlayer(stubScene(), state, flatWorld, { spawn: null });
  assert.equal(state.player.pos.x, 30);
  assert.equal(state.player.pos.z, 30);
  assert.equal(player.position.x, 30);
});

check('camera never sits inside a canopy cone next to a tree', () => {
  const state = freshState();
  const world = { heightAt: () => 0, gatherables: [{ kind: 'tree', id: 'tree-0', pos: { x: 0, z: -3 }, s: 1.5 }] };
  const camera = { position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, lookAt() {} };
  const player = createPlayer(stubScene(), state, world, { camera });
  player.update(0.1, {});
  const d = Math.hypot(camera.position.x - 0, camera.position.z - (-3));
  const inCone = d < 2.4 * 1.5 && camera.position.y > 3 * 1.5 && camera.position.y < 9 * 1.5;
  assert.equal(inCone, false, `camera at (${camera.position.x.toFixed(1)}, ${camera.position.y.toFixed(1)}, ${camera.position.z.toFixed(1)}) is inside the canopy`);
});

check('teleporting onto a trunk pushes the player to the trunk edge', () => {
  const state = freshState();
  const world = { heightAt: () => 0, gatherables: [{ kind: 'tree', id: 'tree-0', pos: { x: 0, z: -3 }, s: 1 }] };
  const player = createPlayer(stubScene(), state, world, {});
  state.player.pos = { x: 0, y: 0, z: -3 };
  player.update(0.1, {});
  const d = Math.hypot(state.player.pos.x - 0, state.player.pos.z - (-3));
  assert.ok(d >= 0.9, `player pushed out of trunk, distance ${d}`);
});

console.log(`${passed} of ${total} player checks passed`);
if (failed > 0) console.log(`${failed} player checks failed`);
