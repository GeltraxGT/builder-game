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
    inv: { wood: 100, stone: 100, thatch: 100, fibre: 100, plank: 100, glass: 100, clay: 100, water: 100, ...inv },
    player: { stamina: 100 },
    skills: { building: { xp: 0, level: 1, unlocked: ['masonry', 'slate-roofing'] } },
    buildings: [],
  };
}

test('place deducts the exact resource cost and stamina', () => {
  const state = makeState({ wood: 10 });
  const scene = makeScene();
  const b = createBuilding(scene, state, {}, makeThree());
  const res = b.place('wall', { x: 0, y: 0, z: 0 });
  assert.equal(res.ok, true);
  assert.equal(state.inv.wood, 6);
  assert.equal(state.player.stamina, 94);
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
  const state = makeState();
  state.player.stamina = 5;
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const res = b.place('wall-stone', { x: 0, y: 0, z: 0 });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'insufficient-stamina');
  assert.equal(res.needed, 12);
  assert.equal(state.buildings.length, 0);
});

test('a locked piece fails until its skill is unlocked', () => {
  const state = makeState();
  state.skills.building.unlocked = [];
  const b = createBuilding(makeScene(), state, {}, makeThree());
  const locked = b.place('wall-stone', { x: 0, y: 0, z: 0 });
  assert.equal(locked.ok, false);
  assert.equal(locked.error, 'locked');
  assert.equal(locked.requiresSkill, 'masonry');
  assert.equal(state.buildings.length, 0);
  state.skills.building.unlocked = ['masonry'];
  const open = b.place('wall-stone', { x: 0, y: 0, z: 0 });
  assert.equal(open.ok, true);
  assert.equal(state.buildings.length, 1);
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
  assert.ok(PIECES.length >= 18);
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
