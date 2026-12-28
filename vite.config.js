import { defineConfig } from 'vite'
import path from 'node:path'

export default defineConfig({
  base: './',
  resolve: {
    // One Three.js copy. The world lane imports bare 'three', main.js
    // imports the vendored copy. The alias makes both resolve to the
    // vendored module, so no second copy can load at runtime.
    alias: {
      three: path.resolve(__dirname, 'vendor/three.module.js'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
})
