// Entry point. Wires every lane into one bootable game: the world, the
// player, the animals, the systems, the building lane, and the UI, all
// around one shared GameState and one event bus.
import * as THREE from '../vendor/three.module.js'
import { createGameState, loadGame } from './core/state.js'
import { emit, on } from './core/events.js'
import { hideLoading, setProgress, setStatus, showError } from './loading.js'
import { createWorld, WATER_LEVEL } from './world/index.js'
import { createPlayer } from './player/index.js'
import { createAnimals } from './animals/index.js'
import { createSystems, enableDebug, debugGrant, GAME_HOURS_PER_SEC } from './systems/index.js'
import { createBuilding } from './building/index.js'
import { createUI } from './ui/index.js'

export const VERSION = '0.1.0'

const SEASONS = ['spring', 'summer', 'autumn', 'winter']
// Forecast is a simple next-weather value, not a simulation. The cycle
// advances one step per day. Survival level 3 unlocks seeing it.
const FORECAST_CYCLE = ['clear', 'cloudy', 'rain']

let renderer = null
let scene = null
let camera = null
let clock = null
let state = null
let systems = null
let world = null
let player = null
let animals = null
let building = null
let ui = null
let running = false
let campfire = null
let torchLight = null

// The systems lane takes a bus object. The core bus is module functions,
// so this adapter is the one bridge between the two shapes.
const bus = {
  emit: (event, payload) => emit(event, payload),
  on: (event, handler) => on(event, handler),
}

const keys = new Set()
let lookDX = 0
let lookDY = 0
let attackQueued = false
let weaponAttackQueued = null
let dragging = false

function seasonForDay(day) {
  return SEASONS[Math.floor((Math.max(1, day) - 1) / 10) % 4]
}

// The bed flag follows the placed pieces. The scan runs on every
// placement and on load, so placing a bed lands the flag at once.
function syncBedFlag() {
  if (!state) return
  state.flags.hasBed = (state.buildings || []).some((p) => {
    const id = (p && (p.pieceId || p.id)) || ''
    const kind = (p && p.kind) || ''
    return /bed/i.test(id) || /bed/i.test(kind)
  })
}

// Roof shelter is computed, never stored blindly. A roof piece in the
// same or an adjacent grid cell shelters the player, so rain warmth
// drain halves under it. Recomputed every tick and on placement.
function syncRoofFlag() {
  if (!state || !player) return
  const pos = player.position
  const px = pos ? pos.x : 0
  const pz = pos ? pos.z : 0
  state.flags.hasRoof = (state.buildings || []).some((p) => {
    const id = (p && p.pieceId) || ''
    const isRoof = id.indexOf('roof') === 0
    if (!isRoof || !p.grid) return false
    return Math.abs(p.grid.x - px) <= 1 && Math.abs(p.grid.z - pz) <= 1
  })
}

// Visible campfire: a stone ring, crossed logs, emissive flame cones,
// and a warm point light, placed at the fire position. One fire only.
function buildCampfireMesh(x, z) {
  if (!scene) return null
  const group = new THREE.Group()
  group.name = 'campfire'
  const y = world ? world.heightAt(x, z) : 0
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x8d8d8d, flatShading: true })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMat)
    stone.position.set(Math.cos(a) * 0.7, 0.12, Math.sin(a) * 0.7)
    stone.castShadow = true
    group.add(stone)
  }
  const logMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b, flatShading: true })
  for (const angle of [0.6, -0.6]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), logMat)
    log.rotation.z = Math.PI / 2
    log.rotation.y = angle
    log.position.set(0, 0.18, 0)
    group.add(log)
  }
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a })
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xffd23f })
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 6), flameMat)
  flame.position.set(0, 0.6, 0)
  group.add(flame)
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.55, 6), flameCoreMat)
  core.position.set(0, 0.5, 0)
  group.add(core)
  const light = new THREE.PointLight(0xff9a2a, 30, 18, 1.8)
  light.position.set(0, 1, 0)
  group.add(light)
  group.position.set(x, y, z)
  scene.add(group)
  return group
}

// Light a fire at the player position. Records the position so warmth
// only reaches 8 metres, and builds the visible campfire mesh.
function placeCampfire() {
  if (!state || !player) return false
  const pos = player.position
  state.flags.hasFire = true
  state.flags.firePos = { x: pos.x, z: pos.z }
  if (campfire && scene) scene.remove(campfire)
  campfire = buildCampfireMesh(pos.x, pos.z)
  return true
}

function updateForecast() {
  if (!state) return
  const survival = state.skills && state.skills.survival
  const level = survival ? survival.level : 1
  if (level >= 3) {
    state.forecast = FORECAST_CYCLE[state.day % FORECAST_CYCLE.length]
  } else {
    state.forecast = null
  }
}

// Autosave. Save is manual only through the Pause menu, so a build
// placed and never saved was lost on reload. The game now saves every
// 2 in-game hours, which covers the day change too, and on every
// placed building piece. The toast is quiet and short.
let lastAutosaveTotalHours = null
function maybeAutosave() {
  if (!state || !systems || typeof systems.save !== 'function') return
  const total = (state.day - 1) * 24 + state.timeOfDay
  if (lastAutosaveTotalHours === null) {
    lastAutosaveTotalHours = total
    return
  }
  if (total - lastAutosaveTotalHours >= 2) {
    lastAutosaveTotalHours = total
    systems.save()
    if (ui) ui.toast('Autosaved.')
  }
}

function onResize() {
  if (!renderer || !camera) return
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
}

function loop() {
  if (!running) return
  requestAnimationFrame(loop)
  // The game clock runs on real elapsed time, capped at 1 second per
  // frame, so a slow frame rate slows rendering, not the game itself.
  // Player, animal, and world motion keep the 0.1 second clamp.
  const rawDt = Math.min(clock.getDelta(), 1)
  const dt = Math.min(rawDt, 0.1)
  if (rawDt <= 0) {
    renderer.render(scene, camera)
    return
  }

  // Advance the clock. One in-game day is 10 real minutes. The world
  // waits while the book is open and while the player is dead, so
  // reading the codex and the death screen never cost survival time.
  const bookOpen = ui ? ui.currentScreen === 'book' : false;
  const dead = Boolean(state.flags && state.flags.dead);
  if (!bookOpen && !dead) {
    state.timeOfDay += rawDt * GAME_HOURS_PER_SEC
    if (state.timeOfDay >= 24) {
      state.timeOfDay -= 24
      state.day += 1
      state.season = seasonForDay(state.day)
      if (world) world.setSeason(state.season)
    }
  }
  maybeAutosave()
  updateForecast()
  syncRoofFlag()

  const input = {
    keys,
    lookDX,
    lookDY,
    attack: attackQueued,
    weaponAttack: weaponAttackQueued,
    uiOpen: ui ? ui.currentScreen !== null : false,
  }
  lookDX = 0
  lookDY = 0
  attackQueued = false
  weaponAttackQueued = null

  if (!dead) player.update(dt, input)
  if (!bookOpen && !dead) animals.update(dt)
  world.setWeather(state.weather)
  world.update(dt, state.timeOfDay / 24, player.position)
  if (world && typeof world.setCanopyFade === 'function' && camera) world.setCanopyFade(camera.position, player.position)
  if (!bookOpen && !dead) systems.survival.tick(rawDt)
  systems.quests.advance()
  building.tick()
  // Torch glow. A carried torch lights a small radius at night.
  if (torchLight && player) {
    const hasTorch = (state.inv.torch || 0) > 0
    torchLight.intensity = hasTorch ? 8 : 0
    torchLight.position.set(player.position.x, player.position.y + 1.6, player.position.z)
  }
  ui.update(dt)

  renderer.render(scene, camera)
}

function createRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  document.getElementById('app').appendChild(renderer.domElement)

  const canvas = renderer.domElement
  canvas.addEventListener('pointerdown', (event) => {
    dragging = true
    canvas.setPointerCapture(event.pointerId)
  })
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return
    lookDX += event.movementX || 0
    lookDY += event.movementY || 0
  })
  canvas.addEventListener('pointerup', (event) => {
    dragging = false
    if (Math.abs(event.movementX || 0) < 4 && Math.abs(event.movementY || 0) < 4) {
      attackQueued = true
    }
  })
  window.addEventListener('keydown', (event) => {
    keys.add(event.code)
    if (event.code === 'KeyE') attackQueued = true
    // F is the weapon key. It attacks with the equipped spear or bow
    // directly, never gathers, so a nearby tree cannot swallow a shot.
    if (event.code === 'KeyF') weaponAttackQueued = state && state.flags && state.flags.hasBow ? 'bow' : 'spear'
  })
  window.addEventListener('keyup', (event) => keys.delete(event.code))
}

export async function boot() {
  try {
    setProgress(10, 'Loading save...')
    const savedState = loadGame()
    state = savedState || createGameState()
    state.season = seasonForDay(state.day)
    emit('state:ready', state)

    setProgress(25, 'Starting systems...')
    systems = createSystems(state, bus)

    setProgress(35, 'Creating renderer...')
    createRenderer()
    window.addEventListener('resize', onResize)

    setProgress(50, 'Building world...')
    scene = new THREE.Scene()
    scene.background = new THREE.Color(0x87ceeb)
    scene.fog = new THREE.Fog(0x87ceeb, 60, 220)
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500)
    camera.position.set(8, 6, 12)
    camera.lookAt(0, 1, 0)
    world = createWorld(scene, state.seed)
    // The grass preset follows the game season from the first frame. The
    // world alone never learns the season otherwise: state.season was set
    // above but nothing propagated it, so the field stayed Spring while
    // the HUD advanced through the year.
    world.setSeason(state.season)

    setProgress(65, 'Waking animals...')
    animals = createAnimals(scene, state, world, { THREE, bus })
    if (systems && systems.hunting && typeof systems.hunting.setHerdChecker === 'function') {
      systems.hunting.setHerdChecker((species) => animals.animals.filter((a) => a.species === species).length)
    }

    setProgress(70, 'Creating player...')
    // A loaded save keeps its saved position. A fresh game spawns at
    // the meadow. A null spawn tells the player to keep state.pos.
    player = createPlayer(scene, state, world, { THREE, camera, bus, animals, systems, spawn: savedState ? null : { x: 0, z: 0 } })

    setProgress(78, 'Raising buildings...')
    building = createBuilding(scene, state, world, THREE, systems)
    syncBedFlag()
    syncRoofFlag()
    // A saved fire comes back with its mesh at its recorded position.
    if (state.flags.hasFire && state.flags.firePos) {
      campfire = buildCampfireMesh(state.flags.firePos.x, state.flags.firePos.z)
    }
    // Torch glow follows the player when a torch is carried.
    torchLight = new THREE.PointLight(0xffa040, 0, 12, 1.8)
    scene.add(torchLight)
    // Crafting a campfire kit places a real campfire at the player.
    on('craft', (payload) => {
      if (payload && payload.recipe === 'campfire-kit' && payload.result && payload.result.placesFire) {
        if (!state.flags.hasFire) {
          placeCampfire()
          systems.skills.award('survival', 'fire')
        }
      }
    })
    const rawPlace = building.place.bind(building)
    building.place = (pieceId, gridPos, options) => {
      const result = rawPlace(pieceId, gridPos, options)
      if (result && result.ok) {
        syncBedFlag()
        // A placed piece autosaves at once, so the build survives a
        // reload even when the player never opens the Pause menu.
        if (systems && typeof systems.save === 'function') systems.save()
      }
      return result
    }

    setProgress(85, 'Building interface...')
    ui = createUI(state, systems, building, player)
    // E butchery reports through the bus. Toast it here, where the
    // UI exists, so a key press gets the same feedback as the button.
    on('butchered-ui', (payload) => {
      if (!ui || !payload) return
      if (payload.ok) {
        const parts = Object.entries(payload.drops || {}).filter(([, q]) => q > 0).map(([id, q]) => `${id} ${q}`).join(', ')
        ui.toast(`Butchered: ${parts || 'nothing'}.`)
      }
    })
    on('butcher-failed', (payload) => {
      if (!ui || !payload) return
      ui.toast(payload.reason === 'carry-full' ? 'Pack is full. Butchery refused.' : 'No carcass in reach.')
    })
    // A gather or water collect refused for a full pack toasts, so the
    // player learns the reason instead of watching E do nothing.
    on('gather-refused', () => {
      if (ui) ui.toast('Pack is full. Drop or spend something first.')
    })
    // Fishing bobber. A small red and white float appears in front of
    // the player on cast, dips when the fish bites, and leaves on the
    // catch, the miss, or the escape, so the bite is visible in the
    // world and not only in a toast.
    let bobber = null
    function placeBobber() {
      removeBobber()
      if (!scene || !player) return
      const pos = player.position
      const bx = pos.x + Math.sin(player.yaw) * 2.5
      const bz = pos.z + Math.cos(player.yaw) * 2.5
      // The float rides the water surface, not the riverbed. heightAt at a
      // river point is the bed, about a metre under WATER_LEVEL, so the old
      // bed + 0.25 put the whole bobber underwater and the near bank lip
      // hid even the pole.
      const by = Math.max((world ? world.heightAt(bx, bz) : 0) + 0.25, WATER_LEVEL + 0.35)
      bobber = new THREE.Group()
      // The float is big and carries a tall bright pole, so it reads
      // from the default fishing camera angle. The old 0.18 m float sat
      // low in a valley dip and the near terrain lip hid it, so the
      // bite frame showed grass and no bobber.
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe33d2e }))
      top.position.y = 0.15
      const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }))
      bottom.position.y = -0.15
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), new THREE.MeshBasicMaterial({ color: 0xffd23d }))
      pole.position.y = 0.85
      const flag = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe33d2e }))
      flag.position.y = 1.6
      bobber.add(top, bottom, pole, flag)
      bobber.position.set(bx, by, bz)
      scene.add(bobber)
    }
    function dipBobber() {
      if (!bobber) return
      bobber.position.y -= 0.3
      bobber.scale.setScalar(1.4)
    }
    function removeBobber() {
      if (!bobber || !scene) return
      scene.remove(bobber)
      bobber = null
    }
    on('fish-cast', () => placeBobber())
    on('fish-bite', () => {
      dipBobber()
      if (ui) ui.toast('A fish is biting! Reel in now!')
    })
    on('fish-caught', () => removeBobber())
    on('fish-missed', () => removeBobber())
    on('fish-escaped', () => removeBobber())

    setProgress(92, 'Starting loop...')
    updateForecast()
    clock = new THREE.Clock()
    running = true
    loop()

    setProgress(100, 'Ready')
    hideLoading()
    emit('game:ready', { version: VERSION, seed: state.seed })
    return true
  } catch (err) {
    console.error(err)
    showError(err && err.message ? err.message : 'The game failed to start.')
    return false
  }
}

// Rub wood until it catches. No lane owned this action, so the wiring
// lives here: it spends one wood, sets the flag the fire quest and the
// campfire recipes check, and awards Survival fire XP through systems.
// Rain puts the fire out before it starts.
function rubFire() {
  if (!state || !systems) return { ok: false, reason: 'game not ready' }
  if (state.weather === 'rain' || state.weather === 'storm') {
    return { ok: false, reason: 'rain puts out the fire' }
  }
  if ((state.inv.wood || 0) < 1) return { ok: false, reason: 'needs 1 wood' }
  systems.inventory.remove('wood', 1)
  placeCampfire()
  systems.skills.award('survival', 'fire')
  emit('fire', { hasFire: true })
  return { ok: true, reason: null }
}

// Timed rub fire for the HUD button. Rubbing takes 3 real seconds
// and fails in rain, at the start and at the end. The instant rubFire
// stays for the debug handle and for tests.
let rubTimer = null
function startRubFire() {
  if (!state || !systems) return { ok: false, reason: 'game not ready' }
  if (state.flags.hasFire) return { ok: false, reason: 'fire already lit' }
  if (state.weather === 'rain' || state.weather === 'storm') {
    return { ok: false, reason: 'rain puts out the fire' }
  }
  if ((state.inv.wood || 0) < 1) return { ok: false, reason: 'needs 1 wood' }
  if (rubTimer) return { ok: false, reason: 'already rubbing' }
  rubTimer = setTimeout(() => {
    rubTimer = null
    if (state.weather === 'rain' || state.weather === 'storm') {
      if (ui) ui.toast('Rain put out the fire.')
      return
    }
    const res = rubFire()
    if (ui) ui.toast(res.ok ? 'Fire lit.' : `Cannot rub fire: ${res.reason || 'unknown reason'}.`)
  }, 3000)
  return { ok: true, reason: 'rubbing' }
}
window.__builderGame = {
  get version() {
    return VERSION
  },
  get state() {
    return state
  },
  get scene() {
    return scene
  },
  get camera() {
    return camera
  },
  get renderer() {
    return renderer
  },
  get running() {
    return running
  },
  get world() {
    return world
  },
  get player() {
    return player
  },
  get animals() {
    return animals
  },
  get systems() {
    return systems
  },
  get building() {
    return building
  },
  get ui() {
    return ui
  },
  save: () => (systems ? systems.save() : false),
  load: () => (systems ? systems.load() : { ok: false, reason: 'game not ready' }),
  eat: (id) => (systems ? systems.survival.eatFood(id) : { ok: false, reason: 'game not ready' }),
  drink: (id) => (systems ? systems.survival.drink(id || 'water') : { ok: false, reason: 'game not ready' }),
  attack: (weapon) => (player ? player.attack(weapon || (state.flags.hasSpear ? 'spear' : 'bow')) : { ok: false, reason: 'game not ready' }),
  butcher: () => (player ? player.butcherCarcass() : { ok: false, reason: 'game not ready' }),
  nearestCarcass: () => (player && typeof player.nearestCarcass === 'function' ? player.nearestCarcass() : null),
  castFishing: () => (player ? player.castFishing() : { ok: false, reason: 'game not ready' }),
  reelFishing: () => (player ? player.reelInFishing() : { ok: false, reason: 'game not ready' }),
  till: () => (player ? player.till(player.position.x, player.position.z) : { ok: false, reason: 'game not ready' }),
  plant: (plotId, seedId) => (player ? player.plant(plotId, seedId) : { ok: false, reason: 'game not ready' }),
  waterPlot: (plotId) => (player ? player.water(plotId) : { ok: false, reason: 'game not ready' }),
  harvest: (plotId) => (player ? player.harvest(plotId) : { ok: false, reason: 'game not ready' }),
  rubFire,
  startRubFire,
  collectWater: () => (player ? player.collectWater() : { ok: false, reason: 'game not ready' }),
  craft: (id) => (systems ? systems.crafting.craft(id) : { ok: false, reason: 'game not ready' }),
  place: (pieceId, x, z) => (building ? building.place(pieceId, { x: x || 0, y: 0, z: z || 0 }) : { ok: false, reason: 'game not ready' }),
  teleport: (x, z) => {
    if (!state || !player) return false
    const pos = state.player.pos
    if (Array.isArray(pos)) {
      pos[0] = x
      pos[2] = z
    } else {
      pos.x = x
      pos.z = z
    }
    player.update(0.1, {})
    return true
  },
  findGatherable: (kind) => {
    if (!world || !player) return null
    const nodes = (world.gatherables || []).filter((n) => !kind || n.kind === kind)
    let best = null
    let bestD = Infinity
    for (const n of nodes) {
      if (player.isNodeDepleted && player.isNodeDepleted(n.id)) continue
      const d = Math.hypot(n.pos.x - player.position.x, n.pos.z - player.position.z)
      if (d < bestD) {
        best = n
        bestD = d
      }
    }
    return best
  },
  enableDebug,
  debugGrant: (stage) => (systems ? debugGrant(state, stage) : { ok: false, reason: 'game not ready' }),
}

boot()
