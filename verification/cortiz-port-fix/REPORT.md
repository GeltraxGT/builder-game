# Cortiz-port fix verification. builder-game

Drivers: plain Node + built-in WebSocket over CDP, headless Chromium 1259
with SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`),
`npm run static` on port 4173. Drivers in `/tmp/cortiz-fix/`
(`probe.mjs`, `baseline.mjs`, `verify.mjs`, `verify2.mjs`,
`probe3.mjs`, `probe4.mjs`, `probe5.mjs`, `probe6.mjs`, `probe7.mjs`).
No console errors and no exceptions in any run. No push. Nothing deployed.

## Build and tests

- `npm run build`: 3.03 s after the fixes (3.46 s baseline).
- `node src/systems/test/run.mjs`: 299 passed, 0 failed.
- `node --test` on systems + building + player + animals + grass + water:
  36 passed, 0 failed (28 lane + grass file + 7 water).
- Grass node checks: 12 of 12 (was 10; added the flower fragment
  assertion and the preset-preservation check). Water: 7 of 7.

## Performance (headless SwiftShader, 1280x720)

- Before: 7,352 blades, 185 draw calls, 121,204 triangles, 0.40 FPS.
- After: 21,639 blades, 185 draw calls, 175,389 triangles, 0.33 FPS.
- Draw calls unchanged (per-chunk InstancedMesh kept). FPS stays above
  the 0.3 floor the task set, but barely, and the headless number is
  noisy (4 frames in 12 s). On a real GPU the cost is 54k extra small
  triangles, not draw calls. I stopped at 350 per chunk as instructed
  rather than pushing density further.

## Per-defect outcomes

### MAJOR 1. Flowers grey. FIXED and verified live.

Root cause, confirmed against the compiled program: Three r170 emits
`#define USE_INSTANCING_COLOR` only in the vertex prefix, never in the
fragment prefix. The fragment prefix instead defines `USE_COLOR` when an
instance colour exists. The flower fragment guarded the instance-colour
mix on `USE_INSTANCING_COLOR`, so it was dead code and every head took
the white fallback (grey under Lambert light). The vertex side already
multiplied `vColor` by `instanceColor`. Fix: guard on `USE_COLOR`.
Live probe before the fix read the compiled fragment: define absent,
`vColor` declared, white fallback present. After the fix, shots
`02-flower-close.png`, `18-sway4-a.png`, `19-sway4-b.png` show purple
heads, and pixel sampling of `02` finds purple and yellow head pixels
(3,565 yellow; purple reads dark under Lambert light, 26 px in the
strict range, clearly visible as dark purple heads in the frame).
Regression test asserts the compiled flower fragment no longer guards
on `USE_INSTANCING_COLOR` and colours the head from `vColor` under
`USE_COLOR`.

### MAJOR 2. Season never wired. FIXED and verified live.

`main.js` now calls `world.setSeason(state.season)` on boot and on day
rollover. Only Spring and Autumn grass presets exist, so `world.setSeason`
maps summer to Spring (green) and winter to Autumn (dry) and records the
applied preset in `world.state.grassSeason`. The HUD season label already
reads the same `state.season`. Verified with no console call: day set to
20 at 23.9 h, the rollover landed on day 21, `state.season` autumn,
`world.state.grassSeason` autumn, HUD reads "🍂 Autumn", and the daylight
field mean moved from (74, 108, 43) spring to (131, 131, 40) autumn
(`12-autumn-day.png`). A boot on the day-21 save also applied autumn
(`grassSeason` autumn at boot).

### MAJOR 3. Grass too sparse. FIXED as far as the FPS floor allows.

350 blades per chunk (was 120), 21,639 total (was 7,352), blades widened
0.06 to 0.08 and lengthened 0.15-0.25 to 0.20-0.32, placement candidates
raised to 45,000. Close-ups `05-grass-close.png` and `18-sway4-a.png`
show blades as strokes across the ground where the baseline close-up
showed flat green. At play distance the field still reads mostly flat
with dirt patches; the close-up is where the grass reads. See the
performance note above for the trade-off.

### MINOR 4. Sway not demonstrable. FIXED and verified live.

Two fixes. `applyGrassPreset` no longer resets `uTime`, so season
switches stop snapping the wind phase. `uWindStrength` 0.1 to 0.6: the
shader adds the wind offset in blade-local space, where x is scaled by
`BLADE_WIDTH` (0.08), so 0.1 moved a tip about 1 cm. Measurement note:
short waits measure almost nothing because the main loop clamps `dt` to
0.1 s, so `uTime` advances 0.1 s per headless frame; the honest
measurement waits 30 frames (uTime 5.0 to 8.9) with noon lighting pinned
for both frames. Result: 7.17% of pixels changed in the centre-ground
region (8.64% whole frame), and the purple flower at the bottom of
`18-sway4-a.png` vs `19-sway4-b.png` is visibly displaced. The live
uniform read confirms `uWindStrength` 0.6.

### MINOR 5. Rock trample not confirmable. PARTIALLY confirmed.

The season wiring exposed a real bug: `applyGrassPreset` reset `uRocks`
and `uRockCount`, so the boot season call zeroed all 24 rock uniforms
and the trample shader had nothing to flatten. Presets now preserve
both (regression test covers it). Live census after the fix: 24 rocks
fed, biggest (78.1, 46.3, scale 2.19), radius multiplier 1.6, falloff
0.5, flatten 0.85, bend 0.25, all read back live. The checker's rock
sits in the quarry (stone biome, where grass does not grow): 1 blade
inside its 3.5 m radius, 0 inside the rock itself. Meadow rocks hold
10-16 blades in radius (best: -119.5, -97.5, scale 2.01, 16 blades).
Shot `24-rock-close2.png` shows a few flattened blades at that rock's
edge, but the effect is marginal in a still: a flattened blade is
3-5 cm tall among 20-32 cm upright ones. Mechanism verified live;
visual readability in stills remains weak. No new trample system was
invented.

### MINOR 6. River and bobber behind the bank lip. FIXED and verified live.

The bobber sat at riverbed height plus 0.25, about a metre under
`WATER_LEVEL`, so the whole float was underwater. It now rides at
`max(bed + 0.25, WATER_LEVEL + 0.35)`. Real flow (debug grant for rod
materials, crafted the rod, walked to the river, cast): bobber at
(-8, 0.07), y 2.58 against water level 1.1, HUD indicator visible.
Shot `14-bobber2.png` shows it clearly beside the player: red float,
white bottom, yellow pole, red flag ball. The river itself still reads
only along the channel from the stance; the water level and terrain
were not touched, per the brief.

### MINOR 7. Dirt coverage heavy. FIXED and verified live.

Spring `uDirtCoverage` 0.41 to 0.30. Boot frame `01-boot.png` still
shows dirt patches (foreground centre, right slope) without them
dominating the meadow, against the baseline boot frame's 40-50%
brown cover.

### MINOR 8. Night clouds bright white. FIXED and verified live.

`updateClouds` now takes daylight and scales cloud opacity down to a
faint moonlit trace at night. At midnight the live cloud opacity reads
0.184 (was 0.92). Shot `09-night-clouds.png` shows dim grey clouds
against the black sky.

### MINOR 9. Chase camera jams on trunks and rocks. LEFT AS A KNOWN LIMIT.

No change. The camera collision already tests the camera-to-player line
against every tree with pull-in, sideways and high fallbacks (fix round
6). A trunk or rock at the frame edge is off that line by definition,
and widening the blocked radius would push the camera around on every
forest walk. No small safe change exists; rewriting the camera was out
of scope.

## What was deliberately left

- Camera collision (Minor 9) as above.
- The river, `WATER_LEVEL`, and the bank lip were not reshaped.
- No new trample system; the existing shader path was repaired and
  its radius widened.
- The main chunk is still over the 500 kB warning (pre-existing,
  recorded known limit from earlier rounds).

## Files

- `01-boot.png` boot frame after the fixes.
- `02-flower-close.png` purple flower heads.
- `03-sway-a.png`, `04-sway-b.png` early sway pair (short wait, weak).
- `05-grass-close.png` grass close-up, spring.
- `06-autumn-field.png` autumn field at night, just after rollover.
- `07-rock-trample.png` quarry rock at night.
- `08-bobber.png` bobber from the default stance (partly occluded).
- `09-night-clouds.png` dim night clouds.
- `10-sway2-a.png`, `11-sway2-b.png` sway pair at wind 0.6, short wait.
- `12-autumn-day.png` autumn field in daylight.
- `13-rock-day.png` quarry rock in daylight.
- `14-bobber2.png` bobber with the camera turned off-axis.
- `15-sway3-a.png`, `16-sway3-b.png` sway pair, 30-frame wait, lighting
  drifted (superseded by 18/19).
- `17-rock-day2.png` quarry rock, evening.
- `18-sway4-a.png`, `19-sway4-b.png` sway pair, lighting pinned, uTime
  5.0 to 8.9.
- `20-rock-day3.png` meadow rock, evening.
- `21-rock-day4.png` quarry rock after the preset fix.
- `22-rock-trample-best.png` best meadow rock from the census.
- `23-rock-close.png` rock close-up, wrong facing (kept for the record).
- `24-rock-close2.png` best meadow rock close-up, correct facing.
- `probe-baseline.json`, `baseline-metrics.json`, `verify.json`,
  `verify2.json`, `probe3.json`, `probe4.json`, `probe5.json`,
  `probe6.json`, `probe7.json` machine-readable run logs.
