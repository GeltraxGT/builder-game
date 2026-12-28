# Fix round 6 verification. builder-game

## Status

Verdict. PASS. All five defects are fixed and verified live in headless Chromium through real UI clicks and key presses. No console errors appeared in any driver run. No failed requests appeared in any driver run.

## How this check ran

Fresh fix lane, not the checker. I reproduced N8 and N11 against the unmodified build first, then fixed slice by slice with one commit per defect, then re-ran the failing checks live. I drove Chromium 160 with SwiftShader, launched with `--enable-unsafe-swiftshader --use-gl=angle --use-angle=swiftshader`. I used real keys and real UI button clicks for crafting, fishing, attacking, butchering, gathering, and opening the map. I used teleport only for positioning, and I label that where it matters. I used a debug grant only for stage materials and skill XP, and I label that where it matters. I made no push. I deployed nothing.

Drivers. No Playwright package exists in this VM, so I drove Chromium over CDP with plain Node and its built in WebSocket. My drivers are `/tmp/fix6/probe.mjs` (baseline reproduction), `/tmp/fix6/verify.mjs` (all five fixes), and `/tmp/fix6/verify-n10.mjs` (N10 rerun with a corrected driver). The server was `npm run static` on port 4173. Logs are in `repo/verification/fix6/log-probe-baseline.json`, `log-fix6.json`, and `log-fix6-n10.json`. Screenshots are in `repo/verification/fix6/`.

Headless frame rate is about 1 FPS in SwiftShader software rendering. Player actions advance about 0.1 s per frame, so movement, gathering cooldowns, and fishing waits run about 7 times slower than real time in headless. I used 5 s gaps between E presses and 3 s gaps between spear strikes. The bite wait took 120,706 ms of real time.

Driver bugs I caused and corrected. My baseline probe projected world points to screen pixels with a hand written matrix multiply, and the walk case proved it wrong. The player measured 18 px tall by that projection while the screenshot showed the player near the frame centre at a different height. I discarded every number from that projection and used screenshots plus DOM rects instead. My first N10 run read the animal list from `g.animals`, which is the herd object, not the array at `g.animals.animals`, so the rabbit lookup threw. The same run never granted Hunting XP, so the Wooden Spear card stayed locked and its Craft button was not found. Both were driver setup bugs, not game defects. The rerun corrected both and the hunt completed.

## Per defect outcomes

N8 walk into a tree. FIXED and verified live. The baseline reproduction matched final check 4 exactly. The walk minimum camera distance was 6.96 m and the final camera distance was 14.56 m, with the nearest tree 1.4 m away. After the fix the walk minimum camera distance was 6.69 m and the final camera distance was 6.69 m, with the nearest tree still 1.4 m away. Screenshot `01-fix6-walk-tree.png` shows the player large and readable at centre with blue sky and meadow behind. The root cause was the trunk test. The player stops 1.4 m from a 1.37 scale trunk, outside the old 1.0 times scale test, while the trunk blocks movement at 0.55 times scale plus 0.35. The fix widens the camera trunk test to 1.5 times scale, accepts a close candidate even when the camera sits inside a faded canopy, and falls back to the 6 m close camera instead of the top-down view when pressed against a trunk. The vegetation trunk fade trigger widened to the same 1.5 times scale so the fade and the camera agree.

N9 map label overlap. FIXED and verified live. The pairwise rect measurement over all seven location labels reported zero overlaps. The Quarry label moved down by 84 px in three 28 px steps until it cleared Spawn Meadow. Screenshot `02-fix6-map.png` shows Quarry below River, clear of Spawn Meadow, with every label readable and the You pill clear. The fix adds a label against label collision pass in the map render, using the same measured rect pattern as the existing You marker pass.

N10 carcass pointer. FIXED and verified live. A spear kill left a rabbit carcass. At 4.5 m from the carcass, outside the 2.5 m butcher range, the HUD pointer read "rabbit carcass 4.5 m away — walk closer to butcher" and was visible, while the Butcher button was hidden. A red box marker was present in the scene at the carcass. Screenshot `03-fix6-carcass.png` shows the pointer at the bottom centre. Walking back and pressing E gave meat_raw 1 and bone 1 with the toast "Butchered: meat_raw 1, bone 1.", and the pointer hid afterwards. The fix adds a nearest carcass info query at any distance, a HUD pointer element, and a floating red marker on the carcass mesh.

N11 bite bobber. FIXED and verified live. The baseline reproduction confirmed the defect. The old 0.18 m float did not show in the bite frame. After the fix the bite poll found the red bobber and the yellow pole in the scene, the HUD bobber indicator read "BITE! Reel in now!" and was visible, and the bite banner was visible. The reel then gave fish_raw 1. Screenshot `04-fix6-bite.png` shows the yellow pole and red flag ball rising above the player in the centre of the frame, with the red bite banner and the blue bobber indicator both showing. The fix enlarges the float to 0.3 m, adds a 1.4 m yellow pole with a red flag ball, and adds a HUD bobber indicator that shows the whole time the line is in the water.

N12 over-cap weight. FIXED and verified live. With the pack pushed to 817.2 weight against the 60 cap, the HUD clock box read "Weight 817.2 / 60 Over cap" in red, with the over-cap class set and the computed colour rgb(255, 90, 60). Screenshot `05-fix6-weight.png` shows the red line. Four E presses at a tree with the over-cap pack produced the toast "Pack is full. Drop or spend something first." The fix colours the HUD weight line red with a warning, gives the inventory weight line the amber warning style when over the cap, and emits a gather refused event that the main loop turns into a toast.

## Tests

`npm run build` passed. The main chunk is 903.80 kB, over the 500 kB warning. That is the recorded known limit from PLAN.md. Code splitting is a later task. `node src/systems/test/run.mjs` passed 299, failed 0. `node --test src/systems/test/run.mjs src/building/test/building.test.js src/player/player.test.mjs src/animals/animals.test.mjs` passed 28 of 28 with 0 failures.

## What I actually ran

`npm run build` in `/home/hatch/workspace/builder-game/repo/` before and after the fixes. `node --test` on the player and animals files after the N10 slice. `node --test` on all four lane test files after the N12 slice. `node src/systems/test/run.mjs` after the N12 slice. `npm run static` on port 4173. Headless Chromium 160 from `~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome` with SwiftShader. Three CDP driver sessions in `/tmp/fix6/probe.mjs`, `/tmp/fix6/verify.mjs`, and `/tmp/fix6/verify-n10.mjs`, driving the live game through real keys and real button clicks, with a debug grant only for stage materials and skill XP.

## Commits

`4b0e9d5` Fix6 N8. Accept the close trunk camera when walking into a tree. `b7cc643` Fix6 N9. Push overlapping map labels apart by measured rects. `12bbc85` Fix6 N10. HUD carcass pointer with distance plus a floating marker. `09f90aa` Fix6 N11. Taller brighter bobber plus a HUD bobber indicator. `93c646b` Fix6 N12. Red over-cap weight line plus a carry-full toast on refusal.

## Files changed

`src/player/index.js` owns the camera trunk test, the carcass info query, and the gather refused emit. `src/world/vegetation.js` owns the trunk fade trigger. `src/ui/panels.js` owns the map label pass and the inventory weight warning. `src/ui/hud.js` owns the weight warning and the carcass pointer. `src/ui/index.js` owns the bobber indicator and the carcass info wiring. `src/animals/index.js` owns the carcass marker. `src/main.js` owns the bobber mesh and the gather refused toast. `src/styles/ui.css` owns the pointer, indicator, and weight warning styles.

## Deviations

The bite bobber float itself sits behind the player mesh from the default camera angle at the fishing spot I used. The pole and flag ball above it are what read in the frame. The HUD bobber indicator carries the bite state as well. I judged that a fix, not a limit, because the task allows a HUD bobber indicator and the world marker is visible in the frame.

The walk screenshot shows faint vertical translucent bands from faded canopies at 0.02 opacity. The player still reads clearly. I left the bands as they are, because they are the fade the trunk case already accepted in fix round 5.

## Suggested follow-ups

Code splitting for the 903.80 kB main chunk is still the recorded known limit, not a fix round 6 change. The bobber could be placed toward the river instead of along the player facing, so the float itself lands in open water in the frame. That is a small polish item for a later round, not a defect in this round.
