import * as Assert from '../Assert/Assert.ts'
import * as Context from '../Context/Context.js'
import { isEqualUint32Array } from '../IsEqualUint32Array/IsEqualUint32Array.js'
import * as Logger from '../Logger/Logger.js'
import * as RendererConnection from '../RendererConnection/RendererConnection.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'

export const state = {
  keyBindings: [],
  keyBindingSets: Object.create(null),
  keyBindingSetCounts: Object.create(null),
  /**
   * The identifiers known to renderer-process, undefined if they must be sent again
   * @type {Uint32Array | undefined}
   */
  keyBindingIdentifiers: new Uint32Array(),
  /**
   * @type {any}
   */
  matchingKeyBindings: [],
}

export const getKeyBinding = (identifier) => {
  for (const keyBinding of state.matchingKeyBindings) {
    if (keyBinding.key === identifier) {
      return keyBinding
    }
  }
  return undefined
}

const getKey = (keyBinding) => {
  return keyBinding.key
}

const matchesContext = (keyBinding) => {
  if (!keyBinding.when) {
    return true
  }
  return Context.get(keyBinding.when)
}

const getMatchingKeyBindings = (keyBindingSets) => {
  const userKeyBindings = keyBindingSets.user || []
  const extensionKeyBindings = keyBindingSets.extensions || []
  const defaultKeyBindings = Object.entries(keyBindingSets)
    .filter(([id]) => id !== 'user' && id !== 'extensions')
    .map(([, keyBindings]) => keyBindings)
    .reverse()
  return [userKeyBindings, extensionKeyBindings, ...defaultKeyBindings].flat(1).filter(matchesContext)
}

const getAvailableKeyBindings = (keyBindings) => {
  return new Uint32Array(keyBindings.map(getKey))
}

const sendIdentifiers = async (keyBindingIdentifiers) => {
  state.keyBindingIdentifiers = keyBindingIdentifiers
  try {
    await RendererProcess.invoke('KeyBindings.setIdentifiers', keyBindingIdentifiers)
  } catch (error) {
    if (state.keyBindingIdentifiers === keyBindingIdentifiers) {
      state.keyBindingIdentifiers = undefined
    }
    Logger.error(`Failed to update key bindings: ${error}`)
  }
}

export const update = () => {
  const { keyBindingIdentifiers: oldKeyBindingIdentifiers, keyBindingSets } = state
  const matchingKeyBindings = getMatchingKeyBindings(keyBindingSets)
  const keyBindingIdentifiers = getAvailableKeyBindings(matchingKeyBindings)
  state.matchingKeyBindings = matchingKeyBindings
  if (oldKeyBindingIdentifiers && isEqualUint32Array(oldKeyBindingIdentifiers, keyBindingIdentifiers)) {
    return
  }
  void sendIdentifiers(keyBindingIdentifiers)
}

RendererConnection.onDidReplace(() => {
  // nothing was sent yet when the first connection is created
  if (state.keyBindingIdentifiers?.length === 0) {
    return
  }
  state.keyBindingIdentifiers = undefined
  update()
})

export const addKeyBindings = (id, keyBindings) => {
  Assert.string(id)
  Assert.array(keyBindings)
  if (id in state.keyBindingSets) {
    state.keyBindingSetCounts[id]++
    return
  }
  state.keyBindingSets[id] = keyBindings
  state.keyBindingSetCounts[id] = 1
  update()
}

export const setKeyBindings = (id, keyBindings) => {
  Assert.string(id)
  Assert.array(keyBindings)
  state.keyBindingSets[id] = keyBindings
  state.keyBindingSetCounts[id] = 1
  update()
}

export const removeKeyBindings = (id) => {
  const { keyBindingSets, keyBindingSetCounts } = state
  if (!(id in keyBindingSets)) {
    Logger.warn(`cannot remove keybindings that are not registered: ${id}`)
    return
  }
  keyBindingSetCounts[id]--
  if (keyBindingSetCounts[id] > 0) {
    return
  }
  delete keyBindingSets[id]
  delete keyBindingSetCounts[id]
  update()
}

export const getKeyBindings = () => {
  return state.matchingKeyBindings
}
