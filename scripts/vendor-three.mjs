// Copies the Three.js ESM build from node_modules into vendor/ so the game
// boots with no CDN. Re-run after any `three` version bump:
//   npm run vendor-three
// The vendored file keeps its upstream MIT licence header intact.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'node_modules', 'three', 'build', 'three.module.js')
const destDir = join(root, 'vendor')
const dest = join(destDir, 'three.module.js')

mkdirSync(destDir, { recursive: true })
copyFileSync(src, dest)

const pkg = JSON.parse(readFileSync(join(root, 'node_modules', 'three', 'package.json'), 'utf8'))
console.log(`vendored three@${pkg.version} -> vendor/three.module.js`)
