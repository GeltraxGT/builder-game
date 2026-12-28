# Building lane

Freeform modular construction. No whole house is bought. The player places
individual pieces on a 1 metre grid, and a hut, house, or mansion emerges
from what is assembled. Building is slow on purpose: each piece costs its
own resources, build time, and stamina.

## Files

- `modules.js` owns the piece registry, per-piece costs, merits and demerits, the support rules, the level gates, and the repair and upgrade costs.
- `meshes.js` builds procedural low-poly Three.js meshes from the registry.
- `index.js` owns `createBuilding(scene, state, world, three)` and the placement, support, ghost, collapse, repair, and upgrade logic.
- `test/building.test.js` runs the behaviour tests.

## API

`createBuilding(scene, state, world, three)` returns `place`, `remove`,
`repair`, `upgrade`, `list`, `validateSupport`, `tick`, `ghost`, `describe`,
`assessBuild`, `PIECE_DATA`, `PIECES`, `COLLAPSE_DELAY_MS`, and `GRID_SIZE`.

- `place(pieceId, gridPos, options)` places one piece. `gridPos` is
  `{x, y, z}` in grid cells. `y` is the storey and defaults to 0. Rotation
  normalises to 90 degree steps. Cost and stamina are deducted from
  `state.inv` and `state.player.stamina`. A shortfall fails cleanly with
  `insufficient-resources` or `insufficient-stamina` and changes nothing.
  A piece whose tree level is not met fails with `locked` and lists the
  unmet `{tree, level}` gates. Placement grants 5 Building XP.
- `repair(id)` repairs a damaged piece. It costs half the base resources
  and half the stamina, restores `condition` to full, and grants 3 Building
  XP. A piece at full condition fails with `not-damaged`. A shortfall fails
  cleanly and changes nothing.
- `upgrade(id)` swaps a piece to a better material where valid, for example
  wood wall to stone wall. It costs only the extra material over the
  current piece, needs the target piece's level gates, keeps grid, rotation,
  and options, and grants 2 Building XP. A piece with no upgrade fails with
  `no-upgrade`. A locked target fails with `locked`.
- `ghost(pieceId, gridPos, options)` previews a placement without placing
  it. The mesh is tinted green when valid and red when not.
- `validateSupport(now)` flags unsupported pieces. Roofs, walls, windows,
  doors, and upper floors collapse 10 seconds after being flagged
  (`COLLAPSE_DELAY_MS`). Other unsupported pieces warn only.
- `tick(now)` runs validation and collapses expired pieces.
- `describe(pieceId)` returns cost, build time, stamina, durability,
  insulation, fire risk, upkeep, merits, demerits, level gates, repair cost,
  and upgrade target for one piece.
- `assessBuild()` labels the assembled build from its pieces: empty plot,
  lean-to, hut, house, grand house, or mansion.

## Level gates

Unlocks come from skill tree levels, not generic points and not an unlocked
skill-id list. Each piece carries `requires`, an array of `{tree, level}`
gates. Level 1 is the starting level.

- Level 1: wood wall, wood floor, thatch roof, fence, pillar, beam, garden bed.
- Level 2: wood door, window, stairs, wood roof, porch.
- Level 3: stone wall, stone floor, stone roof, chimney (plus Mining 2).
- Level 4: slate roof, storage chest, workbench.
- Level 5: spike wall, reinforced door, greenhouse wall, greenhouse roof.
- Level 6: stone stairs.

When `state.skills` is absent, nothing is locked. A tree that is present but
has no level counts as level 1.

## XP

Building actions add XP to `state.skills.building.xp`: 5 per piece placed,
3 per repair, 2 per upgrade. The systems lane owns turning XP into
level-ups. This lane never computes a level from XP, so no second level
curve exists here.

## Condition

Each placed piece carries `condition`, starting at the piece durability.
Nothing in this lane damages pieces yet. Weather, fire, and animal attacks
in other lanes should lower `condition`. Entries saved before `condition`
existed restore at full durability.

## Integration notes

- The integration lane injects the real THREE namespace as the fourth
  argument. Without it, meshes are placeholders and placement still works.
  Three.js is vendored at `repo/vendor/three.module.js` and `src/main.js`
  already imports it, but `main.js` has not wired this lane in yet, so the
  injection stays.
- Placed pieces persist in `state.buildings`, so save and load restore them.

## Verify

Run `node --check` on each file, then `node --test src/building/test/building.test.js` from `repo/`.
