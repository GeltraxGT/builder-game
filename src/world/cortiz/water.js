// Cortiz WaterFloor port for the builder-game river.
// Source: refs/stylized-components/src/components/waterFloor/ (MIT,
// Christian Ortiz), read as text only. The GLSL below is that fragment
// and vertex shader rewritten into JS template strings, adapted from a
// camera-following plane to the game's river ribbon geometry. The world
// XZ varying comes from the ribbon positions, not a moving plane.
//
// Data shapes:
//   RippleEvent { x, z, t }
//   RippleConfig { speed, width, decay, strength, rings, spacing }
//   WaterUniforms: uTime, uScale, uSmoothness, uEdgeThreshold,
//   uEdgeSoftness, uFlowX, uFlowZ, uCellSpeed, uNoiseScale,
//   uNoiseFlowSpeed, uDistortAmount, uDeepColor, uMidColor, uMidPos,
//   uHighlight, uOpacity, uDeepOpacity, uFadeDistance, uFadeStrength,
//   uCamXZ, uRippleCenters[8], uRippleTimes[8], uRippleCount,
//   uRippleSpeed, uRippleWidth, uRippleStrength, uRippleDecay,
//   uRippleRings, uRippleSpacing, plus uDaylight and uWaveAmp (below).
//
// Deliberately simplified, honestly recorded:
//   - No WaterWaveSimulation PDE ping-pong pass. Only the cel plus
//     ripple plus bank-glow plus sparkle core is ported. A full PDE
//     sim needs extra render targets and a simulation loop the river
//     ribbon does not justify.
//   - No WaterDepthIntersection screen-space depth pass. The bank glow
//     is an approximation: the ribbon geometry carries an aBank
//     attribute (-1 at the left bank, +1 at the right bank), so the
//     fragment shader knows the distance from the centre line and
//     brightens toward the highlight colour near the banks. This works
//     because the river is a known ribbon, and it needs no extra
//     render target. It cannot glow where an arbitrary object (a rock,
//     a pier) intersects the water, only at the banks.
//   - No SeabedFloor. The riverbed is the terrain mesh under the
//     ribbon, seen through the water alpha.
//   - Vertex waves are present as uWaveAmp but default to 0 (off).
//     A nonzero amplitude moves the surface in Y, which would move
//     the water under the fishing bobber, so it stays off unless a
//     later lane proves the bobber still reads with it on.
//
// Colours are tuned to the game river: deep #1a3a5c, mid #59c0e8,
// highlight white, deepOpacity 0.45. Numeric defaults are the tuned
// Leva values from Cortiz utils/controls.ts (see WATER_DEFAULTS).
import * as THREE from 'three';
import { rippleStore } from './rippleStore.js';

export { rippleStore };

export const WATER_DEFAULTS = {
  // Numeric defaults are the tuned Leva values from Cortiz
  // utils/controls.ts, which is what index.tsx actually applies every
  // frame (its hardcoded uniform block is only the pre-controls
  // fallback). The fallback values (edgeSoftness 0.01, midPos 0.084)
  // turn the ramp nearly binary and the whole river white, so the
  // tuned values are the faithful port.
  scale: 0.23,
  smoothness: 0.46,
  edgeThreshold: 0.09,
  edgeSoftness: 0.1,
  flowX: 0.07,
  flowZ: -0.23,
  cellSpeed: 0.55,
  noiseScale: 0.87,
  noiseFlowSpeed: 0.11,
  distortAmount: 0.26,
  deepColor: '#1a3a5c',
  midColor: '#59c0e8',
  midPos: 0.31,
  highlight: '#ffffff',
  opacity: 1.0,
  deepOpacity: 0.45,
  fadeDistance: 275.0,
  fadeStrength: 1.3,
  waveAmp: 0,
};

// celRamp mirrors the shader's 3-stop ColorRamp segment math in JS so
// node tests can pin it: t is the smoothstepped Voronoi edge value,
// midPos is uMidPos. Returns the deep-to-mid weight, the mid-to-
// highlight weight, and 1 once t has passed midPos.
export function celRamp(t, midPos) {
  const safeMP = Math.max(midPos, 1e-4);
  const seg0 = Math.min(Math.max(t / safeMP, 0), 1);
  const seg1 = Math.min(Math.max((t - safeMP) / Math.max(1 - safeMP, 1e-4), 0), 1);
  const inSeg1 = t >= safeMP ? 1 : 0;
  return { seg0, seg1, inSeg1 };
}

const VERT = /* glsl */ `
  attribute float aBank;
  varying vec2 vWorldPos;
  varying float vBank;
  uniform float uTime;
  uniform float uWaveAmp;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xz;
    vBank = aBank;
    if (uWaveAmp > 0.0) {
      worldPos.y += sin(worldPos.x * 0.8 + uTime * 1.2) * cos(worldPos.z * 0.6 + uTime * 0.9) * uWaveAmp;
    }
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uScale;
  uniform float uSmoothness;
  uniform float uEdgeThreshold;
  uniform float uEdgeSoftness;
  uniform float uFlowX;
  uniform float uFlowZ;
  uniform float uCellSpeed;
  uniform float uNoiseScale;
  uniform float uNoiseFlowSpeed;
  uniform float uDistortAmount;
  uniform vec3  uDeepColor;
  uniform vec3  uMidColor;
  uniform float uMidPos;
  uniform vec3  uHighlight;
  uniform float uOpacity;
  uniform float uDeepOpacity;
  uniform float uFadeDistance;
  uniform float uFadeStrength;
  uniform vec2  uCamXZ;
  uniform float uDaylight;

  uniform vec2  uRippleCenters[8];
  uniform float uRippleTimes[8];
  uniform int   uRippleCount;
  uniform float uRippleSpeed;
  uniform float uRippleWidth;
  uniform float uRippleStrength;
  uniform float uRippleDecay;
  uniform int   uRippleRings;
  uniform float uRippleSpacing;

  varying vec2 vWorldPos;
  varying float vBank;

  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }

  float smin(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * h * k / 6.0;
  }

  vec2 cellPt(vec2 seed) {
    return 0.5 + 0.5 * sin(uTime * uCellSpeed + 6.2831 * seed);
  }

  float voronoiF1(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float md = 8.0;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 n  = vec2(float(x), float(y));
        vec2 pt = cellPt(hash2(i + n));
        md = min(md, length(n + pt - f));
      }
    return md;
  }

  float voronoiSF1(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float res = 8.0;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 n  = vec2(float(x), float(y));
        vec2 pt = cellPt(hash2(i + n));
        res = smin(res, length(n + pt - f), uSmoothness);
      }
    return res;
  }

  float nHash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(nHash(i),                  nHash(i + vec2(1.0, 0.0)), f.x),
      mix(nHash(i + vec2(0.0, 1.0)), nHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 2; i++) { v += a * vnoise(p); p *= 2.0; a *= 0.5; }
    return v;
  }

  float sparkleHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec2 noiseUV  = vWorldPos * uNoiseScale + vec2(uTime * uNoiseFlowSpeed, 0.0);
    float noiseFac = fbm(noiseUV);
    vec2 distort   = vec2(noiseFac - 0.5) * uDistortAmount;

    vec2 uv = vWorldPos * uScale + vec2(uFlowX, uFlowZ) * uTime + distort;

    float f1   = voronoiF1(uv);
    float sf1  = voronoiSF1(uv);

    float edge = f1 - sf1;

    float t = smoothstep(
      uEdgeThreshold - uEdgeSoftness,
      uEdgeThreshold + uEdgeSoftness,
      edge
    );

    float safeMP = max(uMidPos, 1e-4);
    float seg0   = clamp(t / safeMP, 0.0, 1.0);
    float seg1   = clamp((t - safeMP) / max(1.0 - safeMP, 1e-4), 0.0, 1.0);
    float inSeg1 = step(safeMP, t);
    vec3 color   = mix(
      mix(uDeepColor, uMidColor, seg0),
      mix(uMidColor,  uHighlight, seg1),
      inSeg1
    );

    float rippleAcc = 0.0;
    for (int i = 0; i < 8; i++) {
      float isOn    = step(float(i), float(uRippleCount) - 0.5);
      float elapsed = max(uTime - uRippleTimes[i], 0.0);
      float d       = length(vWorldPos - uRippleCenters[i]);

      for (int r = 0; r < 4; r++) {
        float rIsOn    = step(float(r), float(uRippleRings) - 0.5);
        float re       = max(elapsed - float(r) * uRippleSpacing, 0.0);
        float ringR    = re * uRippleSpeed;
        float ringDist = abs(d - ringR);
        float ring     = 1.0 - smoothstep(0.0, uRippleWidth, ringDist);
        float fade     = exp(-re * uRippleDecay);
        rippleAcc     += ring * fade * isOn * rIsOn;
      }
    }
    float ripple = clamp(rippleAcc * uRippleStrength, 0.0, 1.0);

    color = mix(color, uHighlight, ripple);

    // Bank glow: approximation of Cortiz depth intersection, using the
    // ribbon's own cross-river coordinate instead of a depth pass.
    // vBank is -1 at the left bank and +1 at the right bank.
    float bank = smoothstep(0.55, 0.95, abs(vBank));
    color = mix(color, uHighlight, bank * 0.35);

    // Sparkles: a cheap procedural 4-point star twinkle, no geometry,
    // no textures. Gated by daylight so the surface does not glow at
    // night. A rare cell hashes high, then twinkles; the diamond
    // falloff around the cell centre gives the star its points.
    vec2 sparkleCell = floor(vWorldPos * 2.0);
    float sh = sparkleHash(sparkleCell);
    float twinkle = 0.5 + 0.5 * sin(uTime * 3.0 + sh * 40.0);
    vec2 sf = fract(vWorldPos * 2.0) - 0.5;
    float star = 1.0 - smoothstep(0.0, 0.45, abs(sf.x) + abs(sf.y));
    float sparkle = step(0.985, sh) * twinkle * twinkle * star * uDaylight;
    color = mix(color, uHighlight, clamp(sparkle, 0.0, 1.0) * 0.8);

    // Day-night and rain dimming. uDaylight already folds the weather
    // dim in (world.update passes sky daylight times weather dim).
    color *= mix(0.22, 1.0, uDaylight);

    float dist = length(vWorldPos - uCamXZ);
    float fade = 1.0 - pow(clamp(dist / uFadeDistance, 0.0, 1.0), uFadeStrength);

    float alpha = mix(uDeepOpacity, 1.0, max(max(t, ripple), bank * 0.35)) * uOpacity * fade;
    alpha *= mix(0.45, 1.0, uDaylight);
    gl_FragColor = vec4(color, alpha);
  }
`;

export function createWaterMaterial() {
  const d = WATER_DEFAULTS;
  const cfg = rippleStore.getConfig();
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // DoubleSide, not Cortiz FrontSide: the river ribbon's triangle
    // winding faces down (verified live: with FrontSide the ribbon is
    // culled from above and the river is invisible, which the old
    // MeshStandardMaterial river suffered from too). The geometry
    // itself is unchanged.
    side: THREE.DoubleSide,
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: d.scale },
      uSmoothness: { value: d.smoothness },
      uEdgeThreshold: { value: d.edgeThreshold },
      uEdgeSoftness: { value: d.edgeSoftness },
      uFlowX: { value: d.flowX },
      uFlowZ: { value: d.flowZ },
      uCellSpeed: { value: d.cellSpeed },
      uNoiseScale: { value: d.noiseScale },
      uNoiseFlowSpeed: { value: d.noiseFlowSpeed },
      uDistortAmount: { value: d.distortAmount },
      uDeepColor: { value: new THREE.Color(d.deepColor) },
      uMidColor: { value: new THREE.Color(d.midColor) },
      uMidPos: { value: d.midPos },
      uHighlight: { value: new THREE.Color(d.highlight) },
      uOpacity: { value: d.opacity },
      uDeepOpacity: { value: d.deepOpacity },
      uFadeDistance: { value: d.fadeDistance },
      uFadeStrength: { value: d.fadeStrength },
      uCamXZ: { value: new THREE.Vector2() },
      uDaylight: { value: 1 },
      uWaveAmp: { value: d.waveAmp },
      uRippleCenters: { value: Array.from({ length: 8 }, () => new THREE.Vector2()) },
      uRippleTimes: { value: new Array(8).fill(0) },
      uRippleCount: { value: 0 },
      uRippleSpeed: { value: cfg.speed },
      uRippleWidth: { value: cfg.width },
      uRippleStrength: { value: cfg.strength },
      uRippleDecay: { value: cfg.decay },
      uRippleRings: { value: cfg.rings },
      uRippleSpacing: { value: cfg.spacing },
    },
  });
}

// One entry hook for anything that touches the water. The player
// entering the river calls this through world.update.
export function emitRipple(x, z, t) {
  rippleStore.add(x, z, t);
}

// Per-frame sync. cameraOrFocus accepts a camera (position.x/z) or a
// plain focus position ({ x, z }), which is what world.update passes.
// daylight defaults to 1 (full day) and is sky daylight times weather
// dim when the world supplies it.
export function updateWaterMaterial(material, cameraOrFocus, elapsed, daylight = 1) {
  const u = material.uniforms;
  u.uTime.value = elapsed;
  if (cameraOrFocus) {
    const p = cameraOrFocus.position || cameraOrFocus;
    if (typeof p.x === 'number' && typeof p.z === 'number') {
      u.uCamXZ.value.set(p.x, p.z);
    }
  }
  u.uDaylight.value = Math.max(0, Math.min(1, daylight));
  const cfg = rippleStore.getConfig();
  u.uRippleSpeed.value = cfg.speed;
  u.uRippleWidth.value = cfg.width;
  u.uRippleStrength.value = cfg.strength;
  u.uRippleDecay.value = cfg.decay;
  u.uRippleRings.value = cfg.rings;
  u.uRippleSpacing.value = cfg.spacing;
  const ripples = rippleStore.get();
  u.uRippleCount.value = ripples.length;
  for (let i = 0; i < ripples.length; i++) {
    u.uRippleCenters.value[i].set(ripples[i].x, ripples[i].z);
    u.uRippleTimes.value[i] = ripples[i].t;
  }
  return material;
}
