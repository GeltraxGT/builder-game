# Builder-game — PLAN

## Done predicate
A playable Three.js game in `repo/` that boots from a static server with a loading screen, plays the full progression bare hands to mansion in a real browser, saves to localStorage, and passes fresh picky checker agents. No push to GitHub. No deploy.

## Stack
Vite plus Three.js vendored locally in `repo/vendor/three/` (never CDN only). `animejs` via npm. Plain JS modules, no framework. `npm run dev` and `npm run static` (vite preview or a plain static server). Node 24 in this VM.

## Throughput checkpoint (Feature step 3)
- Blocking first steps. PLAN.md plus data shapes below, then the scaffold lane lands `package.json`, `index.html`, `src/main.js`, vendored Three.js, and the loading screen before other lanes wire into `main.js`.
- Independent workstreams. Six lanes own disjoint file trees. No lane edits another lane's files. Shared contracts live in `src/core/` and are owned by the scaffold lane only.
- Shared mutable state. One `GameState` object, one event bus (`src/core/events.js`), one resource registry (`src/core/resources.js`). Lanes read and write state only through those modules. No lane invents a second state store.
- Smallest safe decomposition. Six lanes, then one integration lane, then two fresh checker lanes, then a fix lane, then a re-check. That is the whole program.

## Data shapes (named first, per poteto-mode)
- `GameState`: `{ seed, timeOfDay, day, weather, player: {pos, stamina, hunger, thirst, warmth, health}, inv: {resourceId: qty}, skills: {treeId: {xp, level, unlocked: []}}, quests: {questId: {stage, done}}, buildings: [placedModule], flags: {hasFire, hasAxe, ...} }`.
- `Resource`: `{ id, name, icon, weight, stackMax }`. Ids: `wood`, `stone`, `fibre`, `leaf`, `food`, `water`, `clay`, `iron`, `rope`, `plank`, `thatch`, `glass`.
- `Recipe`: `{ id, name, needs: {resourceId: qty}, needsSkill, unlocks, result, timeSec }`.
- `SkillNode`: `{ id, tree, name, desc, cost, requires: [ids], effect }`. Trees: `gathering`, `crafting`, `building`, `hunting`. Hunting nodes: tracking, stealth, bow, butchery.
- `BuildModule`: `{ id, tier, kind, cost: {}, timeSec, durability, insulation, fireRisk, upkeepPerDay, merits: [], demerits: [] }`. Every build option shows merits and demerits in the UI. No exception.
- `Quest`: `{ id, title, steps: [{text, check(state)}], reward }`.
- `Animal`: `{ id, species, state: idle|wander|flee|chase|graze|alert|attack, pos, hp, tame, temperament: passive|dangerous }`.
- `HuntDrop`: `{ meat, hide, bone }` per species. Meat has raw and cooked forms. Raw meat harms when eaten. Cooked meat restores hunger.
- World: seeded RNG (mulberry32), heightmap function `heightAt(x,z)`, biome from height and moisture, chunk size 32, render distance in chunks.

## Progression table
- Stage 0 bare hands. Punch tree: 1 wood per 3 hits, stamina 5 per hit, slow. Gather fibre from leaf spines and bushes. Pick loose stones.
- Stage 1 stone axe. Recipe: 1 stone plus 2 wood plus 2 fibre. Axe: 3 wood per tree, faster, less stamina.
- Stage 2 fire. Rub wood minigame (hold and alternate, progress bar, fails in rain). Campfire: light, warmth radius, cook food, smoke particles.
- Stage 2b hunting. After fire and basic tools: craft a wooden spear (wood plus stone tip plus rope), then a bow (wood plus fibre string) and arrows. Hunt low-poly animals. Animals wander and graze, flee when approached too fast or after a missed hit, and enter an alert state. Passive species (rabbit, deer, chicken) flee. Dangerous species later (boar, wolf) fight back, risk versus reward. Tracking: footprints and animal signs in the world. Stealth and crouch, stamina cost for chasing. Drops: meat, hide, bone. Cooking meat on the campfire: raw meat harms, cooked meat restores hunger. Hide becomes leather, then better gear and clothing (warmth). Bones become better tools. Hunting feeds hunger, warmth (leather clothing), and crafting. Hunting quest chain in the quest log. Hunting skills in the skill tree (tracking, stealth, bow, butchery). Balance: early hunting is hard with a spear, the bow makes it viable, animals are scarce enough that farming and gathering still matter. Animals are never trivially farmable and never instantly respawn in front of the player.
- Stage 3 shelter. The player builds piece by piece on a grid: foundations, floors, walls, windows, doors, roofs, stairs, pillars and beams, chimney, fence. Each piece costs its own resources, build time, and stamina. New piece materials unlock from skills and resources: stone pieces after quarrying and masonry, slate after a later skill. No house tier is bought. A hut, house, or mansion emerges from what the player assembles.
- Stage 4 iron and clay. Quarry stone field, river clay, later iron node on the hill. Unlocks stone and slate pieces and advanced recipes.
- Skills gate recipes and tiers. XP from actions. Three trees, visible tree UI, skill points.

## Building pieces and tradeoffs (piece by piece, encode as data, show in UI)
House tiers are NOT bought. There is no shop or catalog purchase of a whole hut, house, or mansion. The player places individual pieces. A mansion is a large, well-built house the player assembled piece by piece, not a purchase. Piece materials unlock through skills and resources.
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
- Structural rule: a roof or upper floor piece needs support (wall, pillar, or beam below within one grid cell), else it warns and collapses after a delay. Surface this in the build menu.

## Map and locations
Spawn meadow, forest, river, stone field and quarry, hill with iron, clearing. Minimap plus world map overlay with location names. Seed-based generation, same seed gives the same world. Chunk streaming where feasible, otherwise a bounded world with fog.

## Visual target
Match the user screenshots: bright blue sky, lush wind-swaying grass, grey low-poly boulders, sandy dirt paths, purple and yellow wildflowers, tall trees, timber cottage with terracotta tiled roof, glowing lantern, flower box, log pile. Then a blue-slate cottage with porch, cart, barrel. Then a two-storey house with balcony, red banners, vines. Flat-shaded low-poly, hand-painted feel, warm lantern glow, soft shadows. Reproduce the look in Three.js. Do not copy screenshot pixels as textures.

## Lanes and file ownership
- Lane 0 scaffold and core (pilot). `package.json`, `vite.config.js`, `index.html`, `vendor/`, `src/main.js`, `src/core/`, `src/loading.js`, `README.md`, `ASSETS.md` skeleton. Lands first.
- Lane 1 world. `src/world/`, `src/sky.js` or under world. Terrain, grass, trees, rocks, flowers, paths, river, sky, day-night, weather, fog, chunk streaming.
- Lane 2 player and animals. `src/player/`, `src/animals/`. Third-person controller, stamina, gathering interactions (punch, chop, pick), hunting (spear and bow attacks, crouch/stealth, stamina cost for chasing, meat/hide/bone drops, butchery), animal state machines (wander, graze, flee, alert, chase, attack), tracking signs (footprints). Passive species flee. Dangerous species (boar, wolf) fight back.
- Lane 3 systems. `src/systems/`. Inventory, crafting recipes, skill trees (gathering, crafting, building, hunting), quests (including the hunting quest chain), survival meters, save and load to localStorage, debug fast-forward (labelled, off by default). Hunting recipes: wooden spear, bow, arrows, cooked meat, leather, leather clothing, bone tools.
- Lane 4 building. `src/building/`. Grid snapping, individual pieces (foundation, floor, wall, window, door, roof pieces in thatch/wood/stone/slate, stairs, pillar/beam, chimney, fence, garden bed), per-piece cost/time/stamina, merits and demerits data per piece, structural integrity check. No whole-house purchase flow. Tiers emerge from assembled pieces and unlocked materials.
- Lane 5 UI. `src/ui/`, `src/styles/`. HUD, hotbar, inventory, crafting, build menu, map, quest log, time and weather, loading screen styling, pause, settings, animejs motion inspired by the Sakuga gallery (adapted, not copied). Skill tree presented as an in-game BOOK (codex/journal, key plus HUD button, page-flip animation via animejs, chapters Gathering, Crafting, Building/Survival, Hunting, plus a recipes and bestiary section). The book is the presentation. The flat skill data model underneath stays. The book must be readable and usable in-game without breaking play (pause or safe-open).
- Lane 6 assets and Sculta. `assets/sculta/`, `assets/animals/`, `refs/`, `ASSETS.md`. Sculta tools and props (stone axe head, hammer, anvil, fence, beams), strict WT=ok NM=0, `.sculta` source plus `.glb` plus render. Animal packs: extract the user FBX and ZIP, convert usable animals to GLB, record licence and provenance. Pull the cortiz2894 stylized-components repo as a read-only ref, borrow structure and ideas, credit it, never commit licence-gated source verbatim without checking. Free-licence online assets only, credited in ASSETS.md with source plus licence.
- Lane 7 integration. Wires all lanes into `main.js`, resolves conflicts, runs the full build, fixes boot errors.
- Checkers. Two fresh agents who did not build it. Picky and egoist persona. Play the full progression in a real browser (headless Chromium screenshots, scripted playthrough plus debug fast-forward). File every flaw. Then a fix lane, then re-check until pass or known limits are listed.

## Standing orders (all lanes)
- Read the poteto-mode SKILL.md in full first: `/home/hatch/workspace/custom-skills/local-pstack/skills/poteto-mode/SKILL.md`.
- Work only inside `/home/hatch/workspace/builder-game/repo/`. Commit locally slice by slice. Do NOT push yourself. The coordinator pushes progressively via the GitHub API after verifying each slice. Plain git push never works for GeltraxGT repos.
- Never delete anything from Geltrax69. All new work goes to GeltraxGT/builder-game.
- Never copy screenshot pixels as textures. Never use paid or unclear-licence assets. Never fabricate a licence. Credit every asset in `ASSETS.md`.
- Never call a gate MET without running the check. Report measured numbers with the method, or label the claim inferred or guess.
- Short declarative sentences in reports. No long-dash character anywhere. Every claim carries its evidence or its label in the same sentence.
- If a lane is blocked, return BLOCKED with the exact blocker and what was done, not a silent partial.

## Verification plan
- `npm install`, `npm run build`, `npm run static`, page loads with no console errors.
- Scripted playthrough: punch, gather fibre, pick stone, craft axe, chop, rub fire, build lean-to, hut, house. Each step asserted in the browser.
- Performance: measure FPS and draw calls in headless Chromium over 10 seconds in the meadow and in the forest, report both numbers with the method. Target smooth on a laptop, adaptive resolution drops before framerate dies.
- Live-browser visual check per the live_browser_visual_check skill, with screenshots saved under `verification/`.
- Checkers verify every stage, every merit and demerit shown, every UI screen for overlap and readability, and the save and load round trip.

## Open decisions
- Default world seed: `1337` unless a lane finds a better-looking seed and records why.
- Animal species from the Quaternius pack (cow, sheep, pig, horse, llama, zebra, pug) plus the EverythingLibrary FBX: use what converts cleanly, list what was dropped and why.
