// Freeform modular building: grid snapping, piece placement, structural rules.
// createBuilding(scene, state, world, three) returns the building API.
// three is the THREE namespace, injected by the integration lane. When it is
// absent, placement still works and meshes are placeholders, so save and load
// and the structural rules stay testable without a renderer.
// Placed pieces persist in state.buildings, so save and load restore them.

import {
  GRID_SIZE,
  COLLAPSE_DELAY_MS,
  PIECE_DATA,
  PIECES,
  SUPPORT_KINDS,
  COLLAPSE_KINDS,
  getPiece,
  placementCost,
  describe,
  assessBuild,
} from './modules.js';
import { buildModuleMesh } from './meshes.js';

export { GRID_SIZE, COLLAPSE_DELAY_MS, PIECE_DATA, PIECES, describe, assessBuild, placementCost, getPiece };

export function snapToGrid(value) {
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

export function snapGridPos(gridPos) {
  return {
    x: snapToGrid(gridPos.x ?? 0),
    y: Math.round(gridPos.y ?? 0),
    z: snapToGrid(gridPos.z ?? 0),
  };
}

export function normalizeRotation(degrees) {
  const steps = Math.round((degrees ?? 0) / 90) % 4;
  return ((steps % 4) + 4) % 4 * 90;
}

function isSupported(placed, def, grid) {
  if (def.support === 'ground') return true;
  if (grid.y === 0) {
    if (def.support === 'beam-ends') {
      return placed.some((p) => {
        const d = getPiece(p.pieceId);
        if (!d || d.kind !== 'pillar' && d.kind !== 'wall') return false;
        const dx = Math.abs(p.grid.x - grid.x);
        const dz = Math.abs(p.grid.z - grid.z);
        return dx + dz === 1 && p.grid.y === 0;
      });
    }
    return true;
  }
  const below = grid.y - 1;
  if (def.support === 'below') {
    return placed.some((p) => {
      const d = getPiece(p.pieceId);
      return d && SUPPORT_KINDS.has(d.kind) && p.grid.x === grid.x && p.grid.z === grid.z && p.grid.y === below;
    });
  }
  if (def.support === 'below-or-adjacent') {
    return placed.some((p) => {
      const d = getPiece(p.pieceId);
      if (!d || !SUPPORT_KINDS.has(d.kind)) return false;
      if (p.grid.y !== below) return false;
      const dx = Math.abs(p.grid.x - grid.x);
      const dz = Math.abs(p.grid.z - grid.z);
      return dx <= 1 && dz <= 1;
    });
  }
  if (def.support === 'beam-ends') {
    return placed.some((p) => {
      const d = getPiece(p.pieceId);
      if (!d || d.kind !== 'pillar' && d.kind !== 'wall') return false;
      const dx = Math.abs(p.grid.x - grid.x);
      const dz = Math.abs(p.grid.z - grid.z);
      return dx + dz === 1 && (p.grid.y === grid.y || p.grid.y === below);
    });
  }
  return true;
}

function placeholderMesh(def, options) {
  return {
    isPlaceholder: true,
    userData: { pieceId: def.id, kind: def.kind },
    position: { x: 0, y: 0, z: 0 },
    rotation: { y: 0 },
    tint: null,
  };
}

function tintMesh(mesh, color) {
  if (!mesh) return;
  mesh.tint = color;
  if (mesh.isPlaceholder) return;
  const group = mesh;
  const paint = (node) => {
    if (node.material && node.material.color) {
      try {
        node.material = node.material.clone ? node.material.clone() : node.material;
        node.material.color.setHex(color);
        if (node.material.emissive) node.material.emissive.setHex(0x000000);
      } catch (e) {
        // A stub material without clone or setHex keeps its colour.
      }
    }
    if (node.children) node.children.forEach(paint);
  };
  paint(group);
}

export function createBuilding(scene, state, world, three) {
  const THREE = three || (world && world.three) || null;
  if (!state.buildings) state.buildings = [];
  if (!state.inv) state.inv = {};
  const meshes = new Map();
  let counter = 0;

  function makeId() {
    counter += 1;
    return `bld-${Date.now().toString(36)}-${counter}`;
  }

  function buildMesh(def, options) {
    if (!THREE) return placeholderMesh(def, options);
    return buildModuleMesh(THREE, def, options);
  }

  function placeMesh(entry) {
    const def = getPiece(entry.pieceId);
    if (!def) return;
    const mesh = buildMesh(def, entry.options || {});
    mesh.position.set(entry.grid.x * GRID_SIZE, entry.grid.y * 3, entry.grid.z * GRID_SIZE);
    mesh.rotation.y = (entry.rotation * Math.PI) / 180;
    mesh.userData.placedId = entry.id;
    meshes.set(entry.id, mesh);
    if (scene && typeof scene.add === 'function') scene.add(mesh);
  }

  // Restore meshes for pieces saved in state.buildings.
  for (const entry of [...state.buildings]) {
    if (getPiece(entry.pieceId)) placeMesh(entry);
  }

  function skillUnlocked(def) {
    if (!def.requiresSkill) return true;
    const unlocked = state.skills && state.skills.building && state.skills.building.unlocked;
    if (!Array.isArray(unlocked)) return true;
    return unlocked.includes(def.requiresSkill);
  }

  function place(pieceId, gridPos, options = {}) {
    const def = getPiece(pieceId);
    if (!def) return { ok: false, error: 'unknown-piece', pieceId };
    if (!skillUnlocked(def)) {
      return { ok: false, error: 'locked', pieceId, requiresSkill: def.requiresSkill };
    }
    const grid = snapGridPos(gridPos || {});
    const rotation = normalizeRotation(options.rotation);
    const cost = placementCost(pieceId, options);
    const missing = {};
    for (const [res, qty] of Object.entries(cost)) {
      const have = state.inv[res] || 0;
      if (have < qty) missing[res] = qty - have;
    }
    if (Object.keys(missing).length > 0) {
      return { ok: false, error: 'insufficient-resources', pieceId, missing };
    }
    const staminaHave = state.player ? state.player.stamina : null;
    if (staminaHave !== null && staminaHave !== undefined && staminaHave < def.staminaCost) {
      return {
        ok: false,
        error: 'insufficient-stamina',
        pieceId,
        needed: def.staminaCost,
        have: staminaHave,
      };
    }
    for (const [res, qty] of Object.entries(cost)) {
      state.inv[res] -= qty;
    }
    if (staminaHave !== null && staminaHave !== undefined) {
      state.player.stamina -= def.staminaCost;
    }
    const entry = {
      id: makeId(),
      pieceId,
      grid,
      rotation,
      options: { ...options, rotation },
      placedAt: Date.now(),
      collapsing: false,
      collapseAt: null,
      unsupported: false,
    };
    const supported = isSupported(state.buildings, def, grid);
    const result = { ok: true, id: entry.id, placed: { ...entry, grid: { ...grid } } };
    if (!supported) {
      entry.unsupported = true;
      const collapses = COLLAPSE_KINDS.has(def.kind);
      if (collapses) {
        entry.collapsing = true;
        entry.collapseAt = Date.now() + COLLAPSE_DELAY_MS;
        result.warning = `Unsupported ${def.kind} collapses in ${COLLAPSE_DELAY_MS / 1000} seconds without a wall, pillar, or beam below.`;
        result.collapseAt = entry.collapseAt;
      } else {
        result.warning = `Unsupported ${def.kind} has no support below. It will not collapse, but it is unstable.`;
      }
      result.placed = { ...entry, grid: { ...grid } };
    }
    state.buildings.push(entry);
    placeMesh(entry);
    return result;
  }

  function remove(id) {
    const index = state.buildings.findIndex((p) => p.id === id);
    if (index === -1) return { ok: false, error: 'not-found', id };
    const [entry] = state.buildings.splice(index, 1);
    const mesh = meshes.get(id);
    if (mesh && scene && typeof scene.remove === 'function') scene.remove(mesh);
    meshes.delete(id);
    return { ok: true, id, removed: { ...entry } };
  }

  function list() {
    return state.buildings.map((p) => ({ ...p, grid: { ...p.grid }, options: { ...p.options } }));
  }

  function validateSupport(now = Date.now()) {
    const warnings = [];
    for (const entry of state.buildings) {
      const def = getPiece(entry.pieceId);
      if (!def) continue;
      const others = state.buildings.filter((p) => p.id !== entry.id);
      const supported = isSupported(others, def, entry.grid);
      if (supported) {
        entry.unsupported = false;
        entry.collapsing = false;
        entry.collapseAt = null;
        continue;
      }
      entry.unsupported = true;
      const collapses = COLLAPSE_KINDS.has(def.kind);
      if (collapses && !entry.collapsing) {
        entry.collapsing = true;
        entry.collapseAt = now + COLLAPSE_DELAY_MS;
      }
      warnings.push({
        id: entry.id,
        pieceId: entry.pieceId,
        grid: { ...entry.grid },
        warning: `Unsupported ${def.kind} at (${entry.grid.x}, ${entry.grid.y}, ${entry.grid.z}).`,
        willCollapse: collapses,
        collapseAt: collapses ? entry.collapseAt : null,
      });
    }
    return warnings;
  }

  // Advance time. Collapses pieces whose collapse timer has run out.
  function tick(now = Date.now()) {
    const warnings = validateSupport(now);
    const collapsed = [];
    for (const entry of [...state.buildings]) {
      if (entry.collapsing && entry.collapseAt !== null && entry.collapseAt <= now) {
        remove(entry.id);
        collapsed.push(entry.id);
      }
    }
    return { collapsed, warnings };
  }

  function ghost(pieceId, gridPos, options = {}) {
    const def = getPiece(pieceId);
    if (!def) return { valid: false, reason: 'unknown-piece', pieceId };
    const grid = snapGridPos(gridPos || {});
    const rotation = normalizeRotation(options.rotation);
    const cost = placementCost(pieceId, options);
    const missing = {};
    for (const [res, qty] of Object.entries(cost)) {
      const have = state.inv[res] || 0;
      if (have < qty) missing[res] = qty - have;
    }
    let mesh = null;
    let valid = true;
    let reason = null;
    if (!skillUnlocked(def)) {
      valid = false;
      reason = 'locked';
    } else if (Object.keys(missing).length > 0) {
      valid = false;
      reason = 'insufficient-resources';
    } else {
      const supported = isSupported(state.buildings, def, grid);
      if (!supported) {
        valid = false;
        reason = 'unsupported';
      }
    }
    mesh = buildMesh(def, options);
    mesh.position.set(grid.x * GRID_SIZE, grid.y * 3, grid.z * GRID_SIZE);
    mesh.rotation.y = (rotation * Math.PI) / 180;
    tintMesh(mesh, valid ? 0x3fae5a : 0xe5484d);
    return { valid, reason, grid, rotation, cost, mesh, missing };
  }

  return {
    place,
    remove,
    list,
    validateSupport,
    tick,
    ghost,
    describe,
    assessBuild: () => assessBuild(state.buildings),
    PIECE_DATA,
    PIECES,
    COLLAPSE_DELAY_MS,
    GRID_SIZE,
  };
}
