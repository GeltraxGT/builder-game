import * as THREE from 'three';
import { createHeightmap, mulberry32, DEFAULT_SEED, WATER_LEVEL } from './heightmap.js';
import { buildTerrain } from './terrain.js';
import { buildSky } from './sky.js';
import { buildWeather, WEATHERS } from './weather.js';
import { buildVegetation } from './vegetation.js';
import { createChunkManager } from './chunks.js';

export { createHeightmap, mulberry32, DEFAULT_SEED, WATER_LEVEL, WEATHERS };
export { buildTerrain, buildSky, buildWeather, buildVegetation, createChunkManager };

// createWorld(scene, seed) builds the whole procedural world and returns the
// live handle the game loop drives. The world is deterministic per seed.
export function createWorld(scene, seed = DEFAULT_SEED) {
  const heightmap = createHeightmap(seed);
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const group = new THREE.Group();
  group.name = 'world';

  const terrain = buildTerrain(heightmap, rng);
  const sky = buildSky(scene, rng);
  const weather = buildWeather(scene, rng);
  const vegetation = buildVegetation(heightmap, rng);
  const chunks = createChunkManager(vegetation.grassChunks);

  // Gatherables the player lane reads. Trees and stones are the real
  // rendered positions, so a punch lands on a visible tree or rock.
  // Bushes and leaf spines have no dedicated mesh yet and are placed
  // deterministically in meadow and clearing biomes. Fishing spots sit
  // on the river line. Tillable soil is meadow or clearing near the river.
  const gatherables = [
    ...(vegetation.treePositions || []).map((t, i) => ({ kind: 'tree', id: `tree-${i}`, pos: { x: t.x, z: t.z } })),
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
  scene.add(group);

  const state = {
    weather: 'clear',
    timeOfDay: 0.35,
    day: 1,
    flags: { isRaining: false },
  };
  let elapsed = 0;
  let focus = { x: 0, y: 0, z: 0 };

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
    setFocus(pos) {
      if (pos) focus = pos;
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
      sky.updateClouds(dt, state.weather);
      weather.update(dt, focus);
      terrain.water.update(elapsed);
      vegetation.update(dt, elapsed);
      chunks.update(focus);
      return skyInfo;
    },
    dispose() {
      scene.remove(group);
    },
  };
  return world;
}
