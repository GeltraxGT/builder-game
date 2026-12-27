// Node tests for the player lane. Run with: node src/player/player.test.mjs
// No THREE, no DOM, no browser. Stub scene and a flat fake world.
// Each check prints PASS or FAIL and the process exits nonzero on failure.
import assert from 'node:assert/strict';
import { createPlayer } from './index.js';
import { applyGatherHit, freshProgress } from './gather.js';

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (err) {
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
    player: { pos: { x: 0, y: 0, z: 0 }, stamina: 100 },
    inv: {},
    flags: { hasAxe: false },
    skills: {},
    quests: {},
    buildings: [],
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

check('bush and leaf spine yield fibre', () => {
  assert.deepEqual(applyGatherHit('bush', freshProgress('bush'), false).yielded, { fibre: 1 });
  assert.deepEqual(applyGatherHit('leaf', freshProgress('leaf'), false).yielded, { fibre: 1, leaf: 1 });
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

check('core array pos [x,y,z] stays in sync after movement', () => {
  const state = freshState();
  state.player.pos = [0, 0, 0];
  const player = createPlayer(stubScene(), state, flatWorld, {});
  player.update(1, { keys: new Set(['KeyW']) });
  assert.ok(Array.isArray(state.player.pos));
  assert.ok(state.player.pos[2] !== 0 || state.player.pos[0] !== 0);
  assert.equal(state.player.pos[1], 0);
});

console.log(`${passed} player checks passed`);
