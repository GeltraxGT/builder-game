// Tiny event bus. The single channel lanes use to talk to each other.
// No lane invents a second bus. Events are plain strings, payloads are data.
const listeners = new Map()

export function on(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set())
  listeners.get(event).add(handler)
  return () => off(event, handler)
}

export function once(event, handler) {
  const wrapper = (payload) => {
    off(event, wrapper)
    handler(payload)
  }
  return on(event, wrapper)
}

export function off(event, handler) {
  const set = listeners.get(event)
  if (!set) return
  set.delete(handler)
  if (set.size === 0) listeners.delete(event)
}

export function emit(event, payload) {
  const set = listeners.get(event)
  if (!set) return
  for (const handler of [...set]) handler(payload)
}

export function listenerCount(event) {
  const set = listeners.get(event)
  return set ? set.size : 0
}
