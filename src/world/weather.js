import * as THREE from 'three';

// Weather is a small state machine. Only three states exist, so an invalid
// name is rejected instead of adding a fourth branch somewhere else.
export const WEATHERS = {
  clear: { cloudCover: 0.55, rain: 0, fogNear: 90, fogFar: 380, dim: 1 },
  cloudy: { cloudCover: 0.9, rain: 0, fogNear: 60, fogFar: 260, dim: 0.75 },
  rain: { cloudCover: 0.98, rain: 1, fogNear: 35, fogFar: 170, dim: 0.55 },
};

const RAIN_COUNT = 1600;
const RAIN_AREA = 70;
const RAIN_HEIGHT = 42;

export function buildWeather(scene, rng) {
  const group = new THREE.Group();
  group.name = 'weather';

  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(RAIN_COUNT * 3);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainPos[i * 3] = (rng() - 0.5) * RAIN_AREA;
    rainPos[i * 3 + 1] = rng() * RAIN_HEIGHT;
    rainPos[i * 3 + 2] = (rng() - 0.5) * RAIN_AREA;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0x9db8d6,
    size: 0.45,
    transparent: true,
    opacity: 0.75,
    sizeAttenuation: true,
  });
  const rain = new THREE.Points(rainGeo, rainMat);
  rain.name = 'rain';
  rain.visible = false;
  rain.frustumCulled = false;
  group.add(rain);

  let current = 'clear';
  let target = WEATHERS.clear;
  let fogNear = WEATHERS.clear.fogNear;
  let fogFar = WEATHERS.clear.fogFar;

  if (!scene.fog) {
    scene.fog = new THREE.Fog(0xbfe3ff, fogNear, fogFar);
  }

  function setWeather(name) {
    if (!WEATHERS[name]) return false;
    current = name;
    target = WEATHERS[name];
    rain.visible = target.rain > 0;
    return true;
  }

  function update(dt, focus) {
    const speed = 1 - Math.exp(-dt * 1.5);
    fogNear += (target.fogNear - fogNear) * speed;
    fogFar += (target.fogFar - fogFar) * speed;
    scene.fog.near = fogNear;
    scene.fog.far = fogFar;
    if (rain.visible) {
      const fx = focus ? focus.x : 0;
      const fz = focus ? focus.z : 0;
      rain.position.set(fx, 0, fz);
      const pos = rainGeo.attributes.position;
      for (let i = 0; i < RAIN_COUNT; i++) {
        let y = pos.getY(i) - dt * 26;
        if (y < 0) {
          y = RAIN_HEIGHT;
          pos.setX(i, (rng() - 0.5) * RAIN_AREA);
          pos.setZ(i, (rng() - 0.5) * RAIN_AREA);
        }
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }
    return current;
  }

  return {
    group,
    rain,
    get weather() {
      return current;
    },
    get dim() {
      return target.dim;
    },
    setWeather,
    update,
  };
}
