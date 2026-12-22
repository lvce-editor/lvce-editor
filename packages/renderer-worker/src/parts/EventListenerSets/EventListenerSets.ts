import * as RendererProcess from '../RendererProcess/RendererProcess.js'

interface EventListenerSet {
  readonly key: number
  readonly ready: Promise<void>
}

// Keyed by content, so views of the same type share a set, while listeners that depend on
// the instance, the extension or a hot reloaded worker get their own key.
const sets = new Map<string, EventListenerSet>()

let nextKey = 1

const registerSet = async (id: string, key: number, eventListeners: readonly unknown[]): Promise<void> => {
  try {
    await RendererProcess.invoke('Viewlet.registerEventListenerSet', key, eventListeners)
  } catch (error) {
    sets.delete(id)
    throw error
  }
}

/**
 * Sends event listeners to the renderer process once per session. The set is registered when the promise
 * resolves, so commands that refer to it can be batched, reordered or dropped with their view.
 */
export const register = async (eventListeners: readonly unknown[]): Promise<void> => {
  const id = JSON.stringify(eventListeners)
  let set = sets.get(id)
  if (!set) {
    const key = nextKey++
    set = { key, ready: registerSet(id, key, eventListeners) }
    sets.set(id, set)
  }
  await set.ready
}

/**
 * Creates the command that makes a view or its actions root use event listeners that were passed to `register`.
 */
export const getSetCommand = (uid: number, eventListeners: readonly unknown[], ...scrollSpeed: readonly number[]): readonly unknown[] => {
  const set = sets.get(JSON.stringify(eventListeners))
  if (!set) {
    return ['Viewlet.registerEventListeners', uid, eventListeners, ...scrollSpeed]
  }
  return ['Viewlet.setEventListenerSet', uid, set.key, ...scrollSpeed]
}
