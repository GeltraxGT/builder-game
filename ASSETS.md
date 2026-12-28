# ASSETS.md

Every asset in this repo is credited here with its source and licence.
Never add an asset without a line in this file. Never fabricate a licence.
Never use a paid asset or one with an unclear licence.

## Format

Each entry lists the asset path, the source it came from, and the licence
under which it is used. Example:

- `assets/trees/oak.glb` — Source: made in-house with Sculta. Licence: MIT (this repo).

## Vendored code

- `vendor/three.module.js` — Source: Three.js 0.170.0 ESM build from the
  `three` npm package. Licence: MIT. Copyright 2010-2024 Three.js Authors.
  Re-vendor with `npm run vendor-three`.

## Code and libraries

- `animejs` (npm) — animation library used by the UI lane. Licence: MIT.

## 3D models

### Sculta models (made in-house, MIT, this repo)

Every model below has a `.sculta` source, a `.glb` export, and a `.png`
render in its own folder under `assets/sculta/`. All 19 models pass strict
Sculta eval with WT=ok and NM=0. Full eval output is in
`assets/sculta/verification.log`. Rebuild with
`bash assets/sculta/build-sculta.sh`. Sizes are metres in Sculta Z-up space.
Triangle counts are measured from the GLB with three.js GLTFLoader
(three 0.170.0, node script in /tmp, all 21 local GLBs loaded OK).
Lint notes: assemblies that join by overlap carry PART_INTERSECTION warnings
by design, and the stone ring and log pile carry FLOATING_SHELL warnings
because separate stones and logs share one part. Both are intentional.
No model fails strict mode.

| Model | GLB bytes | Triangles | Size (m) | Durability (PLAN.md) |
| --- | --- | --- | --- | --- |
| `assets/sculta/stone-axe-head/` | 1,888 | 12 | 0.22 x 0.05 x 0.26 | part of stone axe, 40 uses |
| `assets/sculta/stone-axe/` | 4,296 | 56 | 0.22 x 0.78 x 0.10 | 40 uses |
| `assets/sculta/hammer/` | 4,268 | 56 | 0.24 x 0.60 x 0.10 | 80 uses |
| `assets/sculta/fence-post/` | 3,504 | 24 | 0.17 x 1.15 x 0.17 | n/a |
| `assets/sculta/fence-rail/` | 1,900 | 12 | 1.80 x 0.12 x 0.08 | n/a |
| `assets/sculta/timber-beam/` | 2,576 | 28 | 2.40 x 0.18 x 0.18 | n/a |
| `assets/sculta/anvil/` | 8,344 | 160 | 0.84 x 0.50 x 0.30 | n/a |
| `assets/sculta/campfire-stone-ring/` | 13,284 | 244 | 1.12 x 0.47 x 1.12 | n/a |
| `assets/sculta/log-pile/` | 13,564 | 342 | 0.56 x 0.59 x 0.90 | n/a |
| `assets/sculta/spear/` | 13,068 | 304 | 0.07 x 1.96 x 0.07 | 20 uses |
| `assets/sculta/bow/` | 5,816 | 56 | 0.05 x 1.47 x 0.36 | 60 uses |
| `assets/sculta/fishing-rod/` | 11,140 | 124 | 0.08 x 2.45 x 0.05 | 30 uses |
| `assets/sculta/stone-pick/` | 9,488 | 296 | 0.59 x 0.65 x 0.10 | 50 uses |
| `assets/sculta/workbench/` | 6,152 | 84 | 1.20 x 0.88 x 0.60 | n/a, Building level 4 |
| `assets/sculta/storage-chest/` | 6,960 | 60 | 0.74 x 0.52 x 0.50 | n/a, Building level 4 |
| `assets/sculta/scarecrow/` | 22,496 | 512 | 1.00 x 1.97 x 0.56 | n/a, Farming level 4 |
| `assets/sculta/footprint/` | 2,648 | 44 | 0.18 x 0.01 x 0.18 | tracking sign |
| `assets/sculta/droppings/` | 17,260 | 528 | 0.16 x 0.06 x 0.08 | tracking sign |
| `assets/sculta/trampled-grass/` | 4,988 | 36 | 0.35 x 0.14 x 0.35 | tracking sign |

Assumptions are written in each `.sculta` file. Sculta is polyhedral, so
organic shapes are lofted approximations. The axe head is a flat wedge with
no haft hole. The anvil horn is a horizontal cone with no hardy hole. The
campfire flame is a solid emissive cone, not simulated fire. The bow limbs
are straight boxes angled back from the grip. The footprint is one flat
disc per step, not a full trail in one mesh.

### Tracking signs (code, MIT, this repo)

- `assets/animals/signs.js` — Source: made in-house. Licence: MIT (this
  repo). A renderer-free registry for hunting tracking signs. It exports
  `createSignRegistry`, `getSignsNear(registry, x, z, radius, nowMs,
  species)`, `freshnessOf`, `SIGN_TYPES`, `SPAWN_AREAS`,
  `spawnAreasForSpecies`, and `speciesForArea`. Signs fade over time:
  footprints 120 s, trampled grass 180 s, droppings 300 s. Spawn areas per
  PLAN.md: forest and clearing hold deer and rabbit, meadow holds chicken,
  hill holds boar and wolf (later). Verified with a node test: near query
  returns 3 signs sorted by distance, freshness is 1 at birth and 0.5 at
  half TTL, expired signs are excluded, prune removes 2 of 4 signs at
  footprint TTL, unknown sign types throw. Lane 2 imports it from
  `src/player/` or `src/animals/` as
  `../../assets/animals/signs.js`.

### Animals from the Quaternius Farm Animal Pack (shipped)

- Source: `Farm_Animals_Animated__by_Quaternius_1_mkgd.zip`, supplied by
  the user. The zip holds OBJ, FBX, and Blend files for cow, sheep, pig,
  horse, llama, zebra, and pug, dated 2018-06-08. No licence file is inside
  the zip (verified by grep for licence, CC0, and creative).
- Licence: the author's current licence page is the Quaternius Asset
  License (QAL) v1.0, last updated 2026-08-28
  (https://quaternius.com/license.html, read 2026-12-28). QAL allows free
  use in personal, educational, and commercial games and other products
  with no credit required. It forbids reselling or redistributing the
  assets themselves as standalone assets. It does not restrict
  distributing a completed product that merely incorporates the assets.
  These GLBs ship here only as part of this game, not as a standalone
  asset pack. Older secondary catalogues record a CC0 badge on the pack
  page (checked 2026-08-25), but the author's own licence page now shows
  QAL v1.0, and QAL section 7 says the version in effect when the assets
  were obtained governs. This copy was obtained 2026-12-27, after the
  QAL update, so QAL v1.0 is recorded as the governing licence. Credit is
  given anyway: Farm Animal Pack by Quaternius.
- Conversion: OBJ to GLB with trimesh 5.2.6 in a venv
  (`/tmp/convert_animals.py`). The OBJ files are static poses. Animation
  clips (Walk, WalkSlow, Run, Idle, Jump, Death) exist only in the FBX
  files and were not converted. No Blender was installed in the VM, so
  the FBX rig was not converted. The player lane must animate these by
  procedural motion or re-export the FBX with a rig.
- Scale warning, measured: the models arrive oversized and in a stretched
  mid-stride pose. Measured GLB bounds (X x Y x Z, Y up) and the uniform
  scale the player lane should apply to reach the target length are:
  cow 2.27 x 5.15 x 9.17 m, scale 0.24 to 2.2 m; sheep 2.23 x 4.36 x 5.92 m,
  scale 0.20 to 1.2 m; pig 3.30 x 4.58 x 9.77 m, scale 0.13 to 1.3 m;
  horse 2.56 x 6.91 x 9.24 m, scale 0.24 to 2.2 m; llama 1.57 x 5.86 x
  4.91 m, scale 0.31 to 1.8 m; zebra 2.56 x 7.07 x 9.23 m, scale 0.24 to
  2.2 m; pug 1.45 x 2.65 x 3.50 m, scale 0.20 to 0.7 m. All 7 GLBs load in
  three.js GLTFLoader with no errors.

| Animal | File | GLB bytes | Triangles |
| --- | --- | --- | --- |
| Cow | `assets/animals/cow.glb` | 52,012 | 796 |
| Sheep | `assets/animals/sheep.glb` | 39,648 | 612 |
| Pig | `assets/animals/pig.glb` | 36,760 | 562 |
| Horse | `assets/animals/horse.glb` | 44,600 | 690 |
| Llama | `assets/animals/llama.glb` | 43,680 | 662 |
| Zebra | `assets/animals/zebra.glb` | 84,452 | 1,354 |
| Pug | `assets/animals/pug.glb` | 40,664 | 644 |

### Huntable animals from mint.gg (identified, NOT shipped)

Mint.gg lists its low-poly animal collection as CC0 1.0 Universal, free
for commercial use, with direct GLB downloads and no account
(https://mint.gg/free-3d-models/collection/animals/low-poly, read
2026-12-28). The models below were identified there and downloaded to
/tmp/mint only. They were NOT copied into this repo and NOT loaded, because
a runtime execution-risk check flagged the downloaded files and requires
the user to approve importing them before they are processed. The parent
agent must confirm before these files are moved into `assets/animals/`.
Download URLs follow the pattern
`https://mint.gg/free-3d-models/download/<slug>.glb`.

| Species | Slug | Triangles | File size | Status |
| --- | --- | --- | --- | --- |
| Rabbit | low-poly-rabbit | 19,674 | 1,237,864 bytes | in /tmp/mint, not shipped |
| Chicken | low-poly-chicken | 18,770 | 1,416,948 bytes | in /tmp/mint, not shipped |
| Deer | low-poly-deer | 19,778 | 1,284,720 bytes | in /tmp/mint, not shipped |
| Wolf | low-poly-wolf | 19,674 | 1,233,912 bytes | in /tmp/mint, not shipped |
| Deer (light) | low-poly-deer-doe | 2,096 | 175,048 bytes | in /tmp/mint, not shipped |
| Gray wolf (light) | low-poly-gray-wolf | 1,962 | 112,164 bytes | in /tmp/mint, not shipped |

Notes: the rabbit page states its delivered bounds are 0.775 x 1.9 x
1.82 m, so the game must scale it down (about 0.26 for a 0.5 m rabbit).
The 19k-triangle versions are heavy for a game; the light deer-doe and
gray-wolf versions (about 2,000 triangles) are the better picks. All mint
models are static meshes with no rig and no animation. Licence per model
page: CC0 1.0 Universal, no attribution required.

### Missing huntable species

- Boar: no boar model appears anywhere on the mint.gg low-poly animal
  collection page (68 free models plus the true-low-poly list, read
  2026-12-28). Recorded as missing. The player lane keeps the procedural
  mesh fallback for boar.
- EverythingLibrary boar, deer, rabbit, chicken, and wolf: the supplied
  FBX `EverythingLibrary_Animals_001_0_62nf.fbx` does contain groups named
  Rabbit, Hare, Deer, Chicken, Boar, GrayWolf, and ArcticWolf (189 groups
  listed with three.js FBXLoader, 428 nodes, no animations). Nothing from
  this file is shipped. No licence was found in the file (only the export
  path `E:\_EverythingLibrary\EXPORTS\EverythingLibrary_Animals_001.fbx`)
  and no licence file was supplied, and EverythingLibrary is a commercial
  library. Unclear licence means do not ship. Listed here as excluded.

## Textures

No textures yet. Textures are procedural or hand-made. Never copy screenshot
pixels as textures.

## Audio

No audio yet. The assets lane adds entries here as audio lands.

## References (not shipped)

- cortiz2894/stylized-components — read-only reference clone completed
  2026-12-28 into `refs/stylized-components/` (clean clone, no edits).
  Licence: MIT, Copyright (c) 2026 Christian Ortiz (Cortiz). The clone
  itself is kept as a local reference only and is NOT committed into this
  repo, so its source is never shipped with the game. Top level holds
  LICENSE, README.md, src, public, package.json, and a Next.js config.

## Cortiz port (shipped, rewritten into vanilla Three.js)

- Source: https://github.com/cortiz2894/stylized-components, by Christian
  Ortiz (Cortiz), MIT licence. The GrassField and WaterFloor systems were
  read as text only and rewritten into vanilla Three.js by hand; no Cortiz
  file was copied into this repo and no Cortiz code is imported. Credit
  is given in the headers of `src/world/cortiz/grass.js`,
  `src/world/cortiz/water.js`, and `src/world/cortiz/rippleStore.js`.
- GrassField port (`src/world/cortiz/grass.js`, `src/world/vegetation.js`):
  7-vertex tapered blades, quadratic wind with the local-space fix, shared
  groundDirt FBM dirt mask, rock trampling, ring-averaged soft shadows,
  translucency back-light, ground material, procedural-petal cross-billboard
  flowers, one shared uniform bag, Spring and Autumn presets,
  area-weighted seeded placement. Deliberately simplified: no Mars preset,
  no pine/bark materials, no debug views, no texture maps (flowers use a
  procedural petal and instance colour), uTintFloor 0.6 so biome colours
  survive. 350 blades per chunk, 21639 total after the fix round.
- WaterFloor port (`src/world/cortiz/water.js`,
  `src/world/cortiz/rippleStore.js`, `src/world/terrain.js`): Voronoi
  F1 minus SmoothF1 cel ramp, 3-stop colour ramp, fBm distortion, flow,
  8 ripple slots, bank glow, daylight-gated sparkles, night/rain dimming.
  Deliberately simplified: no PDE wave simulation, depth glow is a bank
  approximation not a screen-space depth pass, no seabed.
- mint.gg low-poly animals collection page — reference only, see the
  huntable animals section above. Collection licence: CC0 1.0 Universal.
