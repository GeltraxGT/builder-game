import * as THREE from 'three';

// Sky dome shader, moving sun, drifting low-poly clouds, day-night light.
// timeOfDay is 0..1: 0.25 sunrise, 0.5 noon, 0.75 sunset, 0 and 1 midnight.
const DAY_TOP = new THREE.Color(0x2f7de1);
const DAY_HORIZON = new THREE.Color(0xbfe3ff);
const SUNSET_TOP = new THREE.Color(0x5a4a8a);
const SUNSET_HORIZON = new THREE.Color(0xff9a52);
const NIGHT_TOP = new THREE.Color(0x0b1026);
const NIGHT_HORIZON = new THREE.Color(0x1c2440);

function lerpColor(a, b, t, out) {
  out.copy(a).lerp(b, t);
  return out;
}

export function buildSky(scene, rng) {
  const group = new THREE.Group();
  group.name = 'sky';

  const uniforms = {
    topColor: { value: new THREE.Color().copy(DAY_TOP) },
    horizonColor: { value: new THREE.Color().copy(DAY_HORIZON) },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color(0xfff2c0) },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDirection;
      uniform vec3 sunColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.65));
        float sunAmount = max(dot(normalize(vDir), normalize(sunDirection)), 0.0);
        col += sunColor * pow(sunAmount, 350.0) * 1.4;
        col += sunColor * pow(sunAmount, 8.0) * 0.18;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), skyMat);
  dome.name = 'skyDome';
  group.add(dome);

  const sunLight = new THREE.DirectionalLight(0xfff2d0, 2.6);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -110;
  sunLight.shadow.camera.right = 110;
  sunLight.shadow.camera.top = 110;
  sunLight.shadow.camera.bottom = -110;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 420;
  sunLight.shadow.bias = -0.0006;
  group.add(sunLight);
  group.add(sunLight.target);

  const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x6f9a4a, 0.9);
  group.add(hemi);

  const clouds = [];
  // Unlit white, so the puffs read white in the frame instead of
  // the grey-blue a Lambert material picks up from the sky light.
  // Opacity stays near 0.9 in clear weather: the old 0.55 cover
  // blended the white down to grey against the blue sky.
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    fog: false,
  });
  const puffGeo = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let j = 0; j < puffs; j++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set((j - puffs / 2) * 3 + rng() * 1.5, rng() * 1.2, rng() * 2 - 1);
      puff.scale.set(3 + rng() * 2.5, 1.4 + rng() * 1, 2 + rng() * 1.5);
      cloud.add(puff);
    }
    // Low and mostly forward (+z), where the default chase camera
    // looks, so at least one cloud sits in the boot frame. The first
    // three clouds are pinned in the forward sky band on purpose.
    // The rest drift across the whole sky.
    if (i < 3) cloud.position.set(-18 + i * 18 + rng() * 8, 14 + rng() * 5, 70 + rng() * 40);
    else cloud.position.set(rng() * 200 - 100, 15 + rng() * 9, rng() * 160 - 40);
    cloud.userData.speed = 0.6 + rng() * 1.2;
    clouds.push(cloud);
    group.add(cloud);
  }

  const tmpTop = new THREE.Color();
  const tmpHorizon = new THREE.Color();

  // Moon and stars. The chase camera looks down about 18 degrees, so
  // the top of the frame is only about 12 degrees above the horizon.
  // The moon sits low in the forward sky, about 3 degrees up, so it
  // lands inside the frame instead of above it. The sun disc is
  // pinned low in the forward sky for the same reason; the shader
  // glow still marks the true sun height in the dome gradient.
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xf2ead0, fog: false, transparent: true, opacity: 0 });
  const moon = new THREE.Mesh(new THREE.CircleGeometry(14, 24), moonMat);
  moon.name = 'moon';
  group.add(moon);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false, transparent: true, opacity: 1 });
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(11, 24), sunMat);
  sunDisc.name = 'sunDisc';
  group.add(sunDisc);
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(320 * 3);
  for (let i = 0; i < 320; i++) {
    const a = rng() * Math.PI * 2;
    const e = rng() * Math.PI * 0.45 + 0.08;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * 400;
    starPos[i * 3 + 1] = Math.sin(e) * 400;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 400;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 });
  const stars = new THREE.Points(starGeo, starMat);
  stars.name = 'stars';
  group.add(stars);
  // A dim ambient floor at night, so the world never goes pitch black.
  const nightAmbient = new THREE.AmbientLight(0x8a9ac0, 0);
  group.add(nightAmbient);

  function update(timeOfDay, weatherDim) {
    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunDir = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0.35).normalize();
    uniforms.sunDirection.value.copy(sunDir);
    const daylight = THREE.MathUtils.clamp((sunDir.y + 0.08) / 0.35, 0, 1);
    const sunset = THREE.MathUtils.clamp(1 - Math.abs(sunDir.y) * 4, 0, 1) * daylight;
    lerpColor(NIGHT_TOP, DAY_TOP, daylight, tmpTop).lerp(SUNSET_TOP, sunset * 0.6);
    lerpColor(NIGHT_HORIZON, DAY_HORIZON, daylight, tmpHorizon).lerp(SUNSET_HORIZON, sunset * 0.7);
    uniforms.topColor.value.copy(tmpTop);
    uniforms.horizonColor.value.copy(tmpHorizon);
    const dim = weatherDim === undefined ? 1 : weatherDim;
    sunLight.position.copy(sunDir).multiplyScalar(180);
    sunLight.intensity = (0.15 + daylight * 2.45) * dim;
    sunLight.color.setHSL(0.11, 0.55, 0.55 + daylight * 0.25);
    sunLight.visible = sunDir.y > -0.12;
    hemi.intensity = 0.25 + daylight * 0.65 * dim;
    uniforms.sunColor.value.setHSL(0.11, sunset > 0.4 ? 0.85 : 0.4, 0.6 + daylight * 0.2);
    const night = 1 - daylight;
    const moonDir = new THREE.Vector3(0.12, 0.06, 0.98).normalize();
    moon.position.copy(moonDir).multiplyScalar(380);
    moon.lookAt(0, 0, 0);
    moonMat.opacity = night * 0.95;
    const sunDiscDir = new THREE.Vector3(sunDir.x * 0.25, 0.09, 0.96).normalize();
    sunDisc.position.copy(sunDiscDir).multiplyScalar(380);
    sunDisc.lookAt(0, 0, 0);
    sunMat.opacity = daylight * 0.95;
    sunDisc.visible = sunDir.y > -0.05;
    starMat.opacity = night * 0.9;
    nightAmbient.intensity = night * 0.35;
    if (scene.fog) {
      scene.fog.color.copy(tmpHorizon);
      scene.background = null;
    }
    return { daylight, sunset, sunDir };
  }

  function updateClouds(dt, weather, daylight) {
    // Clouds are unlit white, so at full opacity they blaze against a
    // black night sky. Their opacity follows daylight: full by day, a
    // faint moonlit trace at night.
    const day = daylight === undefined ? 1 : daylight;
    const base = weather === 'rain' ? 0.98 : weather === 'cloudy' ? 0.95 : 0.92;
    cloudMat.opacity = base * (0.2 + 0.8 * day);
    for (const cloud of clouds) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 110) cloud.position.x = -110;
      cloud.visible = true;
    }
  }

  return { group, sunLight, hemi, clouds, moon, stars, sunDisc, update, updateClouds };
}
