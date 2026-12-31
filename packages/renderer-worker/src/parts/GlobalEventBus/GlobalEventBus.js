// TODO global event bus is probably a bad idea
// cons:
// 1. it is not typesafe
// 2. dependencies are unclear
//
// pros
// 1. it decouples event emitter (e.g. Editor creation) from other module (Document syncing when editor was created)

import * as Logger from '../Logger/Logger.js'

// TODO use normal event target
export const state = {
  listenerMap: Object.create(null),
}

export const emitEvent = async (event, ...args) => {
  const listeners = state.listenerMap[event] || []
  for (const listener of listeners) {
    await listener(...args)
  }
}

/**
 * Starts all listeners in order, without waiting for one before starting the next one.
 * A failing listener doesn't stop the others. The first error is thrown once all listeners have finished.
 */
export const emitEventInParallel = async (event, ...args) => {
  const listeners = [...(state.listenerMap[event] || [])]
  const results = await Promise.allSettled(listeners.map(async (listener) => listener(...args)))
  const errors = results.filter((result) => result.status === 'rejected').map((result) => result.reason)
  if (errors.length === 0) {
    return
  }
  const [firstError, ...otherErrors] = errors
  for (const error of otherErrors) {
    Logger.error(error)
  }
  throw firstError
}

export const addListener = (event, fn, options = {}) => {
  state.listenerMap[event] ||= []
  if (state.listenerMap[event].includes(fn)) {
    return
  }
  if (options.prepend) {
    state.listenerMap[event].unshift(fn)
  } else {
    state.listenerMap[event].push(fn)
  }
}

export const removeListener = (event, fn) => {
  const listeners = state.listenerMap[event]
  if (!listeners) {
    console.info(`[info] listener for event ${event} is not registered and cannot be unregistered`)
    return
  }
  const index = listeners.indexOf(fn)
  listeners.splice(index, 1)
  if (listeners.length === 0) {
    delete state.listenerMap[event]
  }
}
