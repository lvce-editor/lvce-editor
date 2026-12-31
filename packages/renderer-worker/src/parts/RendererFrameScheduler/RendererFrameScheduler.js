import * as IncrementalLayoutRender from '../IncrementalLayoutRender/IncrementalLayoutRender.ts'
import * as IsTest from '../IsTest/IsTest.js'
import * as NormalizeRendererCommands from '../NormalizeRendererCommands/NormalizeRendererCommands.js'
import * as RendererConnection from '../RendererConnection/RendererConnection.js'
import * as RequestAnimationFrame from '../RequestAnimationFrame/RequestAnimationFrame.js'
import * as Timestamp from '../Timestamp/Timestamp.js'

const kAddCssStyleSheet = 'Css.addCssStyleSheet'
const kCreateIpc = 'IpcParent.create'
const kDispose = 'Viewlet.dispose'
const kExecuteCommands = 'Viewlet.executeCommands'
const kSendMultiple = 'Viewlet.sendMultiple'
const kSetCss = 'Viewlet.setCss'
const kSetPatches = 'Viewlet.setPatches'
const minimumFrameDuration = 16
const maximumFrameWait = 100

export const state = {
  frameCount: 0,
  lastFrameTime: Number.NEGATIVE_INFINITY,
  /** @type {{commands: any[], promise: Promise<any>, immediate: boolean, flush?: () => void} | undefined} */
  pendingFrame: undefined,
  /** @type {any} */
  rpc: undefined,
  /** @type {Promise<any>} */
  tail: Promise.resolve(),
}

const enqueue = (operation) => {
  const promise = state.tail.then(operation)
  state.tail = promise.catch(() => {})
  return promise
}

const waitForEligibleFrame = (frame) => {
  if (frame.immediate || IsTest.isTest()) {
    return Promise.resolve(Timestamp.now())
  }
  return new Promise((resolve) => {
    let settled = false
    let frameId
    const finish = (timestamp) => {
      if (settled) return
      settled = true
      frame.flush = undefined
      clearTimeout(timer)
      RequestAnimationFrame.cancelAnimationFrame(frameId)
      resolve(timestamp)
    }
    const handleFrame = (timestamp) => {
      if (settled) return
      if (timestamp - state.lastFrameTime < minimumFrameDuration) {
        frameId = RequestAnimationFrame.requestAnimationFrame(handleFrame)
        return
      }
      finish(timestamp)
    }
    // Chromium can suspend worker animation frames during window startup or occlusion.
    // Keep the ordered RPC queue live even when no paint callback arrives.
    const timer = setTimeout(() => finish(Timestamp.now()), maximumFrameWait)
    frameId = RequestAnimationFrame.requestAnimationFrame(handleFrame)
    frame.flush = () => finish(Timestamp.now())
  })
}

const resetCaches = () => {
  NormalizeRendererCommands.reset()
  IncrementalLayoutRender.forgetRenderedDoms()
}

const invokeWithCacheRecovery = async (method, ...params) => {
  try {
    return await state.rpc.invoke(method, ...params)
  } catch (error) {
    resetCaches()
    throw error
  }
}

const runFrame = async (frame) => {
  const timestamp = await waitForEligibleFrame(frame)
  if (state.pendingFrame === frame) {
    state.pendingFrame = undefined
  }
  const commands = IncrementalLayoutRender.applyIncrementalRender(NormalizeRendererCommands.normalizeCommands(frame.commands))
  if (commands.length === 0) {
    return
  }
  state.frameCount++
  try {
    return await invokeWithCacheRecovery(kSendMultiple, commands)
  } finally {
    state.lastFrameTime = timestamp
  }
}

const sealPendingFrame = () => {
  state.pendingFrame = undefined
}

const invokeDirectRendererCommand = async (method, params) => {
  const commands = IncrementalLayoutRender.applyIncrementalRender(NormalizeRendererCommands.normalizeCommands([[method, ...params]]))
  if (commands.length === 0) {
    return
  }
  const [command] = commands
  return invokeWithCacheRecovery(command[0], ...command.slice(1))
}

const invokeCssStyleSheet = async (id, text) => {
  if (NormalizeRendererCommands.getCssText(id) === text) {
    return
  }
  NormalizeRendererCommands.setCssText(id, text)
  return invokeWithCacheRecovery(kAddCssStyleSheet, id, text)
}

export const reset = (rpc) => {
  resetCaches()
  state.frameCount = 0
  state.lastFrameTime = Number.NEGATIVE_INFINITY
  state.pendingFrame = undefined
  state.rpc = rpc
  state.tail = Promise.resolve()
  RendererConnection.handleReplaced()
}

export const sendMultiple = (commands, immediate = false) => {
  const { pendingFrame } = state
  if (pendingFrame) {
    pendingFrame.commands.push(...commands)
    if (immediate) {
      pendingFrame.immediate = true
      pendingFrame.flush?.()
    }
    return pendingFrame.promise
  }
  /** @type {{commands: any[], promise: Promise<any>, immediate: boolean, flush?: () => void}} */
  const frame = {
    commands: [...commands],
    immediate,
    promise: Promise.resolve(),
  }
  state.pendingFrame = frame
  frame.promise = enqueue(() => runFrame(frame))
  return frame.promise
}

// Explicit mount barriers must reach the DOM before subsequent focus/layout RPCs.
// Keep them in the same ordered queue, including any already coalesced commands.
export const sendMultipleImmediately = (commands) => sendMultiple(commands, true)

export const invoke = (method, ...params) => {
  if (method === kSendMultiple) {
    return sendMultiple(params[0])
  }
  sealPendingFrame()
  return enqueue(async () => {
    if (method === kAddCssStyleSheet) {
      return invokeCssStyleSheet(params[0], params[1])
    }
    if (method === kDispose || method === kSetCss || method === kSetPatches) {
      return invokeDirectRendererCommand(method, params)
    }
    if (method === kExecuteCommands) {
      return invokeWithCacheRecovery(method, IncrementalLayoutRender.applyIncrementalRender(params[0]))
    }
    const commands = IncrementalLayoutRender.applyIncrementalRender([[method, ...params]])
    if (commands.length === 0) {
      return
    }
    const [command] = commands
    return invokeWithCacheRecovery(command[0], ...command.slice(1))
  })
}

// For requests that take long and don't touch the DOM, so that they don't hold back frames.
export const invokeUnordered = (method, ...params) => {
  return state.rpc.invoke(method, ...params)
}

// The renderer process answers only after the new worker has started, which can take
// hundreds of milliseconds. Send the request in order, but don't hold back later frames:
// launching a worker doesn't touch the DOM.
const launchWorker = (method, params) => {
  return new Promise((resolve, reject) => {
    enqueue(() => {
      state.rpc.invokeAndTransfer(method, ...params).then(resolve, reject)
    }).catch(reject)
  })
}

export const invokeAndTransfer = (method, ...params) => {
  sealPendingFrame()
  if (method === kCreateIpc) {
    return launchWorker(method, params)
  }
  return enqueue(async () => {
    try {
      return await state.rpc.invokeAndTransfer(method, ...params)
    } catch (error) {
      resetCaches()
      throw error
    }
  })
}
