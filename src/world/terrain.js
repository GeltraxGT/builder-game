import * as THREE from 'three';
import { WORLD_SIZE, WATER_LEVEL } from './heightmap.js';

// Biome palette. Flat shaded vertex colors, no textures.
const BIOME_COLORS = {
  meadow: [0x6fbf4a, 0x5da83e, 0x7ccb55],
  forest: [0x3f8f3a, 0x357a33, 0x4a9e42],
  clearing: [0x86cc5e, 0x79bd52, 0x93d66b],
  sand: [0xb59a6a, 0xa8895c, 0xc2a878],
  stone: [0x8d8d8d, 0x7d7d7d, 0x9a9a9a],
  hill: [0x7a7f72, 0x6b6f66, 0x878c7c],
  river: [0xc2b48a, 0xb5a67e, 0xcfc09a],
};

function pickColor(biome, rng) {
  const list = BIOME_COLORS[biome] || BIOME_COLORS.meadow;
  return list[Math.floor(rng() * list.length)];
}

export function buildTerrain(heightmap, rng) {
  const group = new THREE.Group();
  group.name = 'terrain';
  const segments = 128;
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
  const mat = new THREE.MeshStandardMaterial({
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
  const indices = [];
  for (let i = 0; i <= steps; i++) {
    const z = -half + (i / steps) * WORLD_SIZE;
    const cx = heightmap.riverX(z);
    const w = 5.5;
    positions.set([cx - w, WATER_LEVEL, z], i * 6);
    positions.set([cx + w, WATER_LEVEL, z], i * 6 + 3);
    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3f8fd2,
    transparent: true,
    opacity: 0.78,
    roughness: 0.25,
    metalness: 0,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'riverWater';
  mesh.receiveShadow = true;
  return {
    mesh,
    update(t) {
      mat.color.setHSL(0.58, 0.6, 0.5 + Math.sin(t * 0.8) * 0.03);
    },
  };
}
