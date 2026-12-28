# Builder-game — PLAN (survival-first rewrite, 2026-12-28 05:24 IST)

## What this game is
A proper slow survival game. The player survives day by day in a new world from nothing. Survival is the game, not a layer on top. Slow by design: resources are scarce, tools break, yields are small early, every upgrade is earned, nothing is instant. Each day should feel like progress, not a checklist sprint. The first hut takes real effort. The first cooked meal matters. The first hunt matters.

## Done predicate
A playable Three.js game in `repo/` that boots from a static server with a loading screen, plays the full slow survival progression bare hands to a self-built home with farm and hunts in a real browser, saves to localStorage, and passes fresh picky checker agents. Pushes go progressively to public GeltraxGT/builder-game via the GitHub API. No deploy.

## Stack
Vite plus Three.js vendored locally in `repo/vendor/three/` (never CDN only). `animejs` via npm. Plain JS modules, no framework. `npm run dev` and `npm run static` (vite preview or a plain static server). Node 24 in this VM.

## Throughput checkpoint (Feature step 3)
- Blocking first steps. PLAN.md plus data shapes below, then the scaffold lane lands `package.json`, `index.html`, `src/main.js`, vendored Three.js, and the loading screen before other lanes wire into `main.js`.
- Independent workstreams. Lanes own disjoint file trees. No lane edits another lane's files. Shared contracts live in `src/core/` and are owned by the scaffold lane only.
- Shared mutable state. One `GameState` object, one event bus (`src/core/events.js`), one resource registry (`src/core/resources.js`). Lanes read and write state only through those modules. No lane invents a second state store. Known open conflict: `src/systems/` built its own registry and save format while core landed with different stack limits and weights. The integration lane reconciles the two into one canonical home.
- Smallest safe decomposition. Lanes, then one integration lane, then two fresh checker lanes, then a fix lane, then a re-check. That is the whole program.

## Data shapes (named first, per poteto-mode)
- `GameState`: `{ seed, timeOfDay, day, season, weather, player: {pos, stamina, hunger, thirst, warmth, health, sleep}, inv: {resourceId: qty}, tools: {toolId: {durability}}, skills: {treeId: {xp, level}}, quests: {questId: {stage, done}}, buildings: [placedPiece], farm: [plot], flags: {hasFire, hasAxe, ...} }`.
- `Resource`: `{ id, name, icon, weight, stackMax, perishable, spoilDays }`. Ids: `wood`, `stone`, `fibre`, `leaf`, `food`, `water`, `clay`, `iron`, `rope`, `plank`, `thatch`, `glass`, `meat_raw`, `meat_cooked`, `hide`, `leather`, `bone`, `seed_wheat`, `seed_berry`, `crop_wheat`, `crop_berry`, `fish_raw`, `fish_cooked`, `herb`, `charcoal`.
- `Recipe`: `{ id, name, needs: {resourceId: qty}, needsSkill: {tree, level}, needsTool, result, timeSec }`.
- `SkillNode`: `{ id, tree, name, desc, levelRequired, effect }`. Unlocks come from tree level, not generic points.
- `SkillTree`: `{ id, name, desc, xp, level, xpToNext(level) }`. XP is earned only by doing that tree's actions.
- `Tool`: `{ id, name, durabilityMax, durability, repairCost }`. Tools break at 0 durability and must be repaired or remade.
- `BuildPiece`: `{ id, kind, material, cost: {}, timeSec, staminaCost, durability, insulation, fireRisk, upkeepPerDay, merits: [], demerits: [], requires: {tree, level} }`. Houses are built piece by piece. No whole-house purchase exists.
- `Quest`: `{ id, title, steps: [{text, check(state)}], reward }`.
- `Animal`: `{ id, species, state: idle|wander|flee|chase|graze|alert|attack, pos, hp, tame, temperament: passive|dangerous }`.
- `FarmPlot`: `{ id, pos, crop, growth, watered, tilled }`.
- World: seeded RNG (mulberry32), heightmap function `heightAt(x,z)`, biome from height and moisture, chunk size 32, render distance in chunks.

## Survival meters and rates
All rates are per in-game hour unless stated. One in-game day is 10 real minutes by default.
- Hunger: 100 max. Drains 4 per hour (40 per day). At 0, health drains 5 per hour. Eating cooked meat restores 35. Eating berries restores 8. Eating raw meat restores 5 and costs 10 health.
- Thirst: 100 max. Drains 5 per hour (50 per day). At 0, health drains 8 per hour. Drinking water restores 30. Boiled water restores 30 with no sickness risk. River water raw restores 25 with a 20 percent sickness chance (health minus 5 over an hour).
- Warmth: 100 max. Drains 2 per hour in daylight, 6 per hour at night, 10 per hour in rain or cold. Near a campfire it rises 15 per hour. Leather clothing slows the drain by half. At 0, health drains 5 per hour.
- Health: 100 max. Regens 3 per hour when hunger and thirst are both above 50. Drains as above when a meter is at 0. Wolf and boar hits deal 10 to 20 damage.
- Stamina: 100 max. Sprint drains 10 per second. Punching drains 5 per hit. Chopping drains 8 per hit. Chasing drains 12 per second. Regens 8 per second while walking or idle. At 0 the player cannot sprint, chop, or attack until it rises above 20.
- Sleep: 100 max. Drains 4 per hour awake (40 per day). Sleeping in a bed restores 80 over a night. Sleeping rough on the ground restores 30 and risks a cold penalty (warmth minus 20 on waking). At 0, stamina regen halves and gathering yields drop by half.
- Shelter: no shelter at night in rain doubles warmth drain. A roof overhead (any roof piece above the player) halves rain warmth drain.

## XP curves per tree (numbers, not vague)
XP is earned only by doing that tree's actions. No generic skill points exist. Level thresholds are cumulative XP: level 1 at 0, level 2 at 50, level 3 at 150, level 4 at 300, level 5 at 500, level 6 at 750, level 7 at 1050, level 8 at 1400, level 9 at 1800, level 10 at 2250. The XP gain per action is small by design. A level-up shows a clear unlock and a small celebration in the UI and the book.
- Gathering: 2 XP per fibre gathered, 2 XP per berry picked, 3 XP per herb picked, 1 XP per stone picked.
- Woodcutting: 3 XP per punch harvest, 5 XP per axe chop, 2 XP per log split.
- Mining: 3 XP per stone mined, 5 XP per clay dug, 8 XP per iron ore mined.
- Crafting: 5 XP per recipe crafted, 10 XP per tool crafted.
- Building: 5 XP per piece placed, 3 XP per piece repaired, 2 XP per piece upgraded.
- Hunting: 5 XP per track found, 10 XP per hit landed, 25 XP per kill, 5 XP per trap set.
- Butchering: 5 XP per animal skinned, 3 XP per meat harvested, 5 XP per hide tanned.
- Cooking: 3 XP per item cooked, 5 XP per new recipe discovered, 2 XP per water boiled.
- Farming: 3 XP per plot tilled, 2 XP per seed planted, 2 XP per plot watered, 8 XP per crop harvested.
- Fishing: 3 XP per cast, 10 XP per fish caught, 2 XP per bait made.
- Survival: 3 XP per fire started, 2 XP per hour sheltered in bad weather, 5 XP per first aid use, 3 XP per water purified.
- Example pace: reaching Woodcutting level 2 takes 10 axe chops. Reaching level 3 takes 30 chops total. The stone axe needs Woodcutting level 1 and Crafting level 1. This is slow on purpose.

## Skill trees (each tree has its own XP bar, level, and level-up unlock)
- Building. Level 1: wood wall, wood floor, thatch roof, fence. Level 2: wood door, window, stairs. Level 3: stone wall, stone floor, chimney (needs Mining 2). Level 4: slate roof, storage chest, workbench. Level 5: fortifications (spike wall, reinforced door), greenhouse pieces. Level 6 plus: large rooms, stone stairs, advanced storage.
- Hunting. Level 1: spear, tracking signs visible. Level 2: bow, arrows. Level 3: traps (snare), better aim (less sway). Level 4: animal knowledge (bestiary entries show habits). Level 5: hunting blind, quieter movement. Level 6 plus: master tracking (signs show direction and age).
- Survival. Level 1: campfire, torch. Level 2: bed, water purification (boil). Level 3: campfire upgrade (stone ring, longer burn), weather sense (forecast shown). Level 4: first aid (bandage), medicine (herb remedy). Level 5: insulated shelter bonus, cold resistance.
- Butchering. Level 1: skin and gut (meat plus hide plus bone, 50 percent yield). Level 2: more yield (75 percent), less waste. Level 3: leather working. Level 4: bone tools. Level 5: full yield, rare drops (trophy, sinew rope).
- Farming. Level 1: till soil, plant berries. Level 2: wheat, watering can. Level 3: compost, faster growth. Level 4: irrigation, scarecrow. Level 5: greenhouse pieces, new crops (pumpkin, herbs).
- Gathering. Level 1: fibre, berries, stones. Level 2: herbs, mushrooms. Level 3: rare plants, better yields. Level 4: beekeeping basics. Level 5: expert foraging (finds more per node).
- Crafting. Level 1: rope, plank, stone axe. Level 2: workbench recipes, hammer. Level 3: leather gear, bone tools. Level 4: iron tools (needs Mining 3). Level 5: advanced gear, repair kits.
- Cooking. Level 1: cook meat and fish on fire. Level 2: stew, bread (needs Farming 2). Level 3: preserved food (smoked meat, keeps longer). Level 4: hearty meals (bigger hunger restore). Level 5: feasts (buffs stamina regen).
- Fishing. Level 1: fishing rod (wood plus fibre), bait. Level 2: better catch rate. Level 3: fish trap. Level 4: rare fish. Level 5: net fishing.
- Woodcutting. Level 1: punch wood (slow, 1 wood per 3 hits). Level 2: stone axe (3 wood per tree). Level 3: iron axe (5 wood per tree). Level 4: faster chopping, less stamina. Level 5: rare wood types.
- Mining. Level 1: pick loose stones. Level 2: stone pick, quarry stone. Level 3: clay digging, iron ore. Level 4: better ore yield. Level 5: deep mining, gems (late).
- Each tree keeps its own XP bar and level. A level-up shows what the next level unlocks in the book and the HUD.

## Tool durability
Every tool has durability. Stone axe: 40 uses. Wooden spear: 20 uses. Bow: 60 uses. Stone pick: 50 uses. Fishing rod: 30 uses. Hammer: 80 uses. Each use costs 1 durability. At 0 the tool breaks and must be repaired (repair costs half the craft cost and needs Crafting level 1) or remade. Broken tools cannot be used. Durability is shown on the tool in the hotbar and inventory.

## Resource scarcity rules
- Trees regrow slowly: a chopped tree takes 3 in-game days to regrow. Stumps remain.
- Loose stones do not respawn in the same spot. New stones appear in the quarry area each morning, limited to 5 per day.
- Berries regrow after 2 days. Herbs regrow after 3 days.
- Animals are scarce. Each species has a population cap per region (deer 4, rabbit 6, chicken 5, boar 2, wolf 2). Kills reduce the population. New animals arrive after 2 to 4 days, never instantly, never in front of the player (minimum 60 metres away, out of sight).
- Fish stocks: 8 fish per river stretch, 1 returns per day.
- Water: the river is unlimited but raw river water carries sickness risk until Survival level 2 (boiling).
- Food spoils: raw meat spoils in 2 days, cooked meat in 4 days, berries in 3 days. Smoked meat (Cooking level 3) keeps 10 days.
- Nothing is instant: crafting takes seconds, building a piece takes seconds plus stamina, cooking takes time on the fire, crops take days to grow.

## Progression table (slow and staged)
- Day 1 bare hands. Punch trees for wood (1 wood per 3 hits, stamina 5 per hit). Gather fibre from leaf spines and bushes. Pick loose stones. Find water. First real goals: shelter and fire.
- Day 1 to 2 fire. Rub wood to discover fire (minigame, fails in rain). Campfire gives light, warmth, and cooking. Survival level 1.
- Day 2 to 3 tools. Craft a stone axe (1 stone, 2 wood, 2 fibre; needs Crafting 1, Woodcutting 1). The axe unlocks real chopping (3 wood per tree). Craft rope and planks.
- Day 3 to 5 first shelter. Build piece by piece: foundation, floor, wood walls, thatch roof, door. Each piece costs its own resources, build time, and stamina. Thatch is cheap and fast but flammable and leaks in rain. Wood walls are warm but burn and rot.
- Day 4 to 6 hunting. Craft a wooden spear (wood plus stone tip plus rope). Track animals by footprints. Hunt rabbit and deer. Butcher for meat, hide, bone. Cook meat on the fire. Raw meat harms. Hide becomes leather. Bones become tools.
- Day 5 to 8 bow and fishing. Craft a bow (wood plus fibre string) and arrows (needs Hunting 2). Craft a fishing rod (needs Fishing 1). Bow makes hunting viable. Fishing adds a steady food source.
- Day 7 to 12 farming. Till soil, plant berries, then wheat (needs Farming 1 to 2). Water plots. Harvest after days of growth. Compost speeds growth.
- Day 10 plus stone and iron. Quarry stone (needs Mining 2). Stone walls are durable and fireproof but slow, expensive, and cold without insulation. Dig clay, mine iron (needs Mining 3). Iron tools need Crafting 4.
- Day 14 plus a real home. Stone pieces, slate roof (needs Building 4), chimney, stairs, upper floor, storage, workbench. A large house emerges piece by piece. A mansion is a large, well-built house the player assembled, not a purchase.
- Ongoing. Seasons change. Winter is colder and harsher (warmth drain up, crops do not grow). The player prepares food stores, firewood, and warm clothing. Survival is day by day.

## Building pieces and tradeoffs (piece by piece, encode as data, show in UI)
House tiers are NOT bought. There is no shop or catalog purchase of a whole hut, house, or mansion. The player places individual pieces. A mansion is a large, well-built house the player assembled piece by piece, not a purchase. Piece materials unlock through tree levels.
- Foundation piece: stable base, needed on slopes. Demerit: costs stone and time.
- Floor piece: walkable, keeps out damp. Demerit: wood floors rot in rain without a roof.
- Thatch roof piece: cheap, fast. Demerit: flammable, leaks in rain.
- Wood wall piece: warm, cheap. Demerit: burns, rots, low durability.
- Stone wall piece: durable, fireproof. Demerit: slow, expensive, cold without insulation.
- Slate roof piece: durable, weatherproof. Demerit: heavy, needs strong supports, late unlock.
- Large window piece: bright interior, prestige. Demerit: costly glass, cold at night, fragile.
- Door piece: access and security. Demerit: wood doors burn, stone doors are slow and heavy.
- Stairs piece: reach upper floors. Demerit: costs wood and space.
- Pillar and beam pieces: structural support. Demerit: costs wood or stone, takes floor space.
- Chimney piece: vents campfire smoke, warmth. Demerit: costs stone and clay, needs a fire below.
- Fence piece: keeps animals out, marks land. Demerit: wood fences rot and burn.
- Storage chest: stores resources. Demerit: costs wood and iron, can be raided by animals if outside.
- Workbench: unlocks advanced crafting. Demerit: costs wood and stone, needs shelter.
- Structural rule: a roof or upper floor piece needs support (wall, pillar, or beam below within one grid cell), else it warns and collapses after a delay. Surface this in the build menu.

## Hunting (core progression, after fire and basic tools)
- Craft a wooden spear first (wood plus stone tip plus rope), then a bow (wood plus fibre string) and arrows.
- Animals wander and graze, flee when approached too fast or after a missed hit, and enter an alert state. Passive species (rabbit, deer, chicken) flee. Dangerous species later (boar, wolf) fight back, risk versus reward.
- Tracking: footprints and animal signs in the world. Stealth and crouch, stamina cost for chasing.
- Drops: meat, hide, bone. Cooking meat on the campfire: raw meat harms, cooked meat restores hunger. Hide becomes leather, then better gear and clothing (warmth). Bones become better tools.
- Hunting feeds hunger, warmth (leather clothing), and crafting. Hunting quest chain in the quest log. Hunting skills in the skill tree (tracking, stealth, bow, butchery).
- Balance: early hunting is hard with a spear, the bow makes it viable, animals are scarce enough that farming and gathering still matter. Animals are never trivially farmable and never instantly respawn in front of the player.

## Farming and fishing
- Farming: till soil plots near water or in cleared land, plant seeds, water daily, harvest after growth days (berries 2 days, wheat 4 days, pumpkin 6 days). Compost speeds growth by 1 day. Scarecrow reduces crop loss to animals. Greenhouse pieces allow winter growing at Building 5 and Farming 5.
- Fishing: river spots with visible fish. Cast, wait, catch. Fish cook on the fire. Fish traps (Fishing 3) catch passively overnight.

## Seasons and weather
- Seasons: spring, summer, autumn, winter, 10 days each by default. Winter: warmth drain doubled, crops do not grow outdoors, animals scarcer, snow visual. Weather: clear, cloudy, rain, storm. Rain puts out unprotected fires, leaks through thatch, and raises warmth drain. A forecast appears at Survival level 3.

## Cortiz grass port (grass lane, 2026-12-28)
The grass uses the Cortiz GrassField system, ported to vanilla Three.js in `src/world/cortiz/grass.js` and wired through `src/world/vegetation.js` and `src/world/terrain.js`. Ported: 7-vertex tapered blade strip, quadratic wind with the local-space fix, shared groundDirt FBM dirt mask for ground, blades, and flowers, rock trampling from the 24 largest rocks, ring-averaged soft shadows, translucency back-light, ground material on the terrain mesh, procedural-petal cross-billboard flowers with a matching depth material, one shared uniform bag, Spring and Autumn presets with reset-then-apply, area-weighted seeded placement over the terrain mesh triangles, per-chunk InstancedMesh grassChunks kept for the chunk manager. Deliberately simplified, recorded honestly: no Mars preset, no pine/bark materials, no debug/breakdown views, no Leva, no texture maps (flowers use a procedural petal shape and instance colour), uTintFloor 0.6 so biome vertex colours survive, near-path blades are CPU-shortened stubble. Fix round after the first checker: flowers were grey because Three r170 emits USE_INSTANCING_COLOR only in the vertex prefix, so the fragment now guards on USE_COLOR; grass density raised to 350 per chunk (21639 total) with wider/longer blades; Spring dirt coverage lowered to 0.30; wind strength raised to 0.6 and applyGrassPreset no longer resets uTime; presets no longer wipe the rock uniforms; season is wired through main.js to world.setSeason on boot and day rollover; bobber rides above the water; night clouds dim. Known limits from the re-check: grass still reads flat green at play distance (blades read only in close-ups), rock trample stays marginal in stills, sway is real but subtle at play distance.

## Cortiz water port (water lane, 2026-12-28)
The river uses the Cortiz WaterFloor cel shader, ported to vanilla Three.js in `src/world/cortiz/water.js` with a plain JS ripple store in `src/world/cortiz/rippleStore.js`. Ported: Voronoi F1 minus SmoothF1 cel ramp with the 3-stop colour ramp, fBm noise distortion, flow, 8 ripple slots with rings, distance fade. Added for the game: a bank glow, procedural star sparkles gated by daylight, and day-night plus rain dimming through a daylight uniform fed by sky daylight times weather dim. The river ribbon geometry, mesh name `riverWater`, water level, and walkable crossing are unchanged, and fishing and water collection are untouched. The bobber sits above the water because the surface Y never moves.
Deliberately simplified, recorded honestly: the WaterWaveSimulation PDE ping-pong pass was NOT ported, only the cel plus ripple plus bank-glow plus sparkle core. The depth-intersection glow is an approximation from the ribbon's own cross-river coordinate, not Cortiz's screen-space depth pass, so it glows at the banks only and not where an object intersects the water. No SeabedFloor was ported. A cheap vertex wave exists as `uWaveAmp` but defaults to 0, off, so it cannot move the bobber. Entering the river emits a ripple through `emitRipple`, throttled to one per 0.8 s. Two defects found live during the port and fixed in this lane: the ribbon winding faces down, so the material is DoubleSide (with FrontSide the river is culled from above, which the old standard-material river suffered from too), and the tuned Leva defaults from Cortiz `utils/controls.ts` are used instead of the `index.tsx` fallback block, whose near-binary ramp turned the whole river white.

## Map and locations
Spawn meadow, forest, river with fishing spots, stone field and quarry, hill with iron, clearing, tillable soil near the river, berry bushes, herb patches. Minimap plus world map overlay with location names. Seed-based generation, same seed gives the same world. Chunk streaming where feasible, otherwise a bounded world with fog.

## Visual target
Match the user screenshots: bright blue sky, lush wind-swaying grass, grey low-poly boulders, sandy dirt paths, purple and yellow wildflowers, tall trees, timber cottage with terracotta tiled roof, glowing lantern, flower box, log pile. Then a blue-slate cottage with porch, cart, barrel. Then a two-storey house with balcony, red banners, vines. Flat-shaded low-poly, hand-painted feel, warm lantern glow, soft shadows. Reproduce the look in Three.js. Do not copy screenshot pixels as textures.

## Skill book (presentation of the skill system)
The skill tree is an in-game BOOK, a codex or journal the player opens with a key plus a HUD button. Page-flip animation via animejs, Sakuga-style. Each tree is a chapter: Building, Hunting, Survival, Butchering, Farming, Gathering, Crafting, Cooking, Fishing, Woodcutting, Mining. Each chapter page shows the tree level, the XP bar with XP to the next level, skills learned, and what the next level unlocks. A level-up shows a small celebration in the book and HUD. The book also holds a recipes section and a bestiary section (animals hunted, habits, drops). The book must be readable, beautiful, and usable in-game without breaking play (pause or safe-open). The flat skill data model underneath stays. The book is the presentation.

## Lanes and file ownership
- Lane 0 scaffold and core (pilot, DONE, pushed). `package.json`, `vite.config.js`, `index.html`, `vendor/`, `src/main.js`, `src/core/`, `src/loading.js`, `README.md`, `ASSETS.md` skeleton.
- Lane 1 world. `src/world/`. Terrain, grass, trees, rocks, flowers, paths, river with fishing spots, tillable soil zones, sky, day-night, weather, seasons, fog, chunk streaming, tracking signs.
- Lane 2 player and animals. `src/player/`, `src/animals/`. Third-person controller, stamina, gathering interactions (punch, chop, pick), hunting (spear and bow attacks, crouch and stealth, stamina cost for chasing, meat, hide, bone drops, butchery), animal state machines (wander, graze, flee, alert, chase, attack), tracking signs, fishing action, farming actions (till, plant, water, harvest).
- Lane 3 systems. `src/systems/`. Inventory, crafting recipes, skill trees (all eleven trees, XP by doing, per-tree levels), quests (including the hunting quest chain and survival quest chain), survival meters (hunger, thirst, warmth, health, stamina, sleep), tool durability, save and load to localStorage, debug fast-forward (labelled, off by default).
- Lane 4 building. `src/building/`. Grid snapping, individual pieces (foundation, floor, wall, window, door, roof pieces in thatch, wood, stone, slate, stairs, pillar, beam, chimney, fence, storage chest, workbench, garden bed, greenhouse pieces), per-piece cost, time, stamina, merits and demerits data per piece, structural integrity check, repair and upgrade. No whole-house purchase flow.
- Lane 5 UI. `src/ui/`, `src/styles/`. HUD (all six meters, hotbar with durability, time, day, season, weather), inventory, crafting, build menu (piece picker), map, quest log, loading screen styling, pause, settings, animejs motion inspired by the Sakuga gallery (adapted, not copied). Skill book as above.
- Lane 6 assets and Sculta. `assets/sculta/`, `assets/animals/`, `refs/`, `ASSETS.md`. Sculta tools and props (stone axe head, hammer, anvil, fence, beams, spear, bow), strict WT=ok NM=0, `.sculta` source plus `.glb` plus render. Animal packs: extract the user FBX and ZIP, convert usable animals to GLB, record licence and provenance. Huntable species needed: rabbit, deer, chicken, boar, wolf. Pull the cortiz2894 stylized-components repo as a read-only ref, borrow structure and ideas, credit it, never commit licence-gated source verbatim without checking. Free-licence online assets only, credited in ASSETS.md with source plus licence.
- Lane 7 integration. Wires all lanes into `main.js`, resolves conflicts, reconciles core versus systems registries into one canonical home, runs the full build, fixes boot errors.
- Checkers. Two fresh agents who did not build it. Picky and egoist persona. Play the full progression in a real browser (headless Chromium screenshots, scripted playthrough plus debug fast-forward). File every flaw. Then a fix lane, then re-check until pass or known limits are listed.

## Standing orders (all lanes)
- Read the poteto-mode SKILL.md in full first: `/home/hatch/workspace/custom-skills/local-pstack/skills/poteto-mode/SKILL.md`.
- Work only inside `/home/hatch/workspace/builder-game/repo/`. Commit locally slice by slice. Do NOT push yourself. The coordinator pushes progressively via the GitHub API after verifying each slice. Plain git push never works for GeltraxGT repos. Push helper: `repo/scripts/push-to-github.py "message"`, incremental versus the remote tree, verify remote SHA and tree after each push.
- Never delete anything from Geltrax69. All new work goes to GeltraxGT/builder-game.
- Never copy screenshot pixels as textures. Never use paid or unclear-licence assets. Never fabricate a licence. Credit every asset in `ASSETS.md`.
- Never call a gate MET without running the check. Report measured numbers with the method, or label the claim inferred or guess.
- Short declarative sentences in reports. No long-dash character anywhere. Every claim carries its evidence or its label in the same sentence.
- If a lane is blocked, return BLOCKED with the exact blocker and what was done, not a silent partial.

## Verification plan
- `npm install`, `npm run build`, `npm run static`, page loads with no console errors.
- Scripted playthrough: punch, gather fibre, pick stone, craft axe, chop, rub fire, build first pieces, spear hunt, cook meat, till and plant, sleep, save and load. Each step asserted in the browser.
- Slow pacing check: verify the numbers (first hut needs the stated resources, axe needs the stated XP, animals respect population caps, tools break at the stated durability).
- Performance: measure FPS and draw calls in headless Chromium over 10 seconds in the meadow and in the forest, report both numbers with the method. Target smooth on a laptop, adaptive resolution drops before framerate dies.
- Live-browser visual check per the live_browser_visual_check skill, with screenshots saved under `verification/`.
- Checkers verify every stage, every merit and demerit shown, every UI screen for overlap and readability, the book chapters, and the save and load round trip.

## Push state
- First progressive push landed 2026-12-28: seeded main with README.md at remote commit 1624e39, then pushed 72 changed entries to remote commit 413e3ff58684b73d94cea0633060d83627de5380. Contents: scaffold, core, world, systems, player, animals, Sculta assets, PLAN.md, push script. Verify the remote tree before the next push.
- Open decisions: default world seed 1337 unless a lane finds a better-looking seed and records why. Animal species from the Quaternius pack (cow, sheep, pig, horse, llama, zebra, pug) plus the EverythingLibrary FBX: use what converts cleanly, list what was dropped and why. Hunting species rabbit, deer, chicken, boar, wolf need free models or procedural fallbacks.
