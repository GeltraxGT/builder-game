import * as THREE from 'three';
import { WORLD_SIZE, WATER_LEVEL } from './heightmap.js';
import { makeGroundMaterial } from './cortiz/grass.js';
import { createWaterMaterial, updateWaterMaterial } from './cortiz/water.js';

// Biome palette. Flat shaded vertex colors, no textures.
const BIOME_COLORS = {
  meadow: [0x6fbf4a, 0x5da83e, 0x7ccb55],
  forest: [0x3f8f3a, 0x357a33, 0x4a9e42],
  clearing: [0x86cc5e, 0x79bd52, 0x93d66b],
  sand: [0x7a5a33, 0x6b4e2c, 0x85663a],
  stone: [0x8d8d8d, 0x7d7d7d, 0x9a9a9a],
  hill: [0x7a7f72, 0x6b6f66, 0x878c7c],
  river: [0x5f9e44, 0x548c3c, 0x6fae4e],
};

function pickColor(biome, rng) {
  const list = BIOME_COLORS[biome] || BIOME_COLORS.meadow;
  return list[Math.floor(rng() * list.length)];
}

export function buildTerrain(heightmap, rng, grassUniforms = null) {
  const group = new THREE.Group();
  group.name = 'terrain';
  const segments = 192;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightmap.heightAt(x, z);
    pos.setY(i, h);
    color.setHex(pickColor(heightmap.biomeAt(x, z), rng));
    const shade = 0.92 + rng() * 0.16;
    colors[i * 3] = color.r * shade;
    colors[i * 3 + 1] = color.g * shade;
    colors[i * 3 + 2] = color.b * shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  // With the shared Cortiz uniforms, the terrain takes the ground material:
  // same dirt mask as the blades and flowers, vertex colours kept as the
  // base and blended toward the blade bottom colour. Without them, the old
  // plain vertex-colour material stands.
  const mat = grassUniforms
    ? makeGroundMaterial(grassUniforms)
    : new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 1,
        metalness: 0,
      });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrainMesh';
  group.add(mesh);

  const water = buildRiver(heightmap);
  group.add(water.mesh);
  return { group, mesh, water };
}

function buildRiver(heightmap) {
  const steps = 64;
  const half = WORLD_SIZE / 2;
  const positions = new Float32Array((steps + 1) * 2 * 3);
  // aBank is the ribbon's cross-river coordinate: -1 at the left bank,
  // +1 at the right bank. The Cortiz water shader uses it for the bank
  // glow, which approximates depth intersection without a render target.
  const banks = new Float32Array((steps + 1) * 2);
  const indices = [];
  for (let i = 0; i <= steps; i++) {
    const z = -half + (i / steps) * WORLD_SIZE;
    const cx = heightmap.riverX(z);
    const w = 5.5;
    positions.set([cx - w, WATER_LEVEL, z], i * 6);
    positions.set([cx + w, WATER_LEVEL, z], i * 6 + 3);
    banks[i * 2] = -1;
    banks[i * 2 + 1] = 1;
    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aBank', new THREE.BufferAttribute(banks, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = createWaterMaterial();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'riverWater';
  mesh.renderOrder = 2;
  mesh.receiveShadow = true;
  return {
    mesh,
    material: mat,
    // update(cameraOrFocus, elapsed, daylight). The old single-number
    // call update(t) still works: a number first argument is the
    // elapsed time, with daylight defaulting to 1.
    update(cameraOrFocus, elapsed, daylight) {
      if (typeof cameraOrFocus === 'number') {
        updateWaterMaterial(mat, null, cameraOrFocus, 1);
        return;
      }
      updateWaterMaterial(mat, cameraOrFocus, elapsed, daylight === undefined ? 1 : daylight);
    },
  };
}
