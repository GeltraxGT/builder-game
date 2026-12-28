// Procedural low-poly meshes for building pieces.
// Every mesh is built from Three.js primitives, flat shaded, no textures.
// buildModuleMesh takes the THREE namespace as a parameter so the logic stays
// testable without a renderer and the integration lane injects the real one.
// One grid cell is 1 metre. One storey is 3 metres tall.

import { ROOF_COLOURS, WALL_MATERIALS } from './modules.js';

const TIMBER = 0x9a7b4f;
const TIMBER_DARK = 0x7a5f3a;
const STONE = 0x8d8d8d;
const STONE_DARK = 0x6f6f6f;
const PLASTER = 0xe8ddc8;
const GLASS_GLOW = 0xffc46b;

function mat(THREE, color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
}

function box(THREE, group, w, h, d, color, x, y, z, extra) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(THREE, color, extra));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function cyl(THREE, group, rTop, rBottom, h, seg, color, x, y, z, extra) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat(THREE, color, extra));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

// A pitched roof from two sloped slabs plus a ridge beam.
function pitchedRoof(THREE, group, color, thick, overhang) {
  const left = box(THREE, group, 0.72 + overhang, thick, 1 + overhang * 2, color, -0.34, 3.32, 0);
  left.rotation.z = 0.62;
  const right = box(THREE, group, 0.72 + overhang, thick, 1 + overhang * 2, color, 0.34, 3.32, 0);
  right.rotation.z = -0.62;
  box(THREE, group, 0.14, 0.1, 1 + overhang * 2, TIMBER_DARK, 0, 3.62, 0);
  return group;
}

// Timber frame posts and a top beam on a wall face.
function timberFrame(THREE, group) {
  box(THREE, group, 0.12, 3, 0.26, TIMBER_DARK, -0.44, 1.5, 0);
  box(THREE, group, 0.12, 3, 0.26, TIMBER_DARK, 0.44, 1.5, 0);
  box(THREE, group, 1, 0.14, 0.26, TIMBER_DARK, 0, 2.93, 0);
  box(THREE, group, 1, 0.14, 0.26, TIMBER_DARK, 0, 0.07, 0);
}

function wallColor(options) {
  if (options.wallMaterial && WALL_MATERIALS[options.wallMaterial]) {
    return WALL_MATERIALS[options.wallMaterial].color;
  }
  return TIMBER;
}

function roofColor(pieceId, options) {
  if (options.roofColour && ROOF_COLOURS[options.roofColour] !== undefined) {
    return ROOF_COLOURS[options.roofColour];
  }
  if (pieceId === 'roof-thatch') return ROOF_COLOURS.thatch;
  if (pieceId === 'roof-wood') return ROOF_COLOURS.wood;
  if (pieceId === 'roof-stone') return STONE;
  if (pieceId === 'roof-slate') return ROOF_COLOURS['blue-slate'];
  return ROOF_COLOURS.thatch;
}

export function buildModuleMesh(THREE, def, options = {}) {
  const group = new THREE.Group();
  group.userData.pieceId = def.id;
  group.userData.kind = def.kind;

  switch (def.kind) {
    case 'foundation': {
      box(THREE, group, 1, 0.3, 1, STONE, 0, 0.15, 0);
      box(THREE, group, 0.9, 0.12, 0.9, STONE_DARK, 0, 0.36, 0);
      break;
    }
    case 'floor': {
      const stone = def.id === 'floor-stone';
      box(THREE, group, 1, 0.15, 1, stone ? STONE : TIMBER, 0, 0.08, 0);
      if (!stone) {
        box(THREE, group, 0.1, 0.02, 1, TIMBER_DARK, -0.25, 0.16, 0);
        box(THREE, group, 0.1, 0.02, 1, TIMBER_DARK, 0.25, 0.16, 0);
      }
      break;
    }
    case 'wall': {
      const stone = def.id === 'wall-stone';
      if (def.id === 'greenhouse-wall') {
        box(THREE, group, 1, 3, 0.2, TIMBER, 0, 1.5, 0);
        timberFrame(THREE, group);
        box(THREE, group, 0.7, 2.4, 0.06, GLASS_GLOW, 0, 1.5, 0.12, {
          emissive: GLASS_GLOW,
          emissiveIntensity: 0.35,
        });
        break;
      }
      if (def.id === 'spike-wall') {
        box(THREE, group, 1, 2.4, 0.2, TIMBER, 0, 1.2, 0);
        timberFrame(THREE, group);
        for (const sx of [-0.36, -0.12, 0.12, 0.36]) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.6, 5), mat(THREE, TIMBER_DARK));
          spike.position.set(sx, 2.7, 0);
          group.add(spike);
        }
        break;
      }
      const color = stone ? STONE : wallColor(options);
      box(THREE, group, 1, 3, 0.2, color, 0, 1.5, 0);
      if (stone) {
        box(THREE, group, 1.04, 0.18, 0.26, STONE_DARK, 0, 2.95, 0);
        box(THREE, group, 1.04, 0.18, 0.26, STONE_DARK, 0, 0.09, 0);
      } else {
        timberFrame(THREE, group);
      }
      break;
    }
    case 'window': {
      const wide = def.id === 'window-large';
      box(THREE, group, 1, 3, 0.2, wallColor(options), 0, 1.5, 0);
      timberFrame(THREE, group);
      const paneW = wide ? 0.62 : 0.4;
      const pane = box(THREE, group, paneW, wide ? 1.4 : 0.9, 0.06, GLASS_GLOW, 0, 1.7, 0.12, {
        emissive: GLASS_GLOW,
        emissiveIntensity: 0.9,
      });
      pane.userData.glow = true;
      box(THREE, group, paneW + 0.1, 0.08, 0.24, TIMBER_DARK, 0, wide ? 2.44 : 2.19, 0);
      box(THREE, group, paneW + 0.1, 0.08, 0.24, TIMBER_DARK, 0, wide ? 0.96 : 1.21, 0);
      break;
    }
    case 'door': {
      box(THREE, group, 1, 3, 0.2, wallColor(options), 0, 1.5, 0);
      timberFrame(THREE, group);
      const panel = box(THREE, group, 0.6, 2.1, 0.1, TIMBER_DARK, 0, 1.1, 0.12);
      panel.userData.door = true;
      box(THREE, group, 0.08, 0.08, 0.08, 0x3a2f22, 0.2, 1.1, 0.2);
      if (def.id === 'door-reinforced') {
        box(THREE, group, 0.62, 0.1, 0.12, STONE_DARK, 0, 1.9, 0.14);
        box(THREE, group, 0.62, 0.1, 0.12, STONE_DARK, 0, 0.5, 0.14);
        box(THREE, group, 0.1, 2.1, 0.12, STONE_DARK, -0.28, 1.1, 0.14);
      }
      break;
    }
    case 'roof': {
      if (def.id === 'greenhouse-roof') {
        const left = box(THREE, group, 0.78, 0.08, 1.1, GLASS_GLOW, -0.34, 3.32, 0, {
          emissive: GLASS_GLOW,
          emissiveIntensity: 0.35,
        });
        left.rotation.z = 0.62;
        const right = box(THREE, group, 0.78, 0.08, 1.1, GLASS_GLOW, 0.34, 3.32, 0, {
          emissive: GLASS_GLOW,
          emissiveIntensity: 0.35,
        });
        right.rotation.z = -0.62;
        box(THREE, group, 0.14, 0.1, 1.1, TIMBER_DARK, 0, 3.62, 0);
        break;
      }
      const color = roofColor(def.id, options);
      const thick = def.id === 'roof-thatch' ? 0.22 : 0.14;
      const overhang = def.id === 'roof-thatch' ? 0.12 : 0.06;
      pitchedRoof(THREE, group, color, thick, overhang);
      break;
    }
    case 'stairs': {
      const stepColor = def.id === 'stairs-stone' ? STONE : TIMBER;
      for (let i = 0; i < 4; i++) {
        box(THREE, group, 0.9, 0.35, 0.25, stepColor, 0, 0.18 + i * 0.7, -0.38 + i * 0.25);
      }
      box(THREE, group, 0.08, 2.8, 0.08, TIMBER_DARK, -0.44, 1.5, 0.35);
      break;
    }
    case 'pillar': {
      cyl(THREE, group, 0.16, 0.18, 3, 8, TIMBER, 0, 1.5, 0);
      box(THREE, group, 0.4, 0.14, 0.4, TIMBER_DARK, 0, 2.95, 0);
      box(THREE, group, 0.4, 0.14, 0.4, TIMBER_DARK, 0, 0.07, 0);
      break;
    }
    case 'beam': {
      box(THREE, group, 1.1, 0.25, 0.25, TIMBER, 0, 2.85, 0);
      box(THREE, group, 0.08, 0.5, 0.08, TIMBER_DARK, -0.5, 2.6, 0);
      box(THREE, group, 0.08, 0.5, 0.08, TIMBER_DARK, 0.5, 2.6, 0);
      break;
    }
    case 'chimney': {
      box(THREE, group, 0.5, 2.2, 0.5, STONE, 0, 1.1, 0);
      box(THREE, group, 0.62, 0.18, 0.62, STONE_DARK, 0, 2.25, 0);
      box(THREE, group, 0.4, 0.3, 0.4, STONE_DARK, 0, 2.45, 0);
      break;
    }
    case 'fence': {
      box(THREE, group, 0.12, 1.1, 0.12, TIMBER, -0.44, 0.55, 0);
      box(THREE, group, 0.12, 1.1, 0.12, TIMBER, 0.44, 0.55, 0);
      box(THREE, group, 1, 0.1, 0.06, TIMBER_DARK, 0, 0.95, 0);
      box(THREE, group, 1, 0.1, 0.06, TIMBER_DARK, 0, 0.55, 0);
      break;
    }
    case 'porch': {
      box(THREE, group, 1.2, 0.15, 1, TIMBER, 0, 0.08, 0.4);
      box(THREE, group, 0.12, 2.4, 0.12, TIMBER_DARK, -0.5, 1.2, 0.8);
      box(THREE, group, 0.12, 2.4, 0.12, TIMBER_DARK, 0.5, 1.2, 0.8);
      const slab = box(THREE, group, 1.2, 0.1, 0.9, ROOF_COLOURS.terracotta, 0, 2.5, 0.4);
      slab.rotation.x = 0.25;
      break;
    }
    case 'storage': {
      box(THREE, group, 0.9, 0.55, 0.6, TIMBER, 0, 0.28, 0);
      box(THREE, group, 0.94, 0.18, 0.64, TIMBER_DARK, 0, 0.64, 0);
      box(THREE, group, 0.08, 0.6, 0.64, STONE_DARK, -0.3, 0.4, 0);
      box(THREE, group, 0.08, 0.6, 0.64, STONE_DARK, 0.3, 0.4, 0);
      box(THREE, group, 0.1, 0.12, 0.06, 0x3a2f22, 0, 0.5, 0.32);
      break;
    }
    case 'workbench': {
      box(THREE, group, 1.1, 0.14, 0.7, TIMBER, 0, 0.95, 0);
      box(THREE, group, 0.12, 0.9, 0.12, TIMBER_DARK, -0.48, 0.45, -0.28);
      box(THREE, group, 0.12, 0.9, 0.12, TIMBER_DARK, 0.48, 0.45, -0.28);
      box(THREE, group, 0.12, 0.9, 0.12, TIMBER_DARK, -0.48, 0.45, 0.28);
      box(THREE, group, 0.12, 0.9, 0.12, TIMBER_DARK, 0.48, 0.45, 0.28);
      box(THREE, group, 1, 0.1, 0.6, TIMBER_DARK, 0, 0.25, 0);
      box(THREE, group, 0.2, 0.18, 0.2, STONE_DARK, -0.35, 1.11, 0.2);
      break;
    }
    case 'bed': {
      box(THREE, group, 1, 0.25, 1.9, TIMBER, 0, 0.13, 0);
      box(THREE, group, 0.08, 0.5, 0.08, TIMBER_DARK, -0.46, 0.25, -0.9);
      box(THREE, group, 0.08, 0.5, 0.08, TIMBER_DARK, 0.46, 0.25, -0.9);
      box(THREE, group, 0.08, 0.3, 0.08, TIMBER_DARK, -0.46, 0.15, 0.9);
      box(THREE, group, 0.08, 0.3, 0.08, TIMBER_DARK, 0.46, 0.15, 0.9);
      box(THREE, group, 0.9, 0.18, 1.7, 0xe8ddc8, 0, 0.35, 0);
      box(THREE, group, 0.7, 0.14, 0.5, 0xffffff, 0, 0.44, -0.6);
      box(THREE, group, 0.9, 0.08, 0.9, 0x7a4a3a, 0, 0.44, 0.45);
      break;
    }
    case 'garden-bed': {
      box(THREE, group, 1, 0.25, 1, TIMBER_DARK, 0, 0.13, 0);
      box(THREE, group, 0.86, 0.18, 0.86, 0x4a3220, 0, 0.28, 0);
      for (const [sx, sz] of [[-0.25, -0.25], [0.25, -0.25], [0, 0.25]]) {
        const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 5), mat(THREE, 0x5da24a));
        sprout.position.set(sx, 0.55, sz);
        group.add(sprout);
      }
      break;
    }
    default: {
      box(THREE, group, 1, 1, 1, 0xff00ff, 0, 0.5, 0);
      break;
    }
  }

  return group;
}
