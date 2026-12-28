// Behaviour tests for the building lane. Run with: node --test src/building/test/building.test.js
// The tests call createBuilding the way the game does, with a fake scene and a
// stub THREE namespace, and assert literal effects on state.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBuilding, snapGridPos, normalizeRotation } from '../index.js';
import { PIECES, describe, COLLAPSE_DELAY_MS } from '../modules.js';

function makeThree() {
  class Vec {
    set(x, y, z) {
      this.x = x;
      this.y = y;
      this.z = z;
    }
  }
  class Group {
    constructor() {
      this.children = [];
      this.position = new Vec();
      this.rotation = { x: 0, y: 0, z: 0 };
      this.userData = {};
    }
    add(child) {
      this.children.push(child);
    }
  }
  class Mesh {
    constructor(geometry, material) {
      this.geometry = geometry;
      this.material = material;
      this.children = [];
      this.position = new Vec();
      this.rotation = { x: 0, y: 0, z: 0 };
      this.userData = {};
    }
  }
  class Material {
    constructor(opts) {
      this.opts = opts;
      this.color = { setHex: () => {} };
      this.emissive = { setHex: () => {} };
    }
    clone() {
      return new Material(this.opts);
    }
  }
  class Geometry {
    constructor(...args) {
      this.args = args;
    }
  }
  return {
    Group,
    Mesh,
    MeshLambertMaterial: Material,
    BoxGeometry: Geometry,
    CylinderGeometry: Geometry,
    ConeGeometry: Geometry,
  };
}

function makeScene() {
  return {
    added: [],
    removed: [],
    add(mesh) {
      this.added.push(mesh);
    },
    remove(mesh) {
      this.removed.push(mesh);
    },
  };
}

function makeState(inv = {}) {
  return {
    inv: { wood: 100, stone: 100, thatch: 100, fibre: 100, plank: 100, glass: 100, clay: 100, water: 100, iron: 100, ...inv },
    player: { stamina: 100 },
    skills: { building: { xp: 0, level: 1 }, mining: { xp: 0, level: 1 } },
    buildings: [],
  };
}

function makeStateAt(buildingLevel, miningLevel = 1, inv = {}) {
  const state = makeState(inv);
  state.skills.building.level = buildingLevel;
  state.skills.mining.level = miningLevel;
  return state;
}

test('place deducts the exact resource cost and stamina', () => {
  const state = makeState({ wood: 10 });
  const scene = makeScene();
  const b = createBuilding(scene, state, {}, makeThree());
  const res = b.place('wall', { x: 0, y: 0, z: 0 });
  assert.equal(res.ok, true);
  assert.equal(state.inv.wood, 6);
  assert.equal(state.player.stamina, 94);
  assert.equal(state.skills.building.xp, 5);
  assert.equal(state.buildings.length, 1);
  assert.equal(scene.added.length, 1);
});

test('place fails cleanly when resources are short and changes nothing', () => {
  const state = makeState({ wood: 2 });
  const scene = makeScene();
  const b = createBuilding(scene, state, {}, makeThree());
  const res = b.place('wall', { x: 0, y: 0, z: 0 });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'insufficient-resources');
  assert.deepEqual(res.missing, { wood: 2 });
  assert.equal(state.inv.wood, 2);
  assert.equal(state.player.stamina, 100);
  assert.equal(state.buildings.length, 0);
  assert.equal(scene.added.length, 0);
});

test('place fails cleanly when stamina is short', () => {
  const state = makeStateAt(3);
  state.player.stamina = 5;
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const res = b.place('wall-stone', { x: 0, y: 0, z: 0 });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'insufficient-stamina');
  assert.equal(res.needed, 12);
  assert.equal(state.buildings.length, 0);
});

test('a locked piece fails until the tree level is reached', () => {
  const state = makeState();
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const locked = b.place('wall-stone', { x: 0, y: 0, z: 0 });
  assert.equal(locked.ok, false);
  assert.equal(locked.error, 'locked');
  assert.deepEqual(locked.requires, [{ tree: 'building', level: 3 }]);
  assert.equal(state.buildings.length, 0);
  state.skills.building.level = 3;
  const open = b.place('wall-stone', { x: 0, y: 0, z: 0 });
  assert.equal(open.ok, true);
  assert.equal(state.buildings.length, 1);
});

test('level gates follow the plan table for each level', () => {
  const at1 = createBuilding(makeScene(), makeStateAt(1), {}, makeThree());
  assert.equal(at1.place('wall', { x: 0, y: 0, z: 0 }).ok, true);
  assert.equal(at1.place('door', { x: 1, y: 0, z: 0 }).error, 'locked');
  assert.equal(at1.place('roof-slate', { x: 2, y: 0, z: 0 }).error, 'locked');
  const at2 = createBuilding(makeScene(), makeStateAt(2), {}, makeThree());
  assert.equal(at2.place('door', { x: 0, y: 0, z: 0 }).ok, true);
  assert.equal(at2.place('window', { x: 1, y: 0, z: 0 }).ok, true);
  assert.equal(at2.place('stairs', { x: 2, y: 0, z: 0 }).ok, true);
  assert.equal(at2.place('wall-stone', { x: 3, y: 0, z: 0 }).error, 'locked');
  const at4 = createBuilding(makeScene(), makeStateAt(4), {}, makeThree());
  assert.equal(at4.place('roof-slate', { x: 0, y: 0, z: 0 }).ok, true);
  assert.equal(at4.place('storage-chest', { x: 1, y: 0, z: 0 }).ok, true);
  assert.equal(at4.place('workbench', { x: 2, y: 0, z: 0 }).ok, true);
  assert.equal(at4.place('spike-wall', { x: 3, y: 0, z: 0 }).error, 'locked');
  const at5 = createBuilding(makeScene(), makeStateAt(5), {}, makeThree());
  assert.equal(at5.place('spike-wall', { x: 0, y: 0, z: 0 }).ok, true);
  assert.equal(at5.place('door-reinforced', { x: 1, y: 0, z: 0 }).ok, true);
  assert.equal(at5.place('greenhouse-wall', { x: 2, y: 0, z: 0 }).ok, true);
  assert.equal(at5.place('greenhouse-roof', { x: 3, y: 0, z: 0 }).ok, true);
  assert.equal(at5.place('stairs-stone', { x: 4, y: 0, z: 0 }).error, 'locked');
  const at6 = createBuilding(makeScene(), makeStateAt(6), {}, makeThree());
  assert.equal(at6.place('stairs-stone', { x: 0, y: 0, z: 0 }).ok, true);
});

test('the chimney needs Building 3 and Mining 2', () => {
  const lowMining = createBuilding(makeScene(), makeStateAt(3, 1), {}, makeThree());
  const locked = lowMining.place('chimney', { x: 0, y: 0, z: 0 });
  assert.equal(locked.ok, false);
  assert.equal(locked.error, 'locked');
  assert.deepEqual(locked.requires, [{ tree: 'mining', level: 2 }]);
  const ready = createBuilding(makeScene(), makeStateAt(3, 2), {}, makeThree());
  assert.equal(ready.place('chimney', { x: 0, y: 0, z: 0 }).ok, true);
});

test('nothing is locked when state.skills is absent', () => {
  const state = makeState();
  delete state.skills;
  const b = createBuilding(makeScene(), state, {}, makeThree());
  assert.equal(b.place('wall-stone', { x: 0, y: 0, z: 0 }).ok, true);
  assert.equal(b.place('roof-slate', { x: 1, y: 0, z: 0 }).ok, true);
});

test('repair restores condition, deducts half the cost, and grants 3 XP', () => {
  const state = makeState();
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const placed = b.place('wall', { x: 0, y: 0, z: 0 });
  assert.equal(placed.ok, true);
  state.buildings[0].condition = 10;
  const woodBefore = state.inv.wood;
  const staminaBefore = state.player.stamina;
  const xpBefore = state.skills.building.xp;
  const res = b.repair(placed.id);
  assert.equal(res.ok, true);
  assert.equal(res.condition, 40);
  assert.equal(res.xpGranted, 3);
  assert.equal(state.inv.wood, woodBefore - 2);
  assert.equal(state.player.stamina, staminaBefore - 3);
  assert.equal(state.skills.building.xp, xpBefore + 3);
});

test('repair fails cleanly on a piece at full condition and on short resources', () => {
  const state = makeState();
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const placed = b.place('wall', { x: 0, y: 0, z: 0 });
  const full = b.repair(placed.id);
  assert.equal(full.ok, false);
  assert.equal(full.error, 'not-damaged');
  assert.equal(state.inv.wood, 96);
  state.buildings[0].condition = 10;
  state.inv.wood = 1;
  const short = b.repair(placed.id);
  assert.equal(short.ok, false);
  assert.equal(short.error, 'insufficient-resources');
  assert.deepEqual(short.missing, { wood: 1 });
  assert.equal(state.buildings[0].condition, 10);
  assert.equal(b.repair('no-such-id').error, 'not-found');
});

test('upgrade swaps a wall to stone for the material difference and grants 2 XP', () => {
  const state = makeStateAt(3);
  const scene = makeScene();
  const b = createBuilding(scene, state, {}, makeThree());
  const placed = b.place('wall', { x: 0, y: 0, z: 0 });
  assert.equal(placed.ok, true);
  const stoneBefore = state.inv.stone;
  const xpBefore = state.skills.building.xp;
  const res = b.upgrade(placed.id);
  assert.equal(res.ok, true);
  assert.equal(res.from, 'wall');
  assert.equal(res.to, 'wall-stone');
  assert.equal(res.xpGranted, 2);
  assert.equal(state.buildings[0].pieceId, 'wall-stone');
  assert.equal(state.buildings[0].condition, 90);
  assert.equal(state.inv.stone, stoneBefore - 6);
  assert.equal(state.skills.building.xp, xpBefore + 2);
  assert.equal(scene.removed.length, 1);
  assert.equal(scene.added.length, 2);
});

test('upgrade fails when the target is locked or no upgrade exists', () => {
  const state = makeStateAt(1);
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const wall = b.place('wall', { x: 0, y: 0, z: 0 });
  const locked = b.upgrade(wall.id);
  assert.equal(locked.ok, false);
  assert.equal(locked.error, 'locked');
  assert.equal(locked.upgradeTo, 'wall-stone');
  assert.equal(state.buildings[0].pieceId, 'wall');
  const foundation = b.place('foundation', { x: 1, y: 0, z: 0 });
  const none = b.upgrade(foundation.id);
  assert.equal(none.ok, false);
  assert.equal(none.error, 'no-upgrade');
  assert.equal(b.upgrade('no-such-id').error, 'not-found');
});

test('upgrade fails cleanly when resources are short and changes nothing', () => {
  const state = makeStateAt(3, 1, { stone: 0 });
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const wall = b.place('wall', { x: 0, y: 0, z: 0 });
  const res = b.upgrade(wall.id);
  assert.equal(res.ok, false);
  assert.equal(res.error, 'insufficient-resources');
  assert.deepEqual(res.missing, { stone: 6 });
  assert.equal(state.buildings[0].pieceId, 'wall');
});

test('the new pieces place at their level and build real meshes', () => {
  const state = makeStateAt(5);
  const scene = makeScene();
  const b = createBuilding(scene, state, {}, makeThree());
  for (const [pieceId, x] of [['storage-chest', 0], ['workbench', 1], ['spike-wall', 2], ['door-reinforced', 3], ['greenhouse-wall', 4], ['greenhouse-roof', 5]]) {
    const res = b.place(pieceId, { x, y: 0, z: 0 });
    assert.equal(res.ok, true, `${pieceId} should place at Building 5`);
  }
  assert.equal(state.buildings.length, 6);
  assert.equal(scene.added.length, 6);
  for (const mesh of scene.added) {
    assert.ok(mesh.children.length >= 1);
  }
});

test('describe reports repair cost and upgrade target for every piece', () => {
  for (const piece of PIECES) {
    const d = describe(piece.id);
    assert.equal(d.id, piece.id);
    assert.ok(Array.isArray(d.requires));
    assert.equal(typeof d.repairCost, 'object');
    assert.equal(typeof d.repairStamina, 'number');
  }
  assert.deepEqual(describe('wall').upgradeTo, 'wall-stone');
  assert.deepEqual(describe('wall').upgradeCost, { stone: 6 });
  assert.deepEqual(describe('wall').repairCost, { wood: 2 });
  assert.equal(describe('foundation').upgradeTo, null);
  assert.equal(describe('foundation').upgradeCost, null);
});

test('an unsupported roof warns, is flagged collapsing, and collapses after 10 seconds', () => {
  const state = makeState();
  const scene = makeScene();
  const b = createBuilding(scene, state, {}, makeThree());
  const before = Date.now();
  const res = b.place('roof-thatch', { x: 5, y: 1, z: 5 });
  assert.equal(res.ok, true);
  assert.match(res.warning, /collapses in 10 seconds/);
  assert.equal(res.placed.collapsing, true);
  assert.ok(res.collapseAt >= before + COLLAPSE_DELAY_MS);
  assert.ok(res.collapseAt <= Date.now() + COLLAPSE_DELAY_MS);
  const warnings = b.validateSupport();
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].pieceId, 'roof-thatch');
  assert.equal(warnings[0].willCollapse, true);
  const ticked = b.tick(Date.now() + COLLAPSE_DELAY_MS + 1000);
  assert.deepEqual(ticked.collapsed, [res.id]);
  assert.equal(state.buildings.length, 0);
  assert.equal(scene.removed.length, 1);
});

test('a roof on a wall below is supported and never warns', () => {
  const state = makeState();
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const wall = b.place('wall', { x: 0, y: 0, z: 0 });
  assert.equal(wall.ok, true);
  const roof = b.place('roof-thatch', { x: 0, y: 1, z: 0 });
  assert.equal(roof.ok, true);
  assert.equal(roof.warning, undefined);
  assert.equal(roof.placed.collapsing, false);
  assert.deepEqual(b.validateSupport(), []);
});

test('a wall on the second storey without support below warns and collapses', () => {
  const state = makeState();
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const res = b.place('wall', { x: 3, y: 1, z: 3 });
  assert.equal(res.ok, true);
  assert.equal(res.placed.collapsing, true);
  const ticked = b.tick(Date.now() + COLLAPSE_DELAY_MS + 1000);
  assert.deepEqual(ticked.collapsed, [res.id]);
});

test('a beam with no pillar or wall at its ends warns but does not collapse', () => {
  const state = makeState();
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const res = b.place('beam', { x: 0, y: 1, z: 0 });
  assert.equal(res.ok, true);
  assert.match(res.warning, /no support below/);
  assert.equal(res.placed.collapsing, false);
  const ticked = b.tick(Date.now() + COLLAPSE_DELAY_MS + 1000);
  assert.deepEqual(ticked.collapsed, []);
  assert.equal(state.buildings.length, 1);
});

test('every piece has at least one merit and one demerit', () => {
  assert.ok(PIECES.length >= 25);
  for (const piece of PIECES) {
    assert.ok(piece.merits.length >= 1, `${piece.id} has no merit`);
    assert.ok(piece.demerits.length >= 1, `${piece.id} has no demerit`);
  }
});

test('describe returns merits and demerits for every piece', () => {
  for (const piece of PIECES) {
    const d = describe(piece.id);
    assert.equal(d.id, piece.id);
    assert.ok(d.merits.length >= 1);
    assert.ok(d.demerits.length >= 1);
    assert.equal(typeof d.cost, 'object');
    assert.equal(typeof d.timeSec, 'number');
    assert.equal(typeof d.staminaCost, 'number');
  }
  assert.equal(describe('no-such-piece'), null);
});

test('ghost snaps to the 1 metre grid and is green when valid, red when unsupported', () => {
  const state = makeState();
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const good = b.ghost('wall', { x: 1.6, y: 0, z: 2.4 });
  assert.equal(good.valid, true);
  assert.deepEqual(good.grid, { x: 2, y: 0, z: 2 });
  assert.equal(good.mesh.tint, 0x3fae5a);
  const bad = b.ghost('roof-thatch', { x: 5, y: 1, z: 5 });
  assert.equal(bad.valid, false);
  assert.equal(bad.reason, 'unsupported');
  assert.equal(bad.mesh.tint, 0xe5484d);
  assert.equal(state.buildings.length, 0);
});

test('rotation normalises to 90 degree steps', () => {
  assert.equal(normalizeRotation(100), 90);
  assert.equal(normalizeRotation(200), 180);
  assert.equal(normalizeRotation(350), 0);
  assert.equal(snapGridPos({ x: 0.4, z: -0.6 }).x, 0);
  assert.equal(snapGridPos({ x: 0.4, z: -0.6 }).z, -1);
});

test('remove takes the piece out of state and out of the scene', () => {
  const state = makeState();
  const scene = makeScene();
  const b = createBuilding(scene, state, {}, makeThree());
  const res = b.place('fence', { x: 0, y: 0, z: 0 });
  assert.equal(b.list().length, 1);
  const removed = b.remove(res.id);
  assert.equal(removed.ok, true);
  assert.equal(state.buildings.length, 0);
  assert.equal(scene.removed.length, 1);
  assert.equal(b.remove(res.id).error, 'not-found');
});

test('placed pieces persist in state and a new building instance restores them', () => {
  const state = makeState();
  const scene = makeScene();
  const first = createBuilding(scene, state, {}, makeThree());
  first.place('wall', { x: 0, y: 0, z: 0 });
  first.place('floor', { x: 0, y: 0, z: 1 });
  assert.equal(state.buildings.length, 2);
  const scene2 = makeScene();
  const second = createBuilding(scene2, state, {}, makeThree());
  assert.equal(second.list().length, 2);
  assert.equal(scene2.added.length, 2);
});

test('assessBuild labels the house from what was assembled, not from a purchase', () => {
  const state = makeState();
  const b = createBuilding(makeScene(), state, {}, makeThree());
  assert.equal(b.assessBuild().label, 'empty plot');
  const placed = [];
  for (let i = 0; i < 90; i++) {
    placed.push({ pieceId: i % 2 === 0 ? 'wall-stone' : 'window-large', grid: { x: i, y: 0, z: 0 } });
  }
  const big = createBuilding(makeScene(), { ...state, buildings: placed }, {}, makeThree());
  assert.equal(big.assessBuild().label, 'mansion');
  assert.equal(big.assessBuild().pieces, 90);
});
