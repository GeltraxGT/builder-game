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
