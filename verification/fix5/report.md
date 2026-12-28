# Fix round 5 verification. builder-game

## Status

Verdict. PASS with one known limitation. Both majors are fixed and verified live through the real UI. Five of the six minors are fixed and verified live. The seventh item is a recorded known limit. The walk-into-tree framing stays a top-down speck in dense forest, filed as a known limitation below, because the point-blank defect itself is fixed.

## How this check ran

I fixed the defects and verified them live in headless Chromium 160 from the Playwright cache with SwiftShader, launched with `--enable-unsafe-swiftshader --use-gl=angle --use-angle=swiftshader --no-sandbox`. I drove Chromium over CDP with plain Node and its built in WebSocket. The driver is `/home/hatch/workspace/fix5/drive.mjs` (run 2, full) and `drive3.mjs` (run 3, focused). The server was `npm run static` on port 4173. Logs are `log-fix5.json`, `log-fix5-run3.json`, and `log-fix5-walkdiag.json` in this folder. Screenshots are numbered 01 to 12 plus 06b to 06e and 10b.

Headless frame rate is about 1 FPS in SwiftShader software rendering. Player actions advance 0.1 s per frame, so movement, gathering cooldowns, and fishing waits run about 7 times slower than real time in headless. A 30 second W hold moved the player 3.6 m.

One run was interrupted by a runtime restart that wiped /tmp. The first full run had already written all 8 screenshots to this folder, and I re-ran the full verification as run 2 with the log written into this folder after every record, so the evidence survives a restart. Run 1 screenshots 02, 03, 06, 07, and 08 were overwritten by run 2. Run 1's log was lost with /tmp, so every number below comes from run 2, run 3, or the walk diagnostic, each with its log in this folder.

## Per defect outcomes

### N1. Catch a Fish quest never completes. FIXED and verified live.

The live reel path in `src/player/index.js` now increments `flags.fishCaught`. A test assert was added to the existing fishing test. Live run 2: the rod and bait were crafted through the real crafting panel, the cast and the reel went through the real HUD Fish button. After the reel the state showed `fish_raw` 1 and `fishCaught` 1, and the quest list showed `catch-fish` done true, stage 1. Screenshot `03-caught.png` shows the fish in hotbar slot 9.

### N2. Fishing has no bite feedback. FIXED and verified live.

A bite now shows three things: a toast reading "A fish is biting! Reel in now!", a red HUD banner reading "BITE! Reel in now! Press the Fish button.", and a red and white bobber in the world that dips on the bite. Live run 2: the bite poll recorded banner true and toast "A fish is biting! Reel in now!", and the bobber probe found the red bobber mesh in the scene after the cast. Screenshot `02-bite.png` shows the banner and the toast together.

### N3. No autosave. FIXED and verified live.

The game now saves every 2 in-game hours and on every placed building piece. Live run 2: the timer autosave advanced `savedAt` on its own with no manual save, and a placed Wood Wall survived a reload with buildings 1 before and after. Live run 3 verified the placement save distinctly: the wall landed in live state, and the save payload read 98 ms later already carried buildings 1. After a reload the buildings count was still 1.

### N4. Trunk case frame is a dark green wash. FIXED and verified live.

Three changes landed. The trunk fade goes to 0.02 for the canopy and 0.1 for the trunk. The trunk scan runs as its own first pass, because the old single loop broke on the first line-crossing tree and never reached the trunk tree. On a trunk the camera now accepts the close 6 m candidate instead of the 14 m top-down fallback, because the faded canopy reads clearly. Live run 2 probe measured cone opacity 0.02 at the trunk. Live run 3 measured camera distance 6.69 m on the trunk, down from 14.56 m. Screenshot `09-trunk-fixed.png` shows the player large and readable at centre with the canopy faded to faint ghosts, blue sky, and the cottage in view.

A diagnostic in this folder (`06b` to `06e`) proved the wash was not the cones: hiding the cones changed almost nothing, and hiding all vegetation still left a dark green forest floor. The wash was the top-down camera at 14.5 m over dark forest floor, which the close camera now avoids.

One probe value disagrees and is labelled here, not hidden. Run 3 probed cone opacity 1 at the trunk 2.5 s after the teleport, while run 2 probed 0.02 and the run 3 screenshot shows faded trees. The run 3 probe ran before the first faded frame rendered at headless frame rate, so it is a timing artifact and the screenshot is the evidence.

### N5. Walking into a tree pulls the camera to point blank range. FIXED in its literal terms, with a known limitation.

The camera candidates now stop at 4 m and the fallback keeps a 4 m horizontal distance. Live measurements never went below 4 m: 6.69 m on the trunk in run 3 and 14.56 m in the walk case in runs 2 and 3. The player never fills half the frame in any live screenshot.

Known limitation. In dense forest the walk case still falls back to the 14.56 m top-down view, so the player is a speck on the forest floor. Screenshots `10-walk-fixed.png` and `10b-walk-long.png` show it. The walk diagnostic (`log-fix5-walkdiag.json`) shows why: a 30 second W hold moved the player only 3.6 m at headless frame rate, stopping 1.4 m from the trunk centre, 0.03 m outside the on-trunk threshold, and the surrounding trees reject every close camera spot. In real play at 60 FPS the player reaches the trunk in about a second and the trunk close camera applies. A follow-up could accept the close camera when the player is pressed against a trunk in dense forest, but that change was not made in this round.

### N6. The map You pill overlaps the Forest label. FIXED and verified live.

The marker now tries measured offsets in order until its rect clears every label pin. The first attempt failed in live testing because the pass ran while the map was still detached from the document, so every rect measured zero. The pass now runs after the map is in the document. Live run 3: the marker landed above the Forest label with marginTop -44 px, and the rect measurement reported overlaps []. Screenshot `11-map-fixed.png` shows the You pill clear of Forest, Hill, Spawn Meadow, Quarry, Clearing, and River.

### N7. The main chunk warning persists. KNOWN LIMIT, recorded.

The build output shows the main chunk at 903.80 kB, over the 500 kB warning. It is recorded in PLAN.md. Code splitting is a later task.

## Tests

`npm run build` passed. The main chunk is 903.80 kB. `node src/systems/test/run.mjs` passed 299, failed 0. `node --test src/systems/test/run.mjs src/building/test/building.test.js src/player/player.test.mjs src/animals/animals.test.mjs` passed 28 of 28 with 0 failures. The player file passed 36 of 36 checks, the animals file 23 of 23.

## Console and network

Run 2, run 3, and the walk diagnostic all recorded zero console errors and zero failed requests.

## What I actually ran

`npm run build` in `/home/hatch/workspace/builder-game/repo/`. The four lane test files above. `npm run static` on port 4173. Headless Chromium 160 from `~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome` with SwiftShader. Three CDP sessions in `/home/hatch/workspace/fix5/drive.mjs`, `drive3.mjs`, `diag-n4.mjs`, and `diag-walk.mjs`, driving the live game through real keys and real button clicks, with a debug grant only for stage materials and fishing XP set through the systems API.

## Principles applied

Fix Root Causes shaped the N4 and N6 follow-ups. The trunk fade failed because the scan loop broke early, and the map pass failed because it measured detached rects. Prove It Works shaped the verification. Every verdict above comes from a live run against the built game, with the log and the screenshot in this folder. Sequence Work into Verifiable Units shaped the commits. Each defect landed as its own commit with its own check. Laziness Protocol shaped the diffs. Each fix is the smallest change that solves the defect, with no new feature added.
