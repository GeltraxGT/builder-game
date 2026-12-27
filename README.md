# Builder Game

A Three.js survival and building game. Bare hands to mansion. The player
punches trees, crafts a stone axe, rubs wood into fire, and builds piece by
piece from walls, floors, roofs, windows, and doors, with grid snapping and
structural integrity. Three skill trees gate recipes and tiers. Every build
option shows its merits and demerits.

## Run it

```sh
npm install
npm run dev     # Vite dev server on http://localhost:5173
npm run static  # production build served on http://localhost:4173
npm run build   # production build into dist/
```

The page shows a loading screen first, then the 3D scene. It never shows a
blank page. Three.js is vendored under `vendor/` and the page boots with no
CDN access.

## Layout

- `index.html` — page shell plus loading overlay.
- `src/main.js` — renderer, scene, loop, and the `window.__builderGame`
  debug handle.
- `src/loading.js` — loading screen progress and error state.
- `src/core/` — shared contracts. One `GameState`, one event bus
  (`events.js`), one resource registry (`resources.js`), one seeded RNG
  (`rng.js`, mulberry32, default seed 1337).
- `src/world/`, `src/player/`, `src/animals/`, `src/systems/`,
  `src/building/`, `src/ui/` — owned by later lanes, wired into `main.js`
  by the integration lane.
- `vendor/three.module.js` — Three.js 0.170.0 ESM build, MIT licence.
  Re-vendor after a version bump with `npm run vendor-three`.
- `assets/` — game assets. Every asset is credited in `ASSETS.md`.

## Save

Progress saves to localStorage under `builder-game-save-v1`. Delete it from
the browser, or call `window.__builderGame` from the console, to start over.

## Status

Scaffold lane only. The scene is a placeholder sky, ground, and cube. The
world, player, animals, systems, building, and UI lanes land next.
