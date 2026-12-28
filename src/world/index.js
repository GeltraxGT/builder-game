import * as THREE from 'three';
import { createHeightmap, mulberry32, DEFAULT_SEED, WATER_LEVEL } from './heightmap.js';
import { createGrassUniforms, setSeason as setGrassSeason } from './cortiz/grass.js';
import { buildTerrain } from './terrain.js';
import { buildSky } from './sky.js';
import { buildWeather, WEATHERS } from './weather.js';
import { buildVegetation } from './vegetation.js';
import { createChunkManager } from './chunks.js';
import { emitRipple } from './cortiz/water.js';

export { createHeightmap, mulberry32, DEFAULT_SEED, WATER_LEVEL, WEATHERS };
export { buildTerrain, buildSky, buildWeather, buildVegetation, createChunkManager };

// createWorld(scene, seed) builds the whole procedural world and returns the
// live handle the game loop drives. The world is deterministic per seed.
// Starter cottage near spawn. A small timber cottage with a terracotta
// pitched roof, a glowing lantern by the door, a flower box, and a log
// pile. It is scenery that shows the visual target on boot, not a
// placeable piece and not a home the player owns.
function buildCottage(THREE, heightmap) {
  const group = new THREE.Group();
  group.name = 'starter-cottage';
  const timber = new THREE.MeshLambertMaterial({ color: 0x9a7b4f, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x7a5f3a, flatShading: true });
  const terracotta = new THREE.MeshLambertMaterial({ color: 0xb4552d, flatShading: true });
  const glow = new THREE.MeshLambertMaterial({ color: 0xffc46b, emissive: 0xff9a2a, emissiveIntensity: 1.2 });
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    group.add(m);
    return m;
  };
  box(4, 2.6, 3.2, timber, 0, 1.3, 0);
  box(4.1, 0.18, 3.3, dark, 0, 2.6, 0);
  // Gable triangles close the triangular gap between the wall top and
  // the pitched roof at the front and back, so the roof no longer
  // reads as an open shell.
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2, 0);
  gableShape.lineTo(2, 0);
  gableShape.lineTo(0, 1.25);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.12, bevelEnabled: false });
  for (const gz of [1.58, -1.7]) {
    const gable = new THREE.Mesh(gableGeo, timber);
    gable.position.set(0, 2.6, gz);
    gable.castShadow = true;
    group.add(gable);
  }
  const left = box(2.6, 0.16, 3.8, terracotta, -1.05, 3.35, 0);
  left.rotation.z = 0.55;
  const right = box(2.6, 0.16, 3.8, terracotta, 1.05, 3.35, 0);
  right.rotation.z = -0.55;
  box(0.16, 0.14, 3.9, dark, 0, 3.85, 0);
  // The door faces -z: the default chase camera looks +z from spawn, so
  // the door must be on the cottage face that looks back at the player.
  // The +z face points away from spawn and the door read as missing.
  const doorMat = new THREE.MeshLambertMaterial({ color: 0x5a3a22, flatShading: true });
  const doorFrameMat = new THREE.MeshLambertMaterial({ color: 0x3a2a1a, flatShading: true });
  box(1.1, 2.0, 0.1, doorFrameMat, 0, 1.0, -1.6);
  box(0.9, 1.8, 0.12, doorMat, 0, 0.9, -1.62);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshLambertMaterial({ color: 0xc9a227, flatShading: true }));
  knob.position.set(0.32, 0.95, -1.7);
  group.add(knob);
  box(0.7, 0.7, 0.1, glow, -1.2, 1.6, -1.62);
  box(1.4, 0.3, 0.3, dark, -1.2, 1.1, -1.7);
  const flowerMat = new THREE.MeshLambertMaterial({ color: 0x9b59d0, flatShading: true });
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), i % 2 ? new THREE.MeshLambertMaterial({ color: 0xf2c230, flatShading: true }) : flowerMat);
    f.position.set(-1.7 + i * 0.35, 1.35, -1.72);
    group.add(f);
  }
  const logMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b, flatShading: true });
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.2, 6), logMat);
    log.rotation.z = Math.PI / 2;
    log.position.set(2.8, 0.18 + i * 0.32, -0.6 + (i % 2) * 0.3);
    log.castShadow = true;
    group.add(log);
  }
  const lantern = new THREE.PointLight(0xff9a2a, 12, 14, 1.8);
  lantern.position.set(1.2, 1.8, -1.9);
  group.add(lantern);
  const cx = 6;
  // +z, not -z: the default chase camera faces +z from spawn, so the
  // cottage must sit ahead of the player to be visible on boot.
  const cz = 12;
  group.position.set(cx, heightmap.heightAt(cx, cz), cz);
  group.rotation.y = 0.5;
  return group;
}

export function createWorld(scene, seed = DEFAULT_SEED) {
  const heightmap = createHeightmap(seed);
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const group = new THREE.Group();
  group.name = 'world';

  // One shared Cortiz uniform bag for the terrain, the blades and the
  // flowers. The terrain mesh is passed to vegetation so grass and flowers
  // can be placed over its triangles.
  const grassUniforms = createGrassUniforms();
  const terrain = buildTerrain(heightmap, rng, grassUniforms);
  const sky = buildSky(scene, rng);
  const weather = buildWeather(scene, rng);
  const vegetation = buildVegetation(heightmap, rng, terrain.mesh, grassUniforms);
  const chunks = createChunkManager(vegetation.grassChunks);

  // Gatherables the player lane reads. Trees and stones are the real
  // rendered positions, so a punch lands on a visible tree or rock.
  // Bushes and leaf spines have no dedicated mesh yet and are placed
  // deterministically in meadow and clearing biomes. Fishing spots sit
  // on the river line. Tillable soil is meadow or clearing near the river.
  const gatherables = [
    ...(vegetation.treePositions || []).map((t, i) => ({ kind: 'tree', id: `tree-${i}`, pos: { x: t.x, z: t.z }, s: t.s || 1 })),
    ...(vegetation.rockPositions || []).slice(0, 120).map((r, i) => ({ kind: 'stone', id: `stone-${i}`, pos: { x: r.x, z: r.z } })),
  ];
  {
    const bushRng = mulberry32(seed ^ 0x51ab);
    let bushes = 0;
    let leaves = 0;
    let guard = 0;
    while ((bushes < 40 || leaves < 20) && guard < 4000) {
      guard += 1;
      const x = (bushRng() * 2 - 1) * 128;
      const z = (bushRng() * 2 - 1) * 128;
      const biome = heightmap.biomeAt(x, z);
      if (biome !== 'meadow' && biome !== 'clearing') continue;
      if (bushes < 40) {
        gatherables.push({ kind: 'bush', id: `bush-${bushes}`, pos: { x, z } });
        bushes += 1;
      } else if (leaves < 20) {
        gatherables.push({ kind: 'leaf', id: `leaf-${leaves}`, pos: { x, z } });
        leaves += 1;
      }
    }
  }
  const fishingSpots = [];
  for (let z = -60; z <= 60; z += 15) {
    fishingSpots.push({ id: `fish-${z}`, x: heightmap.riverX(z), z });
  }
  function isTillable(x, z) {
    const biome = heightmap.biomeAt(x, z);
    if (biome !== 'meadow' && biome !== 'clearing') return false;
    return heightmap.riverDistance(x, z) < 25;
  }

  group.add(terrain.group, sky.group, weather.group, vegetation.group);
  group.add(buildCottage(THREE, heightmap));
  scene.add(group);

  const state = {
    weather: 'clear',
    timeOfDay: 0.35,
    day: 1,
    flags: { isRaining: false },
  };
  let elapsed = 0;
  let focus = { x: 0, y: 0, z: 0 };
  let wasInRiver = false;
  let lastRippleAt = -Infinity;

  const world = {
    group,
    scene,
    seed,
    heightmap,
    locations: heightmap.locations,
    state,
    counts: vegetation.counts,
    gatherables,
    fishingSpots,
    isTillable,
    riverDistance(x, z) {
      return heightmap.riverDistance(x, z);
    },
    get weather() {
      return state.weather;
    },
    get timeOfDay() {
      return state.timeOfDay;
    },
    heightAt(x, z) {
      return heightmap.heightAt(x, z);
    },
    biomeAt(x, z) {
      return heightmap.biomeAt(x, z);
    },
    setWeather(name) {
      if (!weather.setWeather(name)) return false;
      state.weather = name;
      state.flags.isRaining = name === 'rain';
      return true;
    },
    // Only Spring and Autumn grass presets exist. Summer grass is green,
    // so it takes the Spring preset; winter grass is dry, so it takes the
    // Autumn preset. state.season keeps the game season the HUD shows;
    // state.grassSeason records the preset actually applied.
    setSeason(name) {
      const preset = name === 'autumn' || name === 'winter' ? 'autumn' : 'spring';
      const ok = setGrassSeason(grassUniforms, preset);
      if (ok) {
        state.season = name;
        state.grassSeason = preset;
      }
      return ok;
    },
    setFocus(pos) {
      if (pos) focus = pos;
    },
    setCanopyFade(camPos, playerPos) {
      if (vegetation && typeof vegetation.setCanopyFade === 'function') vegetation.setCanopyFade(camPos, playerPos);
    },
    update(dt, timeOfDay, focusPos) {
      elapsed += dt;
      if (typeof timeOfDay === 'number') {
        state.timeOfDay = ((timeOfDay % 1) + 1) % 1;
      } else {
        state.timeOfDay = (state.timeOfDay + dt / 240) % 1;
      }
      if (focusPos) focus = focusPos;
      const skyInfo = sky.update(state.timeOfDay, weather.dim);
      sky.updateClouds(dt, state.weather, skyInfo.daylight);
      weather.update(dt, focus);
      // Daylight folds the weather dim in, so the river dims at night
      // and in rain. The focus position doubles as the camera XZ proxy
      // for the shader distance fade; the camera follows the player.
      const daylight = skyInfo.daylight * weather.dim;
      terrain.water.update(focus, elapsed, daylight);
      // River entry ripple: the focus crossing into riverDistance
      // under 2 emits one ripple, throttled to at most one per 0.8 s
      // while wading. Fishing and water collection are untouched.
      const inRiver = heightmap.riverDistance(focus.x, focus.z) < 2;
      if (inRiver && (!wasInRiver || elapsed - lastRippleAt >= 0.8)) {
        emitRipple(focus.x, focus.z, elapsed);
        lastRippleAt = elapsed;
      }
      wasInRiver = inRiver;
      vegetation.update(dt, elapsed, { sunDir: skyInfo.sunDir, sunColor: sky.sunLight.color });
      chunks.update(focus);
      return skyInfo;
    },
    dispose() {
      scene.remove(group);
    },
  };
  return world;
}
