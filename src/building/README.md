# Building lane

Freeform modular construction. No whole house is bought. The player places
individual pieces on a 1 metre grid, and a hut, house, or mansion emerges
from what is assembled.

## Files

- `modules.js` owns the piece registry, per-piece costs, merits and demerits, and the support rules.
- `meshes.js` builds procedural low-poly Three.js meshes from the registry.
- `index.js` owns `createBuilding(scene, state, world, three)` and the placement, support, ghost, and collapse logic.
- `test/building.test.js` runs the behaviour tests.

## API

`createBuilding(scene, state, world, three)` returns `place`, `remove`,
`list`, `validateSupport`, `tick`, `ghost`, `describe`, `assessBuild`,
`PIECE_DATA`, `PIECES`, `COLLAPSE_DELAY_MS`, and `GRID_SIZE`.

- `place(pieceId, gridPos, options)` places one piece. `gridPos` is
  `{x, y, z}` in grid cells. `y` is the storey and defaults to 0. Rotation
  normalises to 90 degree steps. Cost and stamina are deducted from
  `state.inv` and `state.player.stamina`. A shortfall fails cleanly with
  `insufficient-resources` or `insufficient-stamina` and changes nothing.
  A piece whose `requiresSkill` is not in
  `state.skills.building.unlocked` fails with `locked`.
- `ghost(pieceId, gridPos, options)` previews a placement without placing
  it. The mesh is tinted green when valid and red when not.
- `validateSupport(now)` flags unsupported pieces. Roofs, walls, windows,
  doors, and upper floors collapse 10 seconds after being flagged
  (`COLLAPSE_DELAY_MS`). Other unsupported pieces warn only.
- `tick(now)` runs validation and collapses expired pieces.
- `describe(pieceId)` returns cost, build time, stamina, durability,
  insulation, fire risk, upkeep, merits, and demerits for one piece.
- `assessBuild()` labels the assembled build from its pieces: empty plot,
  lean-to, hut, house, grand house, or mansion.

## Integration notes

- The integration lane injects the real THREE namespace as the fourth
  argument. Without it, meshes are placeholders and placement still works.
- Skill ids `masonry` and `slate-roofing` are this lane's proposal. The
  systems lane owns the skill trees and should define them there, or the
  lock check stays open when `state.skills` is absent.
- Placed pieces persist in `state.buildings`, so save and load restore them.

## Verify

Run `node --check` on each file, then `node --test src/building/test/building.test.js` from `repo/`.
