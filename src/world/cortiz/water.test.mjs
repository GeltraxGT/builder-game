// Water lane tests: pure logic plus the material defaults. The shader
// itself is verified by the build and the browser check, not here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rippleStore, MAX_RIPPLES } from './rippleStore.js';
import {
  celRamp,
  createWaterMaterial,
  updateWaterMaterial,
  emitRipple,
  WATER_DEFAULTS,
} from './water.js';

test('rippleStore evicts the oldest ripple past 8', () => {
  rippleStore.clear();
  for (let i = 0; i < 9; i++) rippleStore.add(i, 0, i);
  const ripples = rippleStore.get();
  assert.equal(ripples.length, MAX_RIPPLES);
  assert.equal(ripples.length, 8);
  assert.equal(ripples[0].x, 1);
  assert.equal(ripples[7].x, 8);
  rippleStore.clear();
});

test('rippleStore setConfig merges partials and ignores undefined', () => {
  rippleStore.clear();
  rippleStore.setConfig({ speed: 2.5, width: undefined });
  const cfg = rippleStore.getConfig();
  assert.equal(cfg.speed, 2.5);
  assert.equal(cfg.width, 0.12);
  assert.equal(cfg.rings, 2);
  rippleStore.setConfig({ speed: 1.5 });
});

test('rippleStore clear empties the buffer', () => {
  rippleStore.add(1, 2, 3);
  rippleStore.clear();
  assert.equal(rippleStore.get().length, 0);
});

test('celRamp mirrors the shader 3-stop ramp thresholds', () => {
  const mid = WATER_DEFAULTS.midPos;
  const atZero = celRamp(0, mid);
  assert.deepEqual(atZero, { seg0: 0, seg1: 0, inSeg1: 0 });
  const atHalfMid = celRamp(mid / 2, mid);
  assert.equal(atHalfMid.seg0, 0.5);
  assert.equal(atHalfMid.inSeg1, 0);
  const atMid = celRamp(mid, mid);
  assert.equal(atMid.seg0, 1);
  assert.equal(atMid.seg1, 0);
  assert.equal(atMid.inSeg1, 1);
  const atTop = celRamp(1, mid);
  assert.equal(atTop.seg1, 1);
  assert.equal(atTop.inSeg1, 1);
});

test('createWaterMaterial carries the Cortiz defaults tuned to the river', () => {
  const mat = createWaterMaterial();
  const u = mat.uniforms;
  assert.equal(mat.transparent, true);
  assert.equal(mat.depthWrite, false);
  assert.equal(u.uDeepColor.value.getHexString(), '1a3a5c');
  assert.equal(u.uMidColor.value.getHexString(), '59c0e8');
  assert.equal(u.uHighlight.value.getHexString(), 'ffffff');
  assert.equal(u.uDeepOpacity.value, 0.45);
  assert.equal(u.uScale.value, 0.23);
  assert.equal(u.uFlowZ.value, -0.23);
  assert.equal(u.uEdgeSoftness.value, 0.1);
  assert.equal(u.uMidPos.value, 0.31);
  assert.equal(u.uRippleCenters.value.length, 8);
  assert.equal(u.uRippleTimes.value.length, 8);
  assert.equal(u.uRippleCount.value, 0);
  assert.equal(u.uWaveAmp.value, 0);
  assert.equal(u.uDaylight.value, 1);
  mat.dispose();
});

test('updateWaterMaterial syncs ripples, time, camera and daylight', () => {
  rippleStore.clear();
  const mat = createWaterMaterial();
  emitRipple(10, 20, 5);
  updateWaterMaterial(mat, { x: 3, z: 4 }, 7.5, 0.5);
  const u = mat.uniforms;
  assert.equal(u.uTime.value, 7.5);
  assert.equal(u.uCamXZ.value.x, 3);
  assert.equal(u.uCamXZ.value.y, 4);
  assert.equal(u.uDaylight.value, 0.5);
  assert.equal(u.uRippleCount.value, 1);
  assert.equal(u.uRippleCenters.value[0].x, 10);
  assert.equal(u.uRippleCenters.value[0].y, 20);
  assert.equal(u.uRippleTimes.value[0], 5);
  rippleStore.clear();
  mat.dispose();
});

test('updateWaterMaterial accepts a camera with a position object', () => {
  const mat = createWaterMaterial();
  updateWaterMaterial(mat, { position: { x: -6, z: 9 } }, 1, 1);
  assert.equal(mat.uniforms.uCamXZ.value.x, -6);
  assert.equal(mat.uniforms.uCamXZ.value.y, 9);
  mat.dispose();
});
