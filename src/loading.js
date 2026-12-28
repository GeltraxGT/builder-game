// Loading screen. Owns the overlay in index.html: progress bar, status
// line, and the fade out once the scene is ready. Plain DOM, no deps, so
// it works even if a later module fails to load.
const overlay = document.getElementById('loading')
const bar = document.getElementById('loading-bar')
const statusEl = document.getElementById('loading-status')
const titleEl = document.getElementById('loading-title')

let hidden = false

export function setProgress(pct, status) {
  if (hidden) return
  const clamped = Math.max(0, Math.min(100, pct))
  if (bar) bar.style.width = `${clamped}%`
  if (status && statusEl) statusEl.textContent = status
}

export function setStatus(status) {
  if (hidden) return
  if (statusEl) statusEl.textContent = status
}

export function showError(message) {
  if (titleEl) titleEl.textContent = 'Something went wrong'
  if (statusEl) statusEl.textContent = message
  if (overlay) overlay.classList.add('loading-error')
}

export function hideLoading() {
  if (hidden || !overlay) return
  hidden = true
  overlay.classList.add('loading-done')
  // The element stays in the DOM, hidden, so a later showLoading call
  // still finds it. Removing it left no overlay to show again.
}
