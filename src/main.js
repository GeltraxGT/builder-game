// Entry point. Builds the renderer, the placeholder scene, and the loop.
// Later lanes replace the placeholder ground and cube with the real world
// (src/world), player (src/player), and systems, and wire them in here.
import * as THREE from '../vendor/three.module.js'
import { createGameState, loadGame, saveGame } from './core/state.js'
import { emit } from './core/events.js'
import { hideLoading, setProgress, setStatus, showError } from './loading.js'

export const VERSION = '0.1.0'

let renderer = null
let scene = null
let camera = null
let cube = null
let clock = null
let state = null
let running = false

function buildScene() {
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x87ceeb)
  scene.fog = new THREE.Fog(0x87ceeb, 60, 220)

  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 500)
  camera.position.set(8, 6, 12)
  camera.lookAt(0, 1, 0)

  const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x6a8f4f, 1.1)
  scene.add(hemi)

  const sun = new THREE.DirectionalLight(0xfff2d9, 1.6)
  sun.position.set(20, 30, 10)
  sun.castShadow = true
  scene.add(sun)

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0x6fae4e, flatShading: true }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  ground.name = 'placeholder-ground'
  scene.add(ground)

  cube = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xb4552d, flatShading: true }),
  )
  cube.position.set(0, 0.5, 0)
  cube.castShadow = true
  cube.name = 'placeholder-cube'
  scene.add(cube)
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
  const dt = clock.getDelta()
  if (cube) cube.rotation.y += dt * 0.5
  renderer.render(scene, camera)
}

function createRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  document.getElementById('app').appendChild(renderer.domElement)
}

export async function boot() {
  try {
    setProgress(10, 'Loading save...')
    state = loadGame() || createGameState()
    emit('state:ready', state)

    setProgress(35, 'Creating renderer...')
    createRenderer()
    window.addEventListener('resize', onResize)

    setProgress(60, 'Building scene...')
    buildScene()

    setProgress(85, 'Starting loop...')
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
  save: () => (state ? saveGame(state) : false),
  load: () => loadGame(),
}

boot()
