// Node tests for the Cortiz grass port. Run with: node --test
// src/world/cortiz/grass.test.mjs
// Pure logic only: the dirt function, the area-weighted sampler, preset
// reset-then-apply, the rock uniform cap, blade geometry, placement, and the
// Lambert chunk anchors the shaders replace. No DOM, no WebGL, no browser.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  MAX_ROCKS,
  createGrassUniforms,
  applyGrassPreset,
  feedRockUniforms,
  groundDirtJS,
  seededLcg,
  buildSurfaceSampler,
  samplePoint,
  makeBladeGeometry,
  makeBladeMaterial,
  makeGroundMaterial,
  makeFlowerMaterial,
  makeFlowerDepthMaterial,
  placeGrass,
  placeFlowers,
} from './grass.js';

let passed = 0;
let failed = 0;
let total = 0;
function check(name, fn) {
  total += 1;
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL ${name}: ${e.message}`);
  }
}

function fakeMesh() {
  // Two triangles, areas 0.5 and 8, so the big one must win about 16/17 of
  // the samples. Non-indexed, identity matrix.
  const array = new Float32Array([
    0, 0, 0, 1, 0, 0, 0, 0, 1,
    10, 0, 0, 14, 0, 0, 10, 0, 4,
  ]);
  return {
    geometry: {
      attributes: { position: { array, count: 6 } },
      index: null,
    },
    matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
  };
}

function fakeSampler() {
  // Two triangles covering the whole 256x256 world, flat at y = 3.
  return {
    verts: [
      -128, 3, -128, 128, 3, -128, 128, 3, 128,
      -128, 3, -128, 128, 3, 128, -128, 3, 128,
    ],
    cumArea: [32768, 65536],
    totalArea: 65536,
  };
}

function fakeHeightmap(pathDistance = 5) {
  return {
    biomeAt: () => 'meadow',
    riverDistance: () => 10,
    pathDistance: () => pathDistance,
  };
}

check('groundDirt is deterministic and stays in range', () => {
  const u = createGrassUniforms();
  const a = groundDirtJS(12.5, -7.25, u);
  const b = groundDirtJS(12.5, -7.25, u);
  assert.equal(a, b);
  assert.ok(a >= 0 && a <= 1, `dirt ${a} out of range`);
  let varied = false;
  let prev = a;
  for (let i = 0; i < 20; i++) {
    const v = groundDirtJS(i * 3.7, i * 1.3, u);
    assert.ok(v >= 0 && v <= 1, `dirt ${v} out of range`);
    if (Math.abs(v - prev) > 0.01) varied = true;
    prev = v;
  }
  assert.ok(varied, 'dirt never varies across points');
});

check('area-weighted sampler picks triangles proportional to area', () => {
  const s = buildSurfaceSampler(fakeMesh());
  assert.ok(Math.abs(s.totalArea - 8.5) < 1e-6, `totalArea ${s.totalArea}`);
  const rng = seededLcg(42);
  const out = { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
  let big = 0;
  const n = 2000;
  for (let i = 0; i < n; i++) {
    samplePoint(s, rng, out);
    if (out.x >= 10) big++;
  }
  const frac = big / n;
  assert.ok(frac > 0.85 && frac < 0.99, `big triangle won ${frac}`);
});

check('sampler is deterministic for one seed', () => {
  const s = buildSurfaceSampler(fakeMesh());
  const out = { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
  const a = samplePoint(s, seededLcg(7), out);
  const first = [a.x, a.y, a.z];
  const b = samplePoint(s, seededLcg(7), out);
  assert.deepEqual([b.x, b.y, b.z], first);
});

check('preset reset-then-apply lands back on Spring', () => {
  const u = createGrassUniforms();
  assert.equal(`#${u.uGrassBottom.value.getHexString()}`, '#4f7c13');
  assert.equal(u.uDirtCoverage.value, 0.3);
  assert.ok(applyGrassPreset(u, 'autumn'));
  assert.equal(`#${u.uGrassBottom.value.getHexString()}`, '#7e8005');
  assert.equal(u.uDirtCoverage.value, 0.48);
  assert.equal(u.uDirtCut.value, 0.7);
  assert.ok(applyGrassPreset(u, 'autumn'));
  assert.equal(`#${u.uGrassBottom.value.getHexString()}`, '#7e8005');
  assert.ok(applyGrassPreset(u, 'spring'));
  assert.equal(`#${u.uGrassBottom.value.getHexString()}`, '#4f7c13');
  assert.equal(u.uDirtCoverage.value, 0.3);
  assert.equal(u.uDirtCut.value, 1.0);
  assert.equal(applyGrassPreset(u, 'mars'), false);
});

check('applyGrassPreset never resets the wind clock or the rock data', () => {
  const u = createGrassUniforms();
  u.uTime.value = 42.5;
  const rocks = Array.from({ length: 30 }, (_, i) => ({ x: i, z: -i, s: i + 1 }));
  feedRockUniforms(u, rocks);
  assert.ok(applyGrassPreset(u, 'autumn'));
  assert.equal(u.uTime.value, 42.5);
  assert.equal(u.uRockCount.value, 24);
  assert.equal(u.uRocks.value[0].w, 30);
  assert.equal(`#${u.uGrassBottom.value.getHexString()}`, '#7e8005');
  assert.ok(applyGrassPreset(u, 'spring'));
  assert.equal(u.uTime.value, 42.5);
  assert.equal(u.uRockCount.value, 24);
  assert.equal(u.uRocks.value[0].w, 30);
  assert.equal(`#${u.uGrassBottom.value.getHexString()}`, '#4f7c13');
});

check('rock uniforms cap at 24 and keep the largest rocks', () => {
  const u = createGrassUniforms();
  const rocks = Array.from({ length: 30 }, (_, i) => ({ x: i, z: -i, s: i + 1 }));
  const count = feedRockUniforms(u, rocks);
  assert.equal(count, MAX_ROCKS);
  assert.equal(u.uRockCount.value, 24);
  assert.equal(u.uRocks.value.length, 24);
  assert.equal(u.uRocks.value[0].w, 30);
  assert.equal(u.uRocks.value[23].w, 7);
  assert.equal(u.uRocks.value[0].x, 29);
});

check('blade geometry is a 7-vertex strip with a tip at y 1', () => {
  const geo = makeBladeGeometry(3);
  assert.equal(geo.attributes.position.count, 7);
  assert.equal(geo.index.count, 15);
  const pos = geo.attributes.position;
  assert.equal(pos.getY(6), 1);
  assert.equal(pos.getY(0), 0);
  assert.equal(pos.getY(1), 0);
  assert.ok(pos.getX(0) < 0 && pos.getX(1) > 0, 'base spans both sides');
});

check('placement fills every chunk and is deterministic', () => {
  const a = placeGrass(fakeHeightmap(), fakeSampler(), seededLcg(99));
  assert.equal(a.total, 350 * 64);
  assert.equal(a.chunks.length, 64);
  assert.ok(a.chunks.every((list) => list.length === 350), 'a chunk is short');
  const b = placeGrass(fakeHeightmap(), fakeSampler(), seededLcg(99));
  assert.deepEqual(b.chunks[0][0], a.chunks[0][0]);
  assert.deepEqual(b.chunks[63][349], a.chunks[63][349]);
});

check('blades near a path grow as short stubble', () => {
  const placed = placeGrass(fakeHeightmap(0.5), fakeSampler(), seededLcg(5));
  assert.ok(placed.total > 0);
  const maxScale = Math.max(...placed.chunks.flat().map((blade) => blade.scale));
  assert.ok(maxScale <= 0.32 * 0.3 + 1e-9, `max scale ${maxScale}`);
});

check('flower placement keeps about 900 in two colours', () => {
  const placed = placeFlowers(fakeHeightmap(), fakeSampler(), seededLcg(11));
  assert.equal(placed.length, 900);
  const colors = new Set(placed.map((f) => f.color));
  assert.deepEqual([...colors].sort(), [0x9b59d0, 0xf2c230].sort());
  assert.ok(placed.every((f) => f.scale >= 0.45 && f.scale <= 0.75));
});

check('flower fragment colours heads from vColor without USE_INSTANCING_COLOR', () => {
  // Three r170 emits USE_INSTANCING_COLOR only in the vertex prefix, never
  // in the fragment prefix, so a fragment guard on it is dead code and the
  // heads took the white fallback. The compiled fragment must colour the
  // head from vColor under USE_COLOR, which the fragment prefix does
  // define when an instance colour exists.
  const u = createGrassUniforms();
  const mat = makeFlowerMaterial(u);
  const shader = {
    vertexShader: THREE.ShaderChunk.meshlambert_vert,
    fragmentShader: THREE.ShaderChunk.meshlambert_frag,
    uniforms: {},
  };
  mat.onBeforeCompile(shader);
  assert.ok(!shader.fragmentShader.includes('#ifdef USE_INSTANCING_COLOR'),
    'flower fragment still guards the head colour on USE_INSTANCING_COLOR');
  assert.ok(shader.fragmentShader.includes('#ifdef USE_COLOR'),
    'flower fragment has no USE_COLOR guard for the head colour');
  assert.ok(shader.fragmentShader.includes('mix( uColorStem, vColor, _head )'),
    'flower fragment does not colour the head from vColor');
});

check('materials build and Lambert chunks still carry the anchors', () => {
  const u = createGrassUniforms();
  for (const mat of [makeBladeMaterial(u), makeGroundMaterial(u), makeFlowerMaterial(u), makeFlowerDepthMaterial(u)]) {
    assert.equal(typeof mat.onBeforeCompile, 'function');
  }
  const vert = THREE.ShaderChunk.meshlambert_vert;
  const frag = THREE.ShaderChunk.meshlambert_frag;
  for (const anchor of ['#include <common>', '#include <begin_vertex>', '#include <worldpos_vertex>', '#include <defaultnormal_vertex>']) {
    assert.ok(vert.includes(anchor), `vertex missing ${anchor}`);
  }
  assert.ok(frag.includes('vec4 diffuseColor = vec4( diffuse, opacity );'), 'fragment missing diffuse line');
  assert.ok(frag.includes('#include <opaque_fragment>'), 'fragment missing opaque_fragment');
  assert.ok(frag.includes('#include <color_fragment>'), 'fragment missing color_fragment');
  assert.ok(THREE.ShaderChunk.depth_frag.includes('#include <clipping_planes_fragment>'), 'depth missing clipping anchor');
});

console.log(`${passed} of ${total} grass checks passed`);
if (failed > 0) process.exit(1);
