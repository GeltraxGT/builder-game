// Cortiz GrassField port, vanilla Three.js 0.170.0, plain JS.
// Source: refs/stylized-components/src/components/grassField (MIT, Christian
// Ortiz). The GLSL below was rewritten into JS template strings from those
// files, adapted to Three 0.170.0 Lambert chunks. No files were copied and
// nothing in refs/ was executed.
//
// What was ported: the 7-vertex tapered blade strip with quadratic wind (with
// the local-space fix), the shared groundDirt FBM dirt mask, rock trampling,
// the per-blade ring-averaged soft shadow, translucency back-light, the
// ground material (dirt, variation, grain, fake relief), cross-billboard
// flowers with wind and dirt cull, the shared uniform bag, and the Spring and
// Autumn presets (reset-then-apply).
//
// What was deliberately simplified:
// - No debug/breakdown views, no Leva, no pine/bark materials. Game trees are
//   cones, not GLB pines, and no bark textures exist here.
// - No Mars preset. Spring and Autumn only.
// - No texture maps exist in the game, so the flower palette lookup is
//   replaced by a procedural petal: the fragment shader discards outside a
//   five-petal disc plus a stem strip, and colours the petals from the
//   instance colour (purple/yellow, matching the old flower colours).
// - The wind-fix switch (uWindFixLocal) is gone. The fix is always on.
// - uTintFloor defaults to 0.6, not Cortiz 1.0. At 1.0 the terrain would take
//   the blade bottom colour wholesale and lose its biome vertex colours, so
//   the ground shader blends the vertex colours toward the blade bottom
//   colour instead of replacing them.
// - Paths cannot reach the shader (no path uniform exists), so the dirt mask
//   covers organic patches only. Blades with pathDistance under 0.9 are
//   shortened on the CPU at placement time instead, and the terrain vertex
//   colours already paint the path itself.
//
// Data shapes:
// - Uniforms bag: one object, created by createGrassUniforms, shared by the
//   blade, ground and flower materials. Every entry is a { value } uniform.
// - Blade instance: { x, z, h, scale, rot }. scale is the blade length; the
//   width is the preset constant BLADE_WIDTH. scale already includes any
//   path shortening.
// - Flower instance: { x, z, h, scale, rot, color }.
import * as THREE from 'three';

export const MAX_ROCKS = 24;
export const MAX_SHADOW_TAPS = 4;
export const BLADE_WIDTH = 0.08;
export const BLADE_MIN_LENGTH = 0.2;
export const BLADE_MAX_LENGTH = 0.32;
export const FLOWER_COUNT = 900;
export const GRASS_PER_CHUNK = 350;
export const PATH_SHORTEN = 0.3;
export const PATH_SHORTEN_DIST = 0.9;

// Spring is the baseline. Every value any preset touches must be declared
// here, because applyGrassPreset resets to Spring before applying deltas.
const SPRING = {
  uTime: 0,
  // uWindStrength 0.6, not Cortiz 0.1: the shader adds the wind offset in
  // blade-local space, where x is scaled by BLADE_WIDTH (0.08), so 0.1
  // moved a tip about 1 cm and no sway showed. At 0.6 the tip moves
  // about 8 cm, visible in a close-up without blowing the field over.
  uWindStrength: 0.6,
  uWindSpeed: 1.3,
  uWindFreq: 0.4,
  uWindTurb: 0.3,
  uWindLean: 0.5,
  uWindDir: [1, 0],
  uGrassBottom: '#4f7c13',
  uGrassTop: '#79a01c',
  uBrightness: 0.8,
  uGradStart: 0.15,
  uGradEnd: 1.0,
  uGradPower: 1.6,
  uPatchLush: '#6f9a2a',
  uPatchDry: '#b8a94e',
  uPatchStrength: 0.35,
  uPatchScale: 0.15,
  uPatchBias: 1.6,
  uShadowStrength: 0.6,
  uShadowSamples: 4,
  uShadowSampleY: 0.4,
  uShadowRadius: 0.3,
  uDirtColor: '#ac956c',
  uDirtScale: 0.4,
  uDirtCoverage: 0.3,
  uDirtSoftness: 0.06,
  uDirtWarp: 0.2,
  uDirtCut: 1.0,
  uDirtBlend: 0.8,
  uRocks: Array.from({ length: MAX_ROCKS }, () => [0, 0, 0, 0]),
  uRockCount: 0,
  // uRockRadiusMul 1.6, not 1.0: the dirt mask already bares the ground
  // inside a rock's own radius, so at 1.0 there were almost no blades
  // left to flatten and the trample was invisible. At 1.6 the flatten
  // and splay reach past the bare ring into standing grass.
  uRockRadiusMul: 1.6,
  uRockFalloff: 0.5,
  uRockFlatten: 0.85,
  uRockBend: 0.25,
  uSunDir: [0, 1, 0],
  uSunColor: '#ffffff',
  uTransColor: '#c1e54d',
  uTransStrength: 2.5,
  uTransPower: 3.0,
  uTransTip: 0.6,
  uTransShadow: 1.0,
  uTintFloor: 0.6,
  uFlatFloorNormal: 1,
  uGndVarColor: '#c4a77d',
  uGndVarScale: 1.24,
  uGndVarStrength: 0.9,
  uGndGrainScale: 6.7,
  uGndGrainStrength: 0.95,
  uGndReliefScale: 0.5,
  uGndReliefStrength: 0.0,
  uBendAmp: 0.12,
  uBendFreq: 3.0,
  uFlDirtMax: 0.15,
  uColorStem: '#648029',
};

const AUTUMN = {
  uGrassBottom: '#7e8005',
  uGrassTop: '#d2db18',
  uDirtColor: '#e2b329',
  uDirtCoverage: 0.48,
  uDirtScale: 0.26,
  uDirtSoftness: 0.11,
  uDirtCut: 0.7,
  uDirtBlend: 1,
  uGndVarColor: '#ffc866',
  uGndVarStrength: 0.9,
  uTransColor: '#f8f454',
  uTransStrength: 3,
};

export const GRASS_PRESETS = { spring: SPRING, autumn: AUTUMN };

function writeUniform(uniforms, key, value) {
  const u = uniforms[key];
  if (!u) return;
  if (typeof value === 'string') {
    u.value.set(value);
  } else if (Array.isArray(value) && typeof value[0] === 'number' && u.value && typeof u.value.set === 'function' && 'x' in u.value) {
    if ('z' in u.value && value.length > 2) u.value.set(value[0], value[1], value[2]);
    else if ('y' in u.value) u.value.set(value[0], value[1]);
  } else if (Array.isArray(value) && Array.isArray(value[0])) {
    for (let i = 0; i < value.length && i < u.value.length; i++) {
      u.value[i].set(value[i][0], value[i][1], value[i][2], value[i][3]);
    }
  } else {
    u.value = value;
  }
}

export function createGrassUniforms() {
  const uniforms = {};
  for (const [key, value] of Object.entries(SPRING)) {
    if (typeof value === 'string') uniforms[key] = { value: new THREE.Color(value) };
    else if (Array.isArray(value) && Array.isArray(value[0])) {
      uniforms[key] = { value: value.map((v) => new THREE.Vector4(v[0], v[1], v[2], v[3])) };
    } else if (Array.isArray(value)) {
      uniforms[key] = { value: value.length === 3 ? new THREE.Vector3(...value) : new THREE.Vector2(...value) };
    } else {
      uniforms[key] = { value };
    }
  }
  return uniforms;
}

// Reset to Spring first, then apply the named preset's deltas, so switching
// A -> B -> A lands back on A. Returns false for an unknown preset name.
// uTime is not reset: it is the running wind clock, and resetting it to 0
// on every season switch snapped the wind phase. uRocks and uRockCount
// are not reset either: they are fed once at build by feedRockUniforms,
// and resetting them here wiped the trample data on every season call,
// including the boot call that wires the season to the world.
export function applyGrassPreset(uniforms, name) {
  if (name !== 'spring' && name !== 'autumn') return false;
  for (const [key, value] of Object.entries(SPRING)) {
    if (key === 'uTime' || key === 'uRocks' || key === 'uRockCount') continue;
    writeUniform(uniforms, key, value);
  }
  if (name === 'autumn') {
    for (const [key, value] of Object.entries(AUTUMN)) writeUniform(uniforms, key, value);
  }
  return true;
}

export function setSeason(uniforms, name) {
  return applyGrassPreset(uniforms, name);
}

// Feed the largest rocks into the trampling uniforms. rockPositions entries
// are { x, z, s } in world space; the shader reads xyz as centre and w as
// radius, so w is the rock's horizontal scale. Only the largest 24 fit.
export function feedRockUniforms(uniforms, rockPositions) {
  const sorted = [...rockPositions].sort((a, b) => (b.s || 1) - (a.s || 1));
  const count = Math.min(MAX_ROCKS, sorted.length);
  for (let i = 0; i < MAX_ROCKS; i++) {
    const r = i < count ? sorted[i] : null;
    uniforms.uRocks.value[i].set(r ? r.x : 0, 0, r ? r.z : 0, r ? (r.s || 1) : 0);
  }
  uniforms.uRockCount.value = count;
  return count;
}

// Seeded LCG, same constants as Cortiz. The same seed always gives the same
// layout.
export function seededLcg(seed) {
  let s = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

// JS mirror of the GLSL groundDirt, for tests and CPU-side checks. It must
// stay in lockstep with GROUND_MASK_GLSL below.
function gmFract(v) {
  return v - Math.floor(v);
}
function gmHash(px, py) {
  let x = gmFract(px * 127.1);
  let y = gmFract(py * 311.7);
  const d = x * (x + 19.19) + y * (y + 19.19);
  x += d;
  y += d;
  return gmFract(x * y);
}
function gmNoise(px, py) {
  const ix = Math.floor(px);
  const iz = Math.floor(py);
  const fx = px - ix;
  const fz = py - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = gmHash(ix, iz);
  const b = gmHash(ix + 1, iz);
  const c = gmHash(ix, iz + 1);
  const d = gmHash(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function gmFbm(px, py) {
  let v = 0;
  let a = 0.5;
  let n = 0;
  for (let i = 0; i < 4; i++) {
    v += a * gmNoise(px, py);
    n += a;
    const nx = px * 2.03 + 3.1;
    const ny = py * 2.03 + 7.7;
    px = nx;
    py = ny;
    a *= 0.5;
  }
  return v / Math.max(n, 0.001);
}
function gmSmoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function groundDirtJS(x, z, uniforms) {
  const scale = uniforms.uDirtScale.value;
  const coverage = uniforms.uDirtCoverage.value;
  const softness = uniforms.uDirtSoftness.value;
  const warp = uniforms.uDirtWarp.value;
  let px = x * scale;
  let py = z * scale;
  if (warp > 0.001) {
    const wx = gmFbm(px + 11.3, py + 2.7);
    const wy = gmFbm(px + 5.9, py + 17.1);
    px += (wx - 0.5) * warp;
    py += (wy - 0.5) * warp;
  }
  const n = gmFbm(px, py);
  const threshold = 1.0 - coverage;
  return gmSmoothstep(threshold - softness, threshold + softness, n);
}

// Area-weighted sampling of a mesh's triangles. mesh.matrixWorld must already
// be resolved by the caller. Reads the position/index arrays directly, so it
// works on a real THREE.Mesh and on the plain fake meshes the tests use.
export function buildSurfaceSampler(mesh) {
  const pos = mesh.geometry.attributes.position;
  const arr = pos.array;
  const idx = mesh.geometry.index ? mesh.geometry.index.array : null;
  const e = mesh.matrixWorld ? mesh.matrixWorld.elements : null;
  const verts = [];
  const cumArea = [];
  let totalArea = 0;
  const triCount = idx ? idx.length / 3 : pos.count / 3;
  const p = new Float64Array(9);
  for (let f = 0; f < triCount; f++) {
    const i0 = idx ? idx[f * 3] : f * 3;
    const i1 = idx ? idx[f * 3 + 1] : f * 3 + 1;
    const i2 = idx ? idx[f * 3 + 2] : f * 3 + 2;
    for (let k = 0; k < 3; k++) {
      const vi = [i0, i1, i2][k];
      const x = arr[vi * 3];
      const y = arr[vi * 3 + 1];
      const z = arr[vi * 3 + 2];
      if (e) {
        p[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
        p[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        p[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      } else {
        p[k * 3] = x;
        p[k * 3 + 1] = y;
        p[k * 3 + 2] = z;
      }
    }
    const abx = p[3] - p[0];
    const aby = p[4] - p[1];
    const abz = p[5] - p[2];
    const acx = p[6] - p[0];
    const acy = p[7] - p[1];
    const acz = p[8] - p[2];
    const cx = aby * acz - abz * acy;
    const cy = abz * acx - abx * acz;
    const cz = abx * acy - aby * acx;
    const dbl = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (dbl < 1e-8) continue;
    totalArea += dbl * 0.5;
    cumArea.push(totalArea);
    for (let k = 0; k < 9; k++) verts.push(p[k]);
  }
  return { verts, cumArea, totalArea };
}

// Area-weighted random point on the sampled surface. out needs a set(x, y, z)
// method, which THREE.Vector3 has.
export function samplePoint(sampler, rng, out) {
  const r = rng() * sampler.totalArea;
  let lo = 0;
  let hi = sampler.cumArea.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sampler.cumArea[mid] < r) lo = mid + 1;
    else hi = mid;
  }
  const t = lo * 9;
  let u = rng();
  let v = rng();
  if (u + v > 1) {
    u = 1 - u;
    v = 1 - v;
  }
  const w = 1 - u - v;
  return out.set(
    sampler.verts[t] * w + sampler.verts[t + 3] * u + sampler.verts[t + 6] * v,
    sampler.verts[t + 1] * w + sampler.verts[t + 4] * u + sampler.verts[t + 7] * v,
    sampler.verts[t + 2] * w + sampler.verts[t + 5] * u + sampler.verts[t + 8] * v,
  );
}

// ── Shared dirt mask ────────────────────────────────────────────────────────
// One function for ground, blades and flowers, so all three agree on where
// the bare earth is. groundDirt returns 0 (full grass) to 1 (bare dirt).
export const GROUND_MASK_UNIFORMS = /* glsl */ `
  uniform vec3  uDirtColor;
  uniform float uDirtScale;
  uniform float uDirtCoverage;
  uniform float uDirtSoftness;
  uniform float uDirtWarp;
`;

export const GROUND_MASK_GLSL = /* glsl */ `
  float _gmHash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 19.19);
    return fract(p.x * p.y);
  }

  float _gmNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(_gmHash(i),                  _gmHash(i + vec2(1.0, 0.0)), u.x),
      mix(_gmHash(i + vec2(0.0, 1.0)), _gmHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float _gmFbm(vec2 p) {
    float v = 0.0, a = 0.5, n = 0.0;
    for (int i = 0; i < 4; i++) {
      v += a * _gmNoise(p);
      n += a;
      p = p * 2.03 + vec2(3.1, 7.7);
      a *= 0.5;
    }
    return v / max(n, 0.001);
  }

  float groundDirt(vec2 worldXZ) {
    vec2 p = worldXZ * uDirtScale;
    if (uDirtWarp > 0.001) {
      vec2 w = vec2(_gmFbm(p + vec2(11.3, 2.7)), _gmFbm(p + vec2(5.9, 17.1)));
      p += (w - 0.5) * uDirtWarp;
    }
    float n = _gmFbm(p);
    float threshold = 1.0 - uDirtCoverage;
    return smoothstep(threshold - uDirtSoftness, threshold + uDirtSoftness, n);
  }
`;

// ── Blade vertex ────────────────────────────────────────────────────────────
// GRASS_BLADE_UNIFORMS goes after #include <common> (vertex), GRASS_BLADE_VERTEX
// replaces #include <begin_vertex>, GRASS_SHADOW_VERTEX replaces
// #include <worldpos_vertex>. A blade is a 7-vertex strip, y = 0 at the base
// and y = 1 at the tip. Three effects ride on that height: wind (quadratic
// mask, base pinned), dirt (shortened and recolored), trampling (pressed flat
// and splayed under a rock).
export const GRASS_BLADE_UNIFORMS = /* glsl */ `
  uniform float uTime;
  uniform float uWindStrength;
  uniform float uWindSpeed;
  uniform float uWindFreq;
  uniform float uWindTurb;
  uniform float uWindLean;
  uniform vec2  uWindDir;

  varying float vBH;
  varying vec3  vWorldPos;
  varying vec3  vBladeN;
  varying float vDirt;
  varying float vPatch;
  uniform float uPatchScale;
  varying float vRockInfl;

  uniform float uDirtCut;
  uniform float uShadowSampleY;
  uniform float uShadowRadius;

  #ifdef USE_SHADOWMAP
    varying vec4 vGrassShCoord[ GRASS_SHADOW_TAPS ];
  #endif

  uniform vec4  uRocks[ MAX_ROCKS ];
  uniform int   uRockCount;
  uniform float uRockRadiusMul;
  uniform float uRockFalloff;
  uniform float uRockFlatten;
  uniform float uRockBend;
`;

export const GRASS_BLADE_VERTEX = /* glsl */ `
  #include <begin_vertex>

  vec2 baseXZ = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
  vDirt = groundDirt(baseXZ);
  vPatch = _gmFbm(baseXZ * uPatchScale);

  float rockInfl = 0.0;
  vec2  rockAway = vec2(1.0, 0.0);
  for (int i = 0; i < MAX_ROCKS; i++) {
    if (i >= uRockCount) break;
    vec4  rock = uRocks[i];
    vec2  d    = baseXZ - rock.xz;
    float dist = length(d);
    float rad  = rock.w * uRockRadiusMul;
    float infl = 1.0 - smoothstep(rad, rad + uRockFalloff, dist);
    if (infl > rockInfl) {
      rockInfl = infl;
      rockAway = dist > 1e-4 ? d / dist : vec2(1.0, 0.0);
    }
  }
  vRockInfl = rockInfl;

  float shrink = (1.0 - uDirtCut * vDirt) * (1.0 - uRockFlatten * rockInfl);
  transformed.y *= shrink;

  vBH = position.y * shrink;
  float hMask = vBH * vBH;

  vec3 wPos = (instanceMatrix * vec4(position, 1.0)).xyz;
  vWorldPos = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;

  float primary = sin(dot(wPos.xz, uWindDir) * uWindFreq + uTime * uWindSpeed);
  float second  = sin(dot(wPos.xz, uWindDir) * uWindFreq * 2.6 + uTime * uWindSpeed * 1.8 + 1.3) * 0.35;
  vec2  perp    = vec2(-uWindDir.y, uWindDir.x);
  float turb    = sin(dot(wPos.xz, perp) * uWindFreq * 1.9 + uTime * uWindSpeed * 0.7 + 2.6) * uWindTurb;
  float swing   = (primary + second + turb) * uWindStrength * hMask;
  float lean    = uWindLean * hMask;

  // Wind is a world-space vector but transformed is in blade-local space, and
  // every blade has a random Y rotation, so local +X points a different way
  // per blade and they would fan out instead of leaning together. Bring the
  // wind into local space by inverting the instance rotation. Normalizing the
  // columns strips the non-uniform scale, leaving a pure rotation whose
  // transpose is its inverse.
  mat3 instRot = mat3(
    normalize(vec3(instanceMatrix[0])),
    normalize(vec3(instanceMatrix[1])),
    normalize(vec3(instanceMatrix[2]))
  );
  vec3 windLocal = transpose(instRot) * vec3(uWindDir.x, 0.0, uWindDir.y);
  transformed += windLocal * (swing + lean);

  if (rockInfl > 0.001) {
    vec3 awayLocal = transpose(instRot) * vec3(rockAway.x, 0.0, rockAway.y);
    transformed += awayLocal * (uRockBend * rockInfl * hMask);
  }

  vBladeN = normalize(mat3(modelMatrix) * instRot * normal);
`;

// Soft per-blade shadow. Disables Lambert's own single-sample shadow by
// shoving the world position it reads outside the shadow frustum, and builds
// a ring of shadow coordinates the fragment averages, so a moving shadow edge
// fades across a blade instead of snapping it lit or dark.
export const GRASS_SHADOW_VERTEX = /* glsl */ `
  #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
    vec4 worldPosition = vec4( 1e6, 1e6, 1e6, 1.0 );
  #endif

  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    vec3 _shBase = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
    vec3 _shTip  = ( modelMatrix * instanceMatrix * vec4( 0.0, 1.0, 0.0, 1.0 ) ).xyz;
    vec3 _shCenter = mix( _shBase, _shTip, uShadowSampleY );

    float _rot = fract( sin( dot( _shBase.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * 6.2831853;

    for ( int _k = 0; _k < GRASS_SHADOW_TAPS; _k++ ) {
      float _a   = _rot + 6.2831853 * ( float( _k ) + 0.5 ) / float( GRASS_SHADOW_TAPS );
      vec2  _off = vec2( cos( _a ), sin( _a ) ) * uShadowRadius;
      vGrassShCoord[ _k ] = directionalShadowMatrix[ 0 ] * vec4( _shCenter + vec3( _off.x, 0.0, _off.y ), 1.0 );
    }
  #endif
`;

function bladeHalfWidth(t) {
  return 0.5 * Math.pow(1 - t, 1.2);
}

// Blade geometry, unit size (base width 1, height 1), flat in XY. The
// instance matrix scales it to a real blade. With segments = 3 the layout is
// v6 tip (y = 1.00), v4-v5 (y = 0.66), v2-v3 (y = 0.33), v0-v1 base (y = 0).
export function makeBladeGeometry(segments = 3) {
  const seg = Math.max(1, Math.round(segments));
  const positions = new Float32Array((seg * 2 + 1) * 3);
  for (let i = 0; i < seg; i++) {
    const t = i / seg;
    const w = bladeHalfWidth(t);
    positions[i * 6 + 0] = -w;
    positions[i * 6 + 1] = t;
    positions[i * 6 + 3] = w;
    positions[i * 6 + 4] = t;
  }
  positions[seg * 6 + 1] = 1;
  const indices = [];
  for (let i = 0; i < seg - 1; i++) {
    const l = i * 2;
    const r = l + 1;
    const nl = l + 2;
    const nr = l + 3;
    indices.push(l, nl, r, r, nl, nr);
  }
  const lastL = (seg - 1) * 2;
  indices.push(lastL, seg * 2, lastL + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// MeshLambertMaterial, not a raw ShaderMaterial: Lambert already carries
// Three's shadow-receiving pipeline, so the blades receive shadows with
// nothing more than receiveShadow = true. The shading normal of every blade
// is forced to +Y, so lighting depends only on where a blade stands, not how
// it is turned, and the field does not shimmer. Translucency still uses the
// real facing direction, passed separately as vBladeN.
export function makeBladeMaterial(u) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      #define MAX_ROCKS ${MAX_ROCKS}
      #define GRASS_SHADOW_TAPS ${MAX_SHADOW_TAPS}
      ${GROUND_MASK_UNIFORMS}
      ${GROUND_MASK_GLSL}
      ${GRASS_BLADE_UNIFORMS}`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      GRASS_BLADE_VERTEX,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      GRASS_SHADOW_VERTEX,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      `#include <defaultnormal_vertex>
      transformedNormal = normalize( mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ) );`,
    );

    shader.fragmentShader =
      `#define GRASS_SHADOW_TAPS ${MAX_SHADOW_TAPS}
      varying float vBH;
      varying vec3  vWorldPos;
      varying vec3  vBladeN;
      varying float vDirt;
      varying float vPatch;
      uniform vec3  uGrassBottom;
      uniform vec3  uGrassTop;
      uniform float uBrightness;
      uniform float uGradStart;
      uniform float uGradEnd;
      uniform float uGradPower;
      uniform vec3  uDirtColor;
      uniform float uDirtBlend;
      uniform vec3  uPatchLush;
      uniform vec3  uPatchDry;
      uniform float uPatchStrength;
      uniform float uPatchBias;
      uniform int   uShadowSamples;
      uniform float uShadowStrength;
      uniform vec3  uSunDir;
      uniform vec3  uSunColor;
      uniform vec3  uTransColor;
      uniform float uTransStrength;
      uniform float uTransPower;
      uniform float uTransTip;
      uniform float uTransShadow;
      #ifdef USE_SHADOWMAP
        varying vec4 vGrassShCoord[ GRASS_SHADOW_TAPS ];
      #endif\n` + shader.fragmentShader;

    // Force +Y on both faces, after Three's back-face normal flip, so both
    // sides shade identically.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
      normal = normalize( mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ) );`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      'vec4 diffuseColor = vec4( diffuse, opacity );',
      `float _gT = clamp( ( vBH - uGradStart ) / max( uGradEnd - uGradStart, 0.001 ), 0.0, 1.0 );
      _gT = pow( _gT, uGradPower );
      vec3 _bladeCol = mix( uGrassBottom, uGrassTop, _gT );

      float _pt = pow( clamp( vPatch, 0.0, 1.0 ), uPatchBias );
      _bladeCol = mix( _bladeCol, mix( uPatchLush, uPatchDry, _pt ), uPatchStrength );

      _bladeCol = mix( _bladeCol, uDirtColor, vDirt * uDirtBlend );

      vec4 diffuseColor = vec4( _bladeCol * uBrightness, opacity );`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      {
        float _shadow = 1.0;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow _dls = directionalLightShadows[ 0 ];
          float _sSum = 0.0;
          int   _sN   = 0;
          for ( int _k = 0; _k < GRASS_SHADOW_TAPS; _k++ ) {
            if ( _k >= uShadowSamples ) break;
            _sSum += getShadow(
              directionalShadowMap[ 0 ],
              _dls.shadowMapSize,
              _dls.shadowIntensity,
              _dls.shadowBias,
              _dls.shadowRadius,
              vGrassShCoord[ _k ]
            );
            _sN++;
          }
          _shadow = _sSum / float( max( _sN, 1 ) );
        #endif

        gl_FragColor.rgb *= ( 1.0 - uShadowStrength * ( 1.0 - _shadow ) );

        vec3  _L    = normalize( uSunDir );
        vec3  _V    = normalize( cameraPosition - vWorldPos );
        float _back = pow( max( dot( _V, -_L ), 0.0 ), uTransPower );
        float _thin = mix( 1.0, vBH, uTransTip );
        float _edge = 1.0 - abs( dot( normalize( vBladeN ), _L ) );
        float _sh   = mix( 1.0, _shadow, uTransShadow );

        vec3 _trans = uTransColor * uSunColor * uTransStrength
                    * _back * _thin * _edge * _sh;

        gl_FragColor.rgb += _trans;
      }`,
    );
  };
  return mat;
}

// ── Ground material ─────────────────────────────────────────────────────────
// The terrain mesh keeps its vertex colours as the base. The shader blends
// them toward the blade bottom colour (uTintFloor, 0.6 here so the biome
// palette and the path paint survive), paints dirt where groundDirt says so,
// and adds variation and grain weighted by that same dirt mask, so the earth
// texture never appears under the grass. It uses the same soft ring-averaged
// shadow as the blades, so ground and grass share one shadow level.
export function makeGroundMaterial(u) {
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    side: THREE.FrontSide,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader =
      `#define GRASS_SHADOW_TAPS ${MAX_SHADOW_TAPS}
      uniform float uFlatFloorNormal;
      uniform float uShadowRadius;
      varying vec2 vGndXZ;
      #ifdef USE_SHADOWMAP
        varying vec4 vGndShCoord[ GRASS_SHADOW_TAPS ];
      #endif\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      `#include <defaultnormal_vertex>
      vec3 _upView = normalize( mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ) );
      transformedNormal = normalize( mix( transformedNormal, _upView, uFlatFloorNormal ) );`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vGndXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
        vec4 worldPosition = vec4( 1e6, 1e6, 1e6, 1.0 );
      #endif
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vec3 _gwp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        for ( int _k = 0; _k < GRASS_SHADOW_TAPS; _k++ ) {
          float _a   = 6.2831853 * ( float( _k ) + 0.5 ) / float( GRASS_SHADOW_TAPS );
          vec2  _off = vec2( cos( _a ), sin( _a ) ) * uShadowRadius;
          vGndShCoord[ _k ] = directionalShadowMatrix[ 0 ] * vec4( _gwp + vec3( _off.x, 0.0, _off.y ), 1.0 );
        }
      #endif`,
    );

    shader.fragmentShader =
      `#define GRASS_SHADOW_TAPS ${MAX_SHADOW_TAPS}
      varying vec2  vGndXZ;
      uniform vec3  uGrassBottom;
      uniform float uBrightness;
      uniform float uTintFloor;
      uniform vec3  uPatchLush;
      uniform vec3  uPatchDry;
      uniform float uPatchStrength;
      uniform float uPatchScale;
      uniform float uPatchBias;
      uniform vec3  uGndVarColor;
      uniform float uGndVarScale;
      uniform float uGndVarStrength;
      uniform float uGndGrainScale;
      uniform float uGndGrainStrength;
      uniform float uGndReliefScale;
      uniform float uGndReliefStrength;
      uniform int   uShadowSamples;
      uniform float uShadowStrength;
      #ifdef USE_SHADOWMAP
        varying vec4 vGndShCoord[ GRASS_SHADOW_TAPS ];
      #endif\n` +
      GROUND_MASK_UNIFORMS +
      GROUND_MASK_GLSL +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        {
          DirectionalLightShadow _dls = directionalLightShadows[ 0 ];
          float _sSum = 0.0;
          int   _sN   = 0;
          for ( int _k = 0; _k < GRASS_SHADOW_TAPS; _k++ ) {
            if ( _k >= uShadowSamples ) break;
            _sSum += getShadow(
              directionalShadowMap[ 0 ],
              _dls.shadowMapSize,
              _dls.shadowIntensity,
              _dls.shadowBias,
              _dls.shadowRadius,
              vGndShCoord[ _k ]
            );
            _sN++;
          }
          float _gShadow = _sSum / float( max( _sN, 1 ) );
          gl_FragColor.rgb *= ( 1.0 - uShadowStrength * ( 1.0 - _gShadow ) );
        }
      #endif`,
    );

    // Fake relief: tilt the shading normal by the slope of a noise field. The
    // geometry stays flat, but NdotL varies, so the ground reads as soft
    // mounds instead of a painted plane.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
      if ( uGndReliefStrength > 0.001 ) {
        vec2  _rp = vGndXZ * uGndReliefScale;
        float _e  = 0.5;
        float _hL = _gmFbm( _rp - vec2( _e, 0.0 ) );
        float _hR = _gmFbm( _rp + vec2( _e, 0.0 ) );
        float _hD = _gmFbm( _rp - vec2( 0.0, _e ) );
        float _hU = _gmFbm( _rp + vec2( 0.0, _e ) );
        vec3  _wn = normalize( vec3( -( _hR - _hL ), 1.0, -( _hU - _hD ) )
                             * vec3( uGndReliefStrength, 1.0, uGndReliefStrength ) );
        normal = normalize( mat3( viewMatrix ) * _wn );
      }`,
    );

    // The vertex colour is folded into diffuseColor here, and the later
    // color_fragment include is removed, so it is applied exactly once.
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec4 diffuseColor = vec4( diffuse, opacity );',
      `vec3 _base = diffuse;
      #ifdef USE_COLOR
        _base *= vColor;
      #endif
      float _dirt = groundDirt( vGndXZ );

      float _pt = pow( clamp( _gmFbm( vGndXZ * uPatchScale ), 0.0, 1.0 ), uPatchBias );
      vec3 _grassTint = mix( uGrassBottom, mix( uPatchLush, uPatchDry, _pt ), uPatchStrength );

      vec3 _gndCol = mix( _base, _grassTint * uBrightness, uTintFloor );
      _gndCol = mix( _gndCol, uDirtColor * uBrightness, _dirt );

      float _var   = _gmFbm( vGndXZ * uGndVarScale )   - 0.5;
      float _grain = _gmFbm( vGndXZ * uGndGrainScale ) - 0.5;
      vec3  _varCol = uGndVarColor * uBrightness;
      _gndCol += ( _varCol - _gndCol ) * _var   * uGndVarStrength   * _dirt;
      _gndCol += ( _varCol - _gndCol ) * _grain * uGndGrainStrength * _dirt;
      _gndCol = max( _gndCol, vec3( 0.0 ) );

      vec4 diffuseColor = vec4( _gndCol, opacity );`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      '',
    );
  };
  return mat;
}

// ── Flowers ─────────────────────────────────────────────────────────────────
// A flower is a cross-billboard: two 1x1 quads 90 degrees apart. The petal
// shape is procedural, not a texture: a five-petal disc for the head and a
// narrow strip for the stem, cut out with discard, so the flowers depth-sort
// without a transparent pass. Petals take the instance colour, the stem takes
// uColorStem, and the base fades into the grass bottom colour. The wind
// snippet is shared by the visible material and the depth material, so a
// flower's shadow sways with it and keeps its shape.
export const FLOWER_WIND_UNIFORMS = /* glsl */ `
  uniform float uTime;
  uniform float uWindStrength;
  uniform float uWindSpeed;
  uniform float uWindFreq;
  uniform float uWindTurb;
  uniform float uWindLean;
  uniform vec2  uWindDir;
  uniform float uBendAmp;
  uniform float uBendFreq;
  uniform float uFlDirtMax;
  varying vec2  vFlUv;
`;

export const FLOWER_WIND_VERTEX = /* glsl */ `
  #include <begin_vertex>
  vFlUv = uv;

  #ifdef USE_INSTANCING
    vec2 _flBaseXZ = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
  #else
    vec2 _flBaseXZ = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
  #endif
  if (groundDirt(_flBaseXZ) > uFlDirtMax) {
    transformed = vec3(0.0);
  }

  float _flH = transformed.y * transformed.y;

  #ifdef USE_INSTANCING
    vec3 _flWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
    mat3 _flRot = mat3(
      normalize(vec3(instanceMatrix[0])),
      normalize(vec3(instanceMatrix[1])),
      normalize(vec3(instanceMatrix[2]))
    );
    vec3 _flWindLocal = transpose(_flRot) * vec3(uWindDir.x, 0.0, uWindDir.y);
  #else
    vec3 _flWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
    vec3 _flWindLocal = vec3(uWindDir.x, 0.0, uWindDir.y);
  #endif

  float _flPrimary = sin(dot(_flWorld.xz, uWindDir) * uWindFreq + uTime * uWindSpeed);
  float _flSecond  = sin(dot(_flWorld.xz, uWindDir) * uWindFreq * 2.6 + uTime * uWindSpeed * 1.8 + 1.3) * 0.35;
  vec2  _flPerp    = vec2(-uWindDir.y, uWindDir.x);
  float _flTurb    = sin(dot(_flWorld.xz, _flPerp) * uWindFreq * 1.9 + uTime * uWindSpeed * 0.7 + 2.6) * uWindTurb;

  transformed += _flWindLocal * ((_flPrimary + _flSecond + _flTurb) * uWindStrength * _flH + uWindLean * _flH);
  transformed.x += sin(transformed.y * uBendFreq + uTime * uWindSpeed * 0.4 + _flWorld.x * 0.7) * uBendAmp * _flH;
`;

export const FLOWER_SHAPE_GLSL = /* glsl */ `
  float _flHead(vec2 uv) {
    vec2 c = uv - vec2(0.5, 0.74);
    float a = atan(c.y, c.x);
    float r = length(c);
    float petalR = 0.26 * (0.78 + 0.28 * cos(a * 5.0));
    return step(r, petalR);
  }

  float _flStem(vec2 uv) {
    return step(abs(uv.x - 0.5), 0.055) * step(uv.y, 0.55);
  }
`;

const FLOWER_VERTEX_HEADER =
  FLOWER_WIND_UNIFORMS + GROUND_MASK_UNIFORMS + GROUND_MASK_GLSL;

export function makeFlowerGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0);
  return geo;
}

export function makeFlowerMaterial(u) {
  const mat = new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = FLOWER_VERTEX_HEADER + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      FLOWER_WIND_VERTEX,
    );
    shader.fragmentShader =
      `varying vec2 vFlUv;
      uniform vec3  uColorStem;
      uniform vec3  uGrassBottom;
      uniform float uBrightness;
      ${FLOWER_SHAPE_GLSL}\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      'vec4 diffuseColor = vec4( diffuse, opacity );',
      `float _head = _flHead( vFlUv );
      float _stem = _flStem( vFlUv );
      if ( max( _head, _stem ) < 0.5 ) discard;

      // vColor is the instance colour. Three r170 emits
      // USE_INSTANCING_COLOR only in the vertex prefix, never in the
      // fragment prefix, so a fragment guard on that macro is dead code
      // and the head always took the white fallback (grey under Lambert
      // light). The fragment prefix does define USE_COLOR whenever an
      // instance colour exists, and the vertex chunk already multiplies
      // vColor by instanceColor, so USE_COLOR is the correct guard here.
      // The white fallback stays for a mesh rendered without any
      // instance colour, where vColor is undeclared.
      vec3 _fc = mix( uColorStem, vec3( 1.0 ), _head );
      #ifdef USE_COLOR
        _fc = mix( uColorStem, vColor, _head );
      #endif
      vec2 _cc = vFlUv - vec2( 0.5, 0.74 );
      if ( length( _cc ) < 0.07 ) _fc *= 0.55;
      float _fade = smoothstep( 0.0, 0.18, vFlUv.y );
      _fc = mix( uGrassBottom, _fc, _fade ) * uBrightness;

      vec4 diffuseColor = vec4( _fc, opacity );`,
    );
    // The instance colour is folded in above, so the later color_fragment
    // include must not apply it a second time.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      '',
    );
  };
  return mat;
}

export function makeFlowerDepthMaterial(u) {
  const mat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = FLOWER_VERTEX_HEADER + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      FLOWER_WIND_VERTEX,
    );
    shader.fragmentShader =
      `varying vec2 vFlUv;\n${FLOWER_SHAPE_GLSL}\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      if ( max( _flHead( vFlUv ), _flStem( vFlUv ) ) < 0.5 ) discard;`,
    );
  };
  return mat;
}

// ── Placement ───────────────────────────────────────────────────────────────
// Area-weighted seeded placement over the terrain mesh triangles. Seeded by
// the world seed, so the same seed always grows the same field.
export function placeGrass(heightmap, sampler, rng, options = {}) {
  const perChunk = options.perChunk ?? GRASS_PER_CHUNK;
  const chunkCount = options.chunkCount ?? 8;
  const chunkSize = options.chunkSize ?? 32;
  const candidates = options.candidates ?? 45000;
  const half = (chunkCount * chunkSize) / 2;
  const chunks = Array.from({ length: chunkCount * chunkCount }, () => []);
  const p = new THREE.Vector3();
  let total = 0;
  const target = perChunk * chunkCount * chunkCount;
  for (let i = 0; i < candidates && total < target; i++) {
    samplePoint(sampler, rng, p);
    const biome = heightmap.biomeAt(p.x, p.z);
    if (biome !== 'meadow' && biome !== 'forest' && biome !== 'clearing') continue;
    if (heightmap.riverDistance(p.x, p.z) < 4) continue;
    const cx = Math.min(chunkCount - 1, Math.max(0, Math.floor((p.x + half) / chunkSize)));
    const cz = Math.min(chunkCount - 1, Math.max(0, Math.floor((p.z + half) / chunkSize)));
    const list = chunks[cz * chunkCount + cx];
    if (list.length >= perChunk) continue;
    // Paths read as dirt through the terrain colours, and the shader cannot
    // see them, so blades near a path grow as short stubble instead of being
    // dropped outright.
    const pd = heightmap.pathDistance(p.x, p.z);
    let scale = BLADE_MIN_LENGTH + rng() * (BLADE_MAX_LENGTH - BLADE_MIN_LENGTH);
    if (pd < PATH_SHORTEN_DIST) scale *= PATH_SHORTEN;
    list.push({
      x: p.x,
      z: p.z,
      h: p.y,
      scale,
      rot: rng() * Math.PI * 2,
    });
    total++;
  }
  return { chunks, total };
}

export const FLOWER_COLORS = [0x9b59d0, 0xf2c230];

export function placeFlowers(heightmap, sampler, rng, options = {}) {
  const count = options.count ?? FLOWER_COUNT;
  const candidates = options.candidates ?? 12000;
  const out = [];
  const p = new THREE.Vector3();
  for (let i = 0; i < candidates && out.length < count; i++) {
    samplePoint(sampler, rng, p);
    const biome = heightmap.biomeAt(p.x, p.z);
    if (biome !== 'meadow' && biome !== 'clearing') continue;
    out.push({
      x: p.x,
      z: p.z,
      h: p.y,
      scale: 0.45 + rng() * 0.3,
      rot: rng() * Math.PI * 2,
      color: FLOWER_COLORS[rng() < 0.5 ? 0 : 1],
    });
  }
  return out;
}
