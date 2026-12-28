# Cortiz-port fix re-check. builder-game

Fresh re-checker. I built nothing and fixed nothing here. No game code was
edited. Nothing was committed. Nothing was pushed.

## Verdict

ISSUES, minor only. All three majors are fixed. Two minors stay visibly
marginal. No blocker was found. No regression was found.

## How it was checked

Own CDP driver, plain Node plus built-in WebSocket, headless Chromium 1259
with SwiftShader. The game ran with `npm run build` then `npm run static`
on port 4173. Teleports were used for positioning only and are labelled in
the run logs. Real keys and real UI clicks were used where the task asked
for them. A runtime restart wiped `/tmp` mid-run and killed the first Run C
attempt. The drivers were recreated under `~/workspace/cortiz-recheck/` and
rerun. Screenshots and run logs live in this directory.

## Per-fix outcomes

### 1. Flowers purple and yellow. CONFIRMED.

The compiled flower fragment has no `USE_INSTANCING_COLOR` define. It has
`USE_COLOR` and the `vColor` head branch live. My own shot `02` holds 143
purple pixels and 642 yellow pixels under a calibrated detector. The
detector was calibrated on the dark violet head colour sampled from a known
purple head, RGB (44, 29, 79). My steep-pitch shot `22` holds 597 purple
pixels and 1580 yellow pixels, and the purple heads are plainly visible.

### 2. Season wired. CONFIRMED.

No console call set the season. Day was set to 20 at 23.9 h and the real
clock rolled over to day 21. State season read autumn. Grass season read
autumn. The HUD read "🍂 Autumn". The field mean moved from (78, 111, 42)
in spring to (126, 136, 42) in autumn. Shot `06` shows a golden autumn
field against the green spring boot frame `01`.

### 3. Grass density. PARTIAL.

The numbers are confirmed live. Grass count is 21639. Blades are 0.08 wide
and 0.20 to 0.32 long. Draw calls are 185. Triangles are 175389. Close-ups
show blades as strokes. Shot `03` and shot `22` both show thin blade
strokes across the ground. The boot frame still reads as flat green at play
distance. Blades are not visible at that distance. The criterion as written
asked for blades that read as grass at play distance. That half is not met.

### 4. Sway. CONFIRMED, with a caveat.

Wind strength reads 0.6 live. The wind clock advanced from 0.62 to 4.52
over 30 frames. The pinned pair `23-sway-a` and `23-sway-b` were shot with
noon re-pinned before each frame. The whole frame changed 2.15 percent.
The centre ground changed 0.46 percent. Flower heads visibly displace
about 5 to 10 pixels between the two frames. The effect is real and
visible. It is subtle at play distance in a still pair.

### 5. Rock trample. PARTIAL, mechanism confirmed, visual marginal.

The preset bug is fixed. Rock uniforms survive the season call. Live
reads show 24 rocks fed, radius multiplier 1.6, falloff 0.5, flatten 0.85,
bend 0.25. The best meadow rock is at (-119.5, -97.5), scale 2.01, with 16
blades inside its 3.21 m trample radius. Shot `25` shows the rock and its
ring. No flattened or splayed blade reads unambiguously in the still. A
flattened blade is 3 to 5 cm tall among 20 to 32 cm upright blades, so the
still cannot settle it. The fix agent reached the same partial conclusion.

### 6. Bobber afloat. CONFIRMED.

Real flow was used. A debug grant supplied rod materials only. The rod was
crafted through the real craft path. The cast came from the river bank. The
bobber is visible in shot `08` as a red float with a yellow pole and a red
flag ball. The HUD indicator reads "Bobber in the water". The bite landed,
shot `09` shows the BITE banner and the dipped bobber, and the reel caught
one raw fish with stock falling from 8 to 7. Note: the bobber group has no
scene name, so a name-based lookup finds nothing. The visual proof stands
without it.

### 7. Dirt balance. CONFIRMED.

Dirt coverage reads 0.30 live. The boot frame shows dirt patches in the
foreground centre and on the right slope. The meadow dominates. Dirt does
not dominate.

### 8. Night clouds. CONFIRMED.

Live cloud opacity reads 0.184 across 57 puff meshes at midnight. That
matches the claimed value exactly. Sky-band mean brightness is 150.2 by
day and 13.0 at night. Shots `05` and `24` show dim grey clouds against a
black sky. No bright white clouds remain.

### 9. Camera jams on trunks and rocks. NOT OBSERVED JAMMING, weak test.

A six second W walk toward a trunk kept the camera about 6.4 m from the
player with no visible clip. Shot `20` shows the player among trunks with
the camera behind at normal distance. The framing in shot `19` did not put
a trunk on the camera line, so this is not a strong test. The known limit
stands, unproven either way. The verdict does not rest on it.

## Regression

All items passed. Punch with the real E key works. A clean test with no
mouse drags moved wood from 5 to 7 over 3 presses. Gathering works. Stone
and fibre each rose by 2. Leaf and wheat seed were collected. The stone axe
crafted through the real craft path. Chopping advanced the quest to 9 of 10
wood. Fire lit through the real HUD Rub Fire button and shows burning in
shot `11`. A wall placed through the real UI Place button, recorded in
state at grid 0,0,0. Fishing completed end to end. Water collected, and
shots `13` and `14` show ripple rings and cel-shaded water. The skill book
opens on J and the quest log opens on Q. Four quests show Done. Save and
reload return identical inventory, axe and rod flags, and one building.

One gap in the regression evidence: the placed wall is proven by state
only. Its in-world visual was not captured.

## Build and tests, measured by me

Build took 3.35 s. The main chunk is 937.32 kB, over the 500 kB warning.
That is pre-existing. The systems runner passed 299 of 299. The node test
run over the five test files passed 35 of 35 top level tests. The split is
player 1, animals 1, water 7, grass 1, building 25. The fix agent reported
36, which looks like a counting difference, not a failure.

## Performance, SwiftShader software rendering only

A 10 second rAF counter recorded 5 frames, 0.5 FPS. Renderer info reads
185 draw calls, 175389 triangles, 320 points. The limiter is software
rasterization of 175k triangles at 1280x720, not draw calls. The FPS number
is noisy at 5 frames and says nothing about a real GPU. The fix agent
measured 0.33 to 0.40 FPS on the same setup, so my 0.5 is within the noise
of that floor.

## Console errors

None in the runs that completed their write. Run A, Run C3 and Run D all
record empty console and exception lists. Run B was killed before its
write, so its console list was not recorded. No error appeared in its log
output. One error in Run C2 came from my own probe code reading a vec4
array uniform, not from the game.

## Defect list

### D1. Grass still reads flat green at play distance. Minor.

Repro: boot the game and look at the meadow from the spawn view. Shot
`01` shows flat green with dirt patches. Blades appear only in close-ups
such as `03` and `22`. The density numbers landed, but the visual goal in
the brief did not. A further density rise would cost triangles on a
renderer already at 0.5 FPS in SwiftShader, so this is a design trade-off
to decide, not a hidden bug.

### D2. Rock trample still marginal in stills. Minor.

Repro: teleport to the best meadow rock at (-119.5, -97.5) and look down at
its base. Shot `25` shows the rock and its ring with no clearly flattened
blade. The mechanism is verified live, so this needs a visual read by a
human in a live browser or a stronger trample effect, not a code fix to the
uniform path.

### D3. Sway is subtle at play distance in stills. Minor, informational.

Repro: compare shots `23-sway-a` and `23-sway-b`. The centre ground
changed 0.46 percent. Flower heads move a few pixels. The mechanism is
confirmed and the wind value is live, but a screenshot pair understates
it. Live viewing shows it better than stills do.

## What I could not check and why

- Trample flattening from the CPU side. The flattening happens in the
  vertex shader and is not visible in instance matrices.
- The placed wall in the world. State proves it. No screenshot caught it.
- A trunk exactly on the camera line. My framing missed it.
- Real GPU frame rate. Only SwiftShader was available here.
- Winter and summer season mapping. Only the spring to autumn rollover
  was exercised live. The mapping lives in code and was not run.
- Run B console and exception lists. That run was killed before its write.

## Files

- `01-boot.png` through `06-autumn-day.png`. Run A.
- `08-bobber.png` through `18-after-reload.png`. Run B.
- `19-camera-trunk.png` and `20-camera-walk.png`. Run D.
- `21-boot.png`, `22-flower-purple.png`, `23-sway-a.png`,
  `23-sway-b.png`, `24-night-clouds.png`. Run C and Run C2.
- `25-rock-close.png`. Run C3.
- `runA.json`, `runC2-error.json`, `runC3.json`, `runD.json`,
  `pixelsA.json`. Machine-readable logs. Run B has no JSON file because
  it was killed before its write. Its log is at
  `~/workspace/cortiz-recheck/runB.log`.
- Drivers at `~/workspace/cortiz-recheck/`. No game code was touched.
