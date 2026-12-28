// rippleStore: plain JS module singleton for water ripple events.
// Port of refs/stylized-components WaterFloor stores/rippleStore.ts
// (MIT, Christian Ortiz). No THREE import, so node can test it directly.
//
// Data shapes:
//   RippleEvent { x, z, t } where t is the same clock time the water
//   shader reads as uTime, so ring age is uTime minus t.
//   RippleConfig { speed, width, decay, strength, rings, spacing }.
//
// Any code calls rippleStore.add() when something touches the water.
// The water material reads rippleStore.get() every frame and pushes
// the events into the shader uniforms.

export const MAX_RIPPLES = 8;

export const DEFAULT_RIPPLE_CONFIG = {
  speed: 1.5,
  width: 0.12,
  decay: 1.6,
  strength: 5.5,
  rings: 2,
  spacing: 1.0,
};

const buffer = [];
let config = { ...DEFAULT_RIPPLE_CONFIG };

export const rippleStore = {
  add(x, z, t) {
    if (buffer.length >= MAX_RIPPLES) buffer.shift();
    buffer.push({ x, z, t });
  },

  get() {
    return buffer;
  },

  setConfig(partial) {
    if (!partial) return;
    const defined = Object.fromEntries(
      Object.entries(partial).filter(([, v]) => v !== undefined),
    );
    config = { ...config, ...defined };
  },

  getConfig() {
    return config;
  },

  clear() {
    buffer.length = 0;
  },
};
