# Fix round 4 verification. builder-game

## Status

Verdict. PASS. The blocker is fixed and verified live. All majors are fixed and verified live. All minors are fixed and verified live except the main chunk warning, which is recorded as a known limit in PLAN.md.

## How this check ran

Headless Chromium 160 from the Playwright cache with SwiftShader, driven over CDP with plain Node. The server was `npm run static` on port 4173. The driver is `/tmp/fix4/drive.mjs`. Stage logs are in `/tmp/fix4/log-a.json`, `log-b.json`, `log-b2.json`, `log-c.json`, `log-d.json`, `log-e.json`, `log-e2.json`, and `log-f.json`. Screenshots are in this folder.

A debug grant supplied stage 1 materials only (wood 5, fibre 5, stone 3). The rope and the spear were crafted through real crafting panel clicks. The kills used real F key presses. The butcher used a real HUD button click once and a real E key press once. The cook used a real crafting panel click. Teleport was used for positioning only, and it is labelled where it matters.

## Per defect outcomes

G1 Butcher UI path. FIXED and verified live. A boar kill left carcass-1 with drops meat_raw 2, hide 1, bone 1. The HUD Butcher button showed (display block) near the carcass. A real click on it put meat_raw 2, hide 1, bone 1 in the inventory, emptied the carcass list, and moved Butchering XP 0 to 13. A second kill left a rabbit carcass with drops meat_raw 1, hide 0, bone 1. A real E press put meat_raw 2 to 3 and bone 1 to 2, emptied the carcass list, and moved Butchering XP 13 to 26. Cooking through the real panel then gave meat_cooked 1, set meatCooked 1, and moved Cooking XP 0 to 33, so the Cook Meat quest is reachable.

G2 Path and river trench. FIXED and verified by the boot screenshot. The wide tan scar in the final check 2 boot frame was the river, not the path alone. The river channel sat 2 metres below grass with a tan bank, so it read as a gully. The river palette is now grass green, the sandy edge is 1.2 m instead of 4 m, and the channel floor sits at the water level. The path itself is darker packed dirt (sand palette 0x7a5a33 and below), the sand biome is 0.45 m instead of 0.7 m, and the path flatten blends over 2.5 m instead of dropping at 1 m. Screenshot 01-fix4-boot.png shows green banks and a narrow dark path at the far right edge.

G3 Clouds. FIXED and verified by the boot screenshot. Clouds are MeshBasicMaterial white at opacity 0.92, so no lighting wash turns them grey. Three clouds are pinned in the forward sky band. The boot frame shows white puffs, and the night frame shows them too. The probe measured cloud material MeshBasicMaterial opacity 0.92.

G4 Canopy occlusion, trunk case. FIXED and verified live. Teleporting onto a trunk at (-45.1, -70.1) pushed the player out to (-43.9, -70.1), 1.24 m from the trunk centre, outside its 1.19 m radius. The canopy probe measured opacity 0.12 at the trunk case. Camera spots inside a canopy cone or a trunk are rejected, so the high look-down fallback is used. In daylight the player is visible at screen centre in screenshot 05-fix4-on-trunk-day.png. At 18:57 the player is faintly visible at centre in 05-fix4-on-trunk-evening.png, and the frame stays dark green by evening lighting in a dense forest, not by occlusion. Walking into a tree with the real W key kept the player out of the trunk.

G5 Book Contents. FIXED and verified live at 1280x720. The Contents list is three columns. The measure found 13 entries, the last is Bestiary, last bottom 518 against page bottom 574, fits true, and the page has no scroll (scrollHeight equals clientHeight at 317). Screenshot 07-fix4-book.png shows all entries with no cut row.

G6 Save and load position. FIXED and verified live. Saved at (30, 30) and reloaded at (30, 30), with the inventory and flags intact.

G7 Death penalty. FIXED and verified live. Before death the inventory was wood 3, stone 1, fibre 10. After respawn it was wood 2, fibre 8, and the stone was gone. The overlay reads "You lost a fifth of your pack, at least one of each item."

G8 Main chunk warning. KNOWN LIMIT. The build output shows the main chunk at 901.81 kB, over the 500 kB warning. It is recorded in PLAN.md. Code splitting is a later task.

## Tests

`node --test` on the four lane test files: systems 299 passed 0 failed, building 25 passed 0 failed, player 36 passed 0 failed, animals 23 passed 0 failed.

## Build

`npm run build` passed in 8.34 s. No console errors and no failed requests in any live stage.

## What I actually ran

`npm run build` in `/home/hatch/workspace/builder-game/repo/`. `node --test src/systems/test/run.mjs src/building/test/building.test.js src/player/player.test.mjs src/animals/animals.test.mjs`. `npm run static` on port 4173. Headless Chromium 160 with SwiftShader. The fix4 CDP driver stages a, b, b2, c, d, e, e2, and f.

## Principles applied

Prove It Works shaped this round. Every defect verdict comes from a live run against the built game, not from reading code. Fix Root Causes shaped G2. The wide tan scar was the river channel, not the path line, so the river banks and channel floor were fixed alongside the path. Sequence Work into Verifiable Units shaped the commits. Each slice landed separately with its own tests, and the trunk case was re-verified after its follow-up fix instead of being assumed fixed.
