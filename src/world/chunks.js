import { CHUNK_SIZE, CHUNK_COUNT } from './vegetation.js';

// Bounded world with fog, so streaming here is visibility culling of the
// per-chunk grass meshes. A chunk outside render distance is hidden, and a
// chunk the camera approaches is shown again. No geometry is rebuilt.
export const RENDER_DISTANCE_CHUNKS = 3;

export function createChunkManager(grassChunks) {
  let visibleCount = 0;

  function chunkIndexAt(x, z, half) {
    const cx = Math.min(CHUNK_COUNT - 1, Math.max(0, Math.floor((x + half) / CHUNK_SIZE)));
    const cz = Math.min(CHUNK_COUNT - 1, Math.max(0, Math.floor((z + half) / CHUNK_SIZE)));
    return { cx, cz };
  }

  function update(focus) {
    const fx = focus ? focus.x : 0;
    const fz = focus ? focus.z : 0;
    const half = (CHUNK_COUNT * CHUNK_SIZE) / 2;
    const center = chunkIndexAt(fx, fz, half);
    visibleCount = 0;
    for (const mesh of grassChunks) {
      if (!mesh) continue;
      const dx = Math.abs(mesh.userData.chunkX - center.cx);
      const dz = Math.abs(mesh.userData.chunkZ - center.cz);
      mesh.visible = dx <= RENDER_DISTANCE_CHUNKS && dz <= RENDER_DISTANCE_CHUNKS;
      if (mesh.visible) visibleCount++;
    }
    return visibleCount;
  }

  return {
    update,
    get visibleChunks() {
      return visibleCount;
    },
  };
}
