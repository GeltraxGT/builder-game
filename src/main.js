// Entry point. Wires every lane into one bootable game: the world, the
// player, the animals, the systems, the building lane, and the UI, all
// around one shared GameState and one event bus.
import * as THREE from '../vendor/three.module.js'
import { createGameState, loadGame } from './core/state.js'
import { emit, on } from './core/events.js'
import { hideLoading, setProgress, setStatus, showError } from './loading.js'
import { createWorld } from './world/index.js'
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
let dragging = false

function seasonForDay(day) {
  return SEASONS[Math.floor((Math.max(1, day) - 1) / 10) % 4]
}

// The building lane has no bed piece yet, so no placement can set this
// flag today. The scan still runs on every placement and on load, so a
// bed piece lands the flag the moment one exists.
function syncBedFlag() {
  if (!state) return
  state.flags.hasBed = (state.buildings || []).some((p) => {
    const id = (p && (p.pieceId || p.id)) || ''
    const kind = (p && p.kind) || ''
    return /bed/i.test(id) || /bed/i.test(kind)
  })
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

function onResize() {
  if (!renderer || !camera) return
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
}

function loop() {
  if (!running) return
  requestAnimationFrame(loop)
  const dt = Math.min(clock.getDelta(), 0.1)
  if (dt <= 0) {
    renderer.render(scene, camera)
    return
  }

  // Advance the clock. One in-game day is 10 real minutes.
  state.timeOfDay += dt * GAME_HOURS_PER_SEC
  if (state.timeOfDay >= 24) {
    state.timeOfDay -= 24
    state.day += 1
    state.season = seasonForDay(state.day)
  }
  updateForecast()

  const input = {
    keys,
    lookDX,
    lookDY,
    attack: attackQueued,
  }
  lookDX = 0
  lookDY = 0
  attackQueued = false

  player.update(dt, input)
  animals.update(dt)
  world.setWeather(state.weather)
  world.update(dt, state.timeOfDay / 24, player.position)
  systems.survival.tick(dt)
  systems.quests.advance()
  building.tick()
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
  })
  window.addEventListener('keyup', (event) => keys.delete(event.code))
}

export async function boot() {
  try {
    setProgress(10, 'Loading save...')
    state = loadGame() || createGameState()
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

    setProgress(65, 'Waking animals...')
    animals = createAnimals(scene, state, world, { THREE, bus })

    setProgress(70, 'Creating player...')
    player = createPlayer(scene, state, world, { THREE, camera, bus, animals })

    setProgress(78, 'Raising buildings...')
    building = createBuilding(scene, state, world, THREE, systems)
    syncBedFlag()
    const rawPlace = building.place.bind(building)
    building.place = (pieceId, gridPos, options) => {
      const result = rawPlace(pieceId, gridPos, options)
      if (result && result.ok) syncBedFlag()
      return result
    }

    setProgress(85, 'Building interface...')
    ui = createUI(state, systems, building)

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
  state.flags.hasFire = true
  systems.skills.award('survival', 'fire')
  emit('fire', { hasFire: true })
  return { ok: true, reason: null }
}

// Debug handle. Lanes and checkers drive the game from the console.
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
  rubFire,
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
