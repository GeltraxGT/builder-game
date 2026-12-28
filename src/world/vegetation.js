import * as THREE from 'three';
import { WORLD_SIZE } from './heightmap.js';
import {
  GRASS_PER_CHUNK,
  BLADE_WIDTH,
  FLOWER_COUNT,
  createGrassUniforms,
  setSeason as setGrassSeason,
  feedRockUniforms,
  buildSurfaceSampler,
  seededLcg,
  makeBladeGeometry,
  makeBladeMaterial,
  makeFlowerGeometry,
  makeFlowerMaterial,
  makeFlowerDepthMaterial,
  placeGrass,
  placeFlowers,
} from './cortiz/grass.js';

export const CHUNK_SIZE = 32;
export const CHUNK_COUNT = WORLD_SIZE / CHUNK_SIZE;

const TREE_COUNT = 140;
const ROCK_COUNT = 200;

export function buildVegetation(heightmap, rng, terrainMesh = null, uniforms = null) {
  const group = new THREE.Group();
  group.name = 'vegetation';
  const dummy = new THREE.Object3D();
  const counts = { grass: 0, trees: 0, rocks: 0, flowers: 0 };
  const grassUniforms = uniforms || createGrassUniforms();
  const half = WORLD_SIZE / 2;

  // Rocks are placed first: the 24 largest feed the blade shader's rock
  // trampling uniforms, so grass must come after them.
  const rockPositions = [];
  let guard = 0;
  while (rockPositions.length < ROCK_COUNT && guard < 20000) {
    guard++;
    let x;
    let z;
    if (rockPositions.length < 120) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * heightmap.locations.quarry.r;
      x = heightmap.locations.quarry.x + Math.cos(a) * r;
      z = heightmap.locations.quarry.z + Math.sin(a) * r;
    } else {
      x = (rng() * 2 - 1) * half;
      z = (rng() * 2 - 1) * half;
    }
    const biome = heightmap.biomeAt(x, z);
    if (biome === 'river') continue;
    if (heightmap.pathDistance(x, z) < 1.2) continue;
    rockPositions.push({ x, z, h: heightmap.heightAt(x, z), s: 0.5 + rng() * 1.7, rot: rng() * Math.PI * 2 });
  }
  counts.rocks = rockPositions.length;
  feedRockUniforms(grassUniforms, rockPositions);

  // Grass: area-weighted seeded placement over the terrain mesh triangles,
  // bucketed per chunk so the chunk manager keeps working unchanged.
  terrainMesh.updateMatrixWorld();
  const sampler = buildSurfaceSampler(terrainMesh);
  const placed = placeGrass(heightmap, sampler, seededLcg(heightmap.seed ^ 0x6a11), {
    perChunk: GRASS_PER_CHUNK,
    chunkCount: CHUNK_COUNT,
    chunkSize: CHUNK_SIZE,
  });
  counts.grass = placed.total;
  const grassGeo = makeBladeGeometry(3);
  const grassMat = makeBladeMaterial(grassUniforms);
  const grassChunks = [];
  for (let cz = 0; cz < CHUNK_COUNT; cz++) {
    for (let cx = 0; cx < CHUNK_COUNT; cx++) {
      const list = placed.chunks[cz * CHUNK_COUNT + cx];
      if (list.length === 0) {
        grassChunks.push(null);
        continue;
      }
      const mesh = new THREE.InstancedMesh(grassGeo, grassMat, list.length);
      mesh.name = `grass-${cx}-${cz}`;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      // Instances sit in world space, so the mesh's own bounds are useless.
      mesh.frustumCulled = false;
      list.forEach((b, i) => {
        dummy.position.set(b.x, b.h, b.z);
        dummy.rotation.set((rng() - 0.5) * 0.24, b.rot, (rng() - 0.5) * 0.12);
        dummy.scale.set(BLADE_WIDTH, b.scale, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.userData.chunkX = cx;
      mesh.userData.chunkZ = cz;
      mesh.userData.center = new THREE.Vector3(
        (cx + 0.5) * CHUNK_SIZE - half,
        0,
        (cz + 0.5) * CHUNK_SIZE - half,
      );
      group.add(mesh);
      grassChunks.push(mesh);
    }
  }

  const treePositions = [];
  guard = 0;
  while (treePositions.length < TREE_COUNT && guard < 20000) {
    guard++;
    let x;
    let z;
    if (treePositions.length < 90) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * heightmap.locations.forest.r * 0.95;
      x = heightmap.locations.forest.x + Math.cos(a) * r;
      z = heightmap.locations.forest.z + Math.sin(a) * r;
    } else {
      x = (rng() * 2 - 1) * half;
      z = (rng() * 2 - 1) * half;
    }
    const biome = heightmap.biomeAt(x, z);
    if (biome === 'river' || biome === 'stone' || biome === 'hill' || biome === 'sand') continue;
    if (heightmap.pathDistance(x, z) < 3) continue;
    if (heightmap.riverDistance(x, z) < 6) continue;
    treePositions.push({ x, z, h: heightmap.heightAt(x, z), s: 0.8 + rng() * 0.9, rot: rng() * Math.PI * 2 });
  }
  counts.trees = treePositions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 3, 5);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b, flatShading: true, transparent: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const coneGeo = new THREE.ConeGeometry(2.3, 5.5, 6);
  const coneMat = new THREE.MeshLambertMaterial({ color: 0x2f7a33, flatShading: true, transparent: true });
  const crowns = new THREE.InstancedMesh(coneGeo, coneMat, treePositions.length);
  const topGeo = new THREE.ConeGeometry(1.6, 3.6, 6);
  const tops = new THREE.InstancedMesh(topGeo, coneMat, treePositions.length);
  const leafColor = new THREE.Color();
  treePositions.forEach((t, i) => {
    dummy.position.set(t.x, t.h + 1.5 * t.s, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(t.x, t.h + (3 + 2.2) * t.s, t.z);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
    dummy.position.set(t.x, t.h + (3 + 4.4) * t.s, t.z);
    dummy.updateMatrix();
    tops.setMatrixAt(i, dummy.matrix);
    leafColor.setHSL(0.33 + rng() * 0.04, 0.55, 0.3 + rng() * 0.12);
    crowns.setColorAt(i, leafColor);
    tops.setColorAt(i, leafColor);
  });
  trunks.castShadow = true;
  crowns.castShadow = true;
  tops.castShadow = true;
  group.add(trunks, crowns, tops);

  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
  const rockColor = new THREE.Color();
  rockPositions.forEach((r, i) => {
    dummy.position.set(r.x, r.h + r.s * 0.25, r.z);
    dummy.rotation.set(rng() * 0.4, r.rot, rng() * 0.4);
    dummy.scale.set(r.s, r.s * 0.75, r.s);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    rockColor.setHSL(0, 0, 0.42 + rng() * 0.22);
    rocks.setColorAt(i, rockColor);
  });
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  group.add(rocks);

  // Flowers: cross-billboard quads, two per flower at 90 degrees, with a
  // procedural petal shape and the instance colour (purple/yellow). The depth
  // material repeats the wind and the petal discard, so the shadow keeps the
  // flower shape and sways with it.
  const flowerList = placeFlowers(heightmap, sampler, seededLcg(heightmap.seed ^ 0xf10e), {
    count: FLOWER_COUNT,
  });
  counts.flowers = flowerList.length;
  const flowerGeo = makeFlowerGeometry();
  const flowerMat = makeFlowerMaterial(grassUniforms);
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerList.length * 2);
  flowers.name = 'flowers';
  flowers.customDepthMaterial = makeFlowerDepthMaterial(grassUniforms);
  flowers.castShadow = true;
  flowers.receiveShadow = true;
  flowers.frustumCulled = false;
  const flowerColor = new THREE.Color();
  flowerList.forEach((f, i) => {
    flowerColor.setHex(f.color);
    for (let q = 0; q < 2; q++) {
      dummy.position.set(f.x, f.h, f.z);
      dummy.rotation.set(0, f.rot + q * Math.PI * 0.5, 0);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      flowers.setMatrixAt(i * 2 + q, dummy.matrix);
      flowers.setColorAt(i * 2 + q, flowerColor);
    }
  });
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  group.add(flowers);

  return {
    group,
    grassChunks,
    counts,
    treePositions,
    rockPositions,
    uniforms: grassUniforms,
    setSeason(name) {
      return setGrassSeason(grassUniforms, name);
    },
    // Fade every canopy when the camera sits inside one, or when the
    // camera-to-player line passes through one. Instanced crowns share
    // one material, so a per-tree fade is not possible; a whole-canopy
    // fade while the line is blocked keeps the player visible and
    // restores as soon as the line clears.
    setCanopyFade(camPos, playerPos) {
      if (!camPos) return;
      let inside = false;
      let trunkBlocked = false;
      // First pass: the trunk case, over every tree. This used to run
      // in one loop that broke on the first line-crossing tree, so a
      // forest tree between the camera and the player broke the scan
      // before the trunk tree was reached and the hard trunk fade
      // never applied. The trunk scan now always completes.
      if (playerPos) {
        for (const t of treePositions) {
          const s = t.s || 1;
          const pd = Math.hypot(t.x - playerPos.x, t.z - playerPos.z);
          // 1.5 * s matches the camera trunk test in player/index.js.
          // The measured walk case stopped 1.4 m from a 1.37 scale
          // trunk, outside the old 1.0 * s test, so the hard fade never
          // fired and the close camera was rejected.
          if (pd < 1.5 * s) { trunkBlocked = true; break; }
          const segX = playerPos.x - camPos.x;
          const segZ = playerPos.z - camPos.z;
          const len2 = segX * segX + segZ * segZ;
          if (len2 > 0) {
            let tt = ((t.x - camPos.x) * segX + (t.z - camPos.z) * segZ) / len2;
            tt = Math.max(0, Math.min(1, tt));
            const nearX = camPos.x + segX * tt;
            const nearZ = camPos.z + segZ * tt;
            const nd = Math.hypot(t.x - nearX, t.z - nearZ);
            const lineY = camPos.y + ((playerPos.y + 1.4) - camPos.y) * tt;
            if (nd < 0.9 * s && lineY > t.h && lineY < t.h + 3.5 * s) { trunkBlocked = true; break; }
          }
        }
      }
      // Second pass: the camera sits inside a canopy, or the
      // camera-to-player line passes through one.
      for (const t of treePositions) {
        const s = t.s || 1;
        const cy = t.h + 5.2 * s;
        const d = Math.hypot(t.x - camPos.x, t.z - camPos.z);
        if (d < 4.5 * s && camPos.y > cy - 3.5 * s && camPos.y < cy + 4 * s) { inside = true; break; }
        if (playerPos) {
          const segX = playerPos.x - camPos.x;
          const segZ = playerPos.z - camPos.z;
          const len2 = segX * segX + segZ * segZ;
          if (len2 > 0) {
            let tt = ((t.x - camPos.x) * segX + (t.z - camPos.z) * segZ) / len2;
            tt = Math.max(0, Math.min(1, tt));
            const nearX = camPos.x + segX * tt;
            const nearZ = camPos.z + segZ * tt;
            const nd = Math.hypot(t.x - nearX, t.z - nearZ);
            const lineY = camPos.y + ((playerPos.y + 1.4) - camPos.y) * tt;
            if (nd < 2.6 * s && lineY > t.h + 1.5 * s && lineY < t.h + 9 * s) { inside = true; break; }
          }
        }
      }
      // 0.12, not 0.22: in a dense forest several cones stack along
      // one view line, and 0.22 each still reads as a solid dark
      // wash. At 0.12 the player behind the faded canopy reads.
      // The trunk case fades harder still, to 0.02. The player stands
      // under one tree, so its own canopy sits directly between the
      // camera and the player on every line, and several cones stack
      // along that line. At 0.12 the stack still reads as a dark
      // green wash. At 0.02 the player reads clearly in daylight.
      coneMat.opacity = trunkBlocked ? 0.02 : (inside ? 0.12 : 1);
      trunkMat.opacity = trunkBlocked ? 0.1 : (inside ? 0.25 : 1);
    },
    update(dt, elapsed, sun) {
      grassUniforms.uTime.value = elapsed;
      if (sun) {
        if (sun.sunDir) grassUniforms.uSunDir.value.copy(sun.sunDir);
        if (sun.sunColor) grassUniforms.uSunColor.value.copy(sun.sunColor);
      }
    },
  };
}
