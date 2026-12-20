import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as Context from '../Context/Context.js'
import * as KeyBindingsState from '../KeyBindingsState/KeyBindingsState.js'

const contexts = Object.create(null)

// Views that were disposed can still report a context afterwards, for example
// from a render that was in flight, so their keys are ignored until the view is
// loaded again.
const disposedUids = new Set()

const getAllKeys = () => {
  const keys = new Set()
  for (const context of Object.values(contexts)) {
    for (const key of Object.keys(context)) {
      keys.add(key)
    }
  }
  return keys
}

const removeKeys = (keys) => {
  for (const key of keys) {
    Context.remove(key)
  }
}

const addAllContexts = () => {
  for (const context of Object.values(contexts)) {
    for (const [key, value] of Object.entries(context)) {
      if (value === true) {
        Context.set(key, true)
      }
    }
  }
}

export const restore = () => {
  addAllContexts()
}

export const handleViewContextChange = (uid, viewId, context) => {
  if (disposedUids.has(uid)) {
    return
  }
  setContext(uid, context)
}

/**
 * Removes the keybinding context of a view when the view is disposed. Its
 * extension does not always clear it, for example when the extension runtime is
 * retired before it disposes the view, and a stale context would make keys run
 * the commands of a view that is gone.
 */
export const handleViewDisposed = (uid) => {
  disposedUids.add(uid)
  setContext(uid, undefined)
}

export const handleViewLoaded = (uid) => {
  disposedUids.delete(uid)
}

const setContext = (uid, context) => {
  const oldKeys = getAllKeys()
  removeKeys(oldKeys)
  if (!context || Object.keys(context).length === 0) {
    delete contexts[uid]
  } else {
    contexts[uid] = context
  }
  addAllContexts()
  KeyBindingsState.update()
}

export const getApplicationIdForContext = (key) => {
  for (const [uid, context] of Object.entries(contexts)) {
    if (context[key] === true) {
      return ApplicationRegistry.getOwner(Number(uid))
    }
  }
  return undefined
}
