// Freeform modular building: grid snapping, piece placement, structural rules.
// createBuilding(scene, state, world, three) returns the building API.
// three is the THREE namespace, injected by the integration lane. When it is
// absent, placement still works and meshes are placeholders, so save and load
// and the structural rules stay testable without a renderer.
// Placed pieces persist in state.buildings, so save and load restore them.
// Unlocks come from skill tree LEVELS (state.skills.<tree>.level), never from
// generic points or an unlocked skill-id list. When state.skills is absent,
// nothing is locked. A tree that is present but has no level counts as level 1,
// the starting level, so level 1 pieces are placeable by a fresh player.
// Building actions grant Building XP per PLAN.md: 5 per piece placed, 3 per
// repair, 2 per upgrade. The XP is added to state.skills.building.xp. The
// systems lane owns turning XP into level-ups; this lane never invents a
// second level curve.

import {
  GRID_SIZE,
  COLLAPSE_DELAY_MS,
  PIECE_DATA,
  PIECES,
  SUPPORT_KINDS,
  COLLAPSE_KINDS,
  XP_PER_PLACE,
  XP_PER_REPAIR,
  XP_PER_UPGRADE,
  getPiece,
  placementCost,
  repairCost,
  repairStamina,
  upgradeTarget,
  upgradeCost,
  describe,
  assessBuild,
} from './modules.js';
import { buildModuleMesh } from './meshes.js';

export {
  GRID_SIZE,
  COLLAPSE_DELAY_MS,
  PIECE_DATA,
  PIECES,
  describe,
  assessBuild,
  placementCost,
  repairCost,
  repairStamina,
  upgradeTarget,
  upgradeCost,
  getPiece,
};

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
    // A roof at ground level has nothing below it unless a wall, pillar,
    // beam, or foundation stands in the same cell or next to it. A bare
    // roof on open ground is unsupported and collapses. Other pieces at
    // ground level rest on the ground itself.
    if (def.kind === 'roof') {
      return placed.some((p) => {
        const d = getPiece(p.pieceId);
        if (!d || !SUPPORT_KINDS.has(d.kind)) return false;
        if (p.grid.y !== 0) return false;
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

export function createBuilding(scene, state, world, three, systems) {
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

  // House tiers are read from the placed pieces, never from a debug flag.
  // lean-to is 4 walls plus a roof, hut adds a door, timber house is 15
  // or more pieces with walls, roof, door and floor, mansion is 80 or
  // more pieces with stone and glass. The flags mirror the same rules so
  // the quest log and old saves read one value.
  function syncBuildFlags() {
    if (!state.flags) state.flags = {};
    const placed = state.buildings || [];
    const kindOf = (id) => {
      if (id === 'wall' || id === 'wall-stone' || id === 'spike-wall' || id === 'greenhouse-wall') return 'wall';
      if (id === 'roof-thatch' || id === 'roof-wood' || id === 'roof-stone' || id === 'roof-slate' || id === 'greenhouse-roof') return 'roof';
      if (id === 'door' || id === 'door-reinforced') return 'door';
      if (id === 'floor' || id === 'floor-stone') return 'floor';
      return id;
    };
    const count = (kind) => placed.filter((b) => b && kindOf(b.pieceId) === kind).length;
    const walls = count('wall');
    const roofs = count('roof');
    const doors = count('door');
    const floors = count('floor');
    if (walls >= 4 && roofs >= 1) state.flags['built-lean-to'] = true;
    if (walls >= 4 && roofs >= 1 && doors >= 1) state.flags['built-hut'] = true;
    if (placed.length >= 15 && walls >= 8 && roofs >= 1 && doors >= 1 && floors >= 1) state.flags['built-timber-house'] = true;
    const hasStone = placed.some((b) => b && b.pieceId && (b.pieceId.includes('stone') || b.pieceId.includes('slate')));
    const hasGlass = placed.some((b) => b && b.pieceId && b.pieceId.includes('window'));
    if (placed.length >= 80 && hasStone && hasGlass) state.flags['built-mansion'] = true;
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

  function dropMesh(id) {
    const mesh = meshes.get(id);
    if (mesh && scene && typeof scene.remove === 'function') scene.remove(mesh);
    meshes.delete(id);
  }

  // Restore meshes for pieces saved in state.buildings. Entries saved before
  // condition existed start at full durability.
  for (const entry of [...state.buildings]) {
    const def = getPiece(entry.pieceId);
    if (!def) continue;
    if (typeof entry.condition !== 'number') entry.condition = def.durability;
    placeMesh(entry);
  }
  syncBuildFlags();

  // Effective level of one skill tree. Level 1 is the starting level.
  function treeLevel(tree) {
    if (!state.skills) return null;
    const data = state.skills[tree];
    if (!data) return 1;
    const level = data.level;
    if (typeof level !== 'number' || Number.isNaN(level)) return 1;
    return Math.max(1, level);
  }

  // The gates this piece does not yet meet. Empty means unlocked. When
  // state.skills is absent entirely, nothing is locked.
  function unmetRequires(def) {
    if (!state.skills) return [];
    return (def.requires || []).filter((req) => {
      const level = treeLevel(req.tree);
      return level !== null && level < req.level;
    });
  }

  function grantBuildingXp(amount) {
    // Route through the systems skill API when it is supplied, so XP
    // turns into levels and level-up events. Without systems, fall back
    // to the raw XP add the lane used before integration.
    if (systems && systems.skills && typeof systems.skills.addXp === 'function') {
      systems.skills.addXp('building', amount);
      return;
    }
    const building = state.skills && state.skills.building;
    if (building && typeof building.xp === 'number') building.xp += amount;
  }

  function missingResources(cost) {
    const missing = {};
    for (const [res, qty] of Object.entries(cost)) {
      const have = state.inv[res] || 0;
      if (have < qty) missing[res] = qty - have;
    }
    return missing;
  }

  function staminaShort(needed) {
    const have = state.player ? state.player.stamina : null;
    if (have === null || have === undefined) return null;
    if (have < needed) return { needed, have };
    return null;
  }

  function deduct(cost, stamina) {
    for (const [res, qty] of Object.entries(cost)) {
      state.inv[res] -= qty;
    }
    if (state.player && typeof state.player.stamina === 'number' && stamina) {
      state.player.stamina -= stamina;
    }
  }

  function place(pieceId, gridPos, options = {}) {
    const def = getPiece(pieceId);
    if (!def) return { ok: false, error: 'unknown-piece', pieceId };
    const unmet = unmetRequires(def);
    if (unmet.length > 0) {
      return { ok: false, error: 'locked', pieceId, requires: unmet };
    }
    const grid = snapGridPos(gridPos || {});
    const rotation = normalizeRotation(options.rotation);
    const cost = placementCost(pieceId, options);
    const missing = missingResources(cost);
    if (Object.keys(missing).length > 0) {
      return { ok: false, error: 'insufficient-resources', pieceId, missing };
    }
    const short = staminaShort(def.staminaCost);
    if (short) {
      return { ok: false, error: 'insufficient-stamina', pieceId, needed: short.needed, have: short.have };
    }
    deduct(cost, def.staminaCost);
    grantBuildingXp(XP_PER_PLACE);
    const entry = {
      id: makeId(),
      pieceId,
      grid,
      rotation,
      options: { ...options, rotation },
      placedAt: Date.now(),
      condition: def.durability,
      collapsing: false,
      collapseAt: null,
      unsupported: false,
    };
    const supported = isSupported(state.buildings, def, grid);
    const result = { ok: true, id: entry.id, xpGranted: XP_PER_PLACE, placed: { ...entry, grid: { ...grid } } };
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
    syncBuildFlags();
    return result;
  }

  function remove(id) {
    const index = state.buildings.findIndex((p) => p.id === id);
    if (index === -1) return { ok: false, error: 'not-found', id };
    const [entry] = state.buildings.splice(index, 1);
    dropMesh(id);
    return { ok: true, id, removed: { ...entry } };
  }

  // Repair a damaged piece. Costs half its base resources and half its
  // stamina, restores condition to full, grants 3 Building XP. A piece at
  // full condition cannot be repaired.
  function repair(id) {
    const entry = state.buildings.find((p) => p.id === id);
    if (!entry) return { ok: false, error: 'not-found', id };
    const def = getPiece(entry.pieceId);
    if (!def) return { ok: false, error: 'unknown-piece', pieceId: entry.pieceId };
    if (typeof entry.condition !== 'number') entry.condition = def.durability;
    if (entry.condition >= def.durability) {
      return { ok: false, error: 'not-damaged', id, pieceId: entry.pieceId, condition: entry.condition };
    }
    const cost = repairCost(entry.pieceId);
    const stamina = repairStamina(entry.pieceId);
    const missing = missingResources(cost);
    if (Object.keys(missing).length > 0) {
      return { ok: false, error: 'insufficient-resources', id, pieceId: entry.pieceId, missing };
    }
    const short = staminaShort(stamina);
    if (short) {
      return { ok: false, error: 'insufficient-stamina', id, pieceId: entry.pieceId, needed: short.needed, have: short.have };
    }
    deduct(cost, stamina);
    entry.condition = def.durability;
    grantBuildingXp(XP_PER_REPAIR);
    return { ok: true, id, pieceId: entry.pieceId, condition: entry.condition, xpGranted: XP_PER_REPAIR };
  }

  // Upgrade a piece to a better material where valid. Costs only the extra
  // material over the current piece, needs the target piece's level gates,
  // grants 2 Building XP. Grid, rotation, and options are kept.
  function upgrade(id) {
    const entry = state.buildings.find((p) => p.id === id);
    if (!entry) return { ok: false, error: 'not-found', id };
    const targetId = upgradeTarget(entry.pieceId);
    if (!targetId) {
      return { ok: false, error: 'no-upgrade', id, pieceId: entry.pieceId };
    }
    const target = getPiece(targetId);
    if (!target) return { ok: false, error: 'unknown-piece', pieceId: targetId };
    const unmet = unmetRequires(target);
    if (unmet.length > 0) {
      return { ok: false, error: 'locked', id, pieceId: entry.pieceId, upgradeTo: targetId, requires: unmet };
    }
    const cost = upgradeCost(entry.pieceId);
    const missing = missingResources(cost);
    if (Object.keys(missing).length > 0) {
      return { ok: false, error: 'insufficient-resources', id, pieceId: entry.pieceId, upgradeTo: targetId, missing };
    }
    const short = staminaShort(target.staminaCost);
    if (short) {
      return { ok: false, error: 'insufficient-stamina', id, pieceId: entry.pieceId, upgradeTo: targetId, needed: short.needed, have: short.have };
    }
    deduct(cost, target.staminaCost);
    const from = entry.pieceId;
    dropMesh(id);
    entry.pieceId = targetId;
    entry.condition = target.durability;
    const others = state.buildings.filter((p) => p.id !== id);
    const supported = isSupported(others, target, entry.grid);
    entry.unsupported = !supported;
    entry.collapsing = false;
    entry.collapseAt = null;
    if (!supported && COLLAPSE_KINDS.has(target.kind)) {
      entry.collapsing = true;
      entry.collapseAt = Date.now() + COLLAPSE_DELAY_MS;
    }
    placeMesh(entry);
    grantBuildingXp(XP_PER_UPGRADE);
    const result = { ok: true, id, from, to: targetId, condition: entry.condition, xpGranted: XP_PER_UPGRADE };
    if (!supported) {
      result.warning = `Upgraded ${target.kind} has no support below. It is unstable.`;
    }
    return result;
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
    const missing = missingResources(cost);
    let mesh = null;
    let valid = true;
    let reason = null;
    if (unmetRequires(def).length > 0) {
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
    repair,
    upgrade,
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
