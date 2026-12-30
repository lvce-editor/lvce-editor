import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'

afterEach(() => {
  jest.useRealTimers()
})

const frameCallbacks: Array<(timestamp: number) => void> = []
let currentTime = 0

jest.unstable_mockModule('../src/parts/RequestAnimationFrame/RequestAnimationFrame.js', () => ({
  cancelAnimationFrame: jest.fn(),
  requestAnimationFrame: jest.fn((callback: (timestamp: number) => void) => {
    frameCallbacks.push(callback)
  }),
}))

jest.unstable_mockModule('../src/parts/Timestamp/Timestamp.js', () => ({
  now: jest.fn(() => currentTime),
}))

const NormalizeRendererCommands = await import('../src/parts/NormalizeRendererCommands/NormalizeRendererCommands.js')
const IsTest = await import('../src/parts/IsTest/IsTest.js')
const RendererFrameScheduler = await import('../src/parts/RendererFrameScheduler/RendererFrameScheduler.js')

const rpc = {
  invoke: jest.fn<(...args: any[]) => Promise<any>>(),
  invokeAndTransfer: jest.fn<(...args: any[]) => Promise<any>>(),
}

const flushMicrotasks = async () => {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

const runAnimationFrame = async (timestamp: number) => {
  const callback = frameCallbacks.shift()
  expect(callback).toBeDefined()
  currentTime = timestamp
  callback!(timestamp)
  await flushMicrotasks()
}

beforeEach(() => {
  frameCallbacks.length = 0
  currentTime = 0
  IsTest.state.isTest = false
  jest.clearAllMocks()
  rpc.invoke.mockResolvedValue(undefined)
  rpc.invokeAndTransfer.mockResolvedValue(undefined)
  RendererFrameScheduler.reset(rpc)
})

test('sends render batches without waiting for an animation frame in tests', async () => {
  IsTest.state.isTest = true

  await RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'test']])

  expect(frameCallbacks).toHaveLength(0)
  expect(rpc.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.send', 1, 'test']])
})

test('coalesces consecutive render batches in arrival order', async () => {
  const first = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'first']])
  const second = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'second']])
  await flushMicrotasks()

  expect(rpc.invoke).not.toHaveBeenCalled()
  await runAnimationFrame(0)
  await Promise.all([first, second])

  expect(rpc.invoke).toHaveBeenCalledTimes(1)
  expect(rpc.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [
    ['Viewlet.send', 1, 'first'],
    ['Viewlet.send', 1, 'second'],
  ])
  expect(RendererFrameScheduler.state.frameCount).toBe(1)
})

test('does not send empty patches or an empty render batch', async () => {
  const promise = RendererFrameScheduler.sendMultiple([['Viewlet.setPatches', 1, []]])
  await flushMicrotasks()
  await runAnimationFrame(0)
  await promise

  expect(rpc.invoke).not.toHaveBeenCalled()
  expect(RendererFrameScheduler.state.frameCount).toBe(0)
})

test('uses direct RPCs as ordering barriers', async () => {
  const first = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'first']])
  const barrier = RendererFrameScheduler.invoke('Window.test')
  const second = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'second']])
  await flushMicrotasks()

  await runAnimationFrame(0)
  await first
  await barrier
  await flushMicrotasks()
  await runAnimationFrame(16)
  await second

  expect(rpc.invoke.mock.calls).toEqual([
    ['Viewlet.sendMultiple', [['Viewlet.send', 1, 'first']]],
    ['Window.test'],
    ['Viewlet.sendMultiple', [['Viewlet.send', 1, 'second']]],
  ])
})

test('enforces 16ms spacing on high refresh displays', async () => {
  const first = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'first']])
  await flushMicrotasks()
  await runAnimationFrame(0)
  await first

  const second = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'second']])
  await flushMicrotasks()
  await runAnimationFrame(8)

  expect(rpc.invoke).toHaveBeenCalledTimes(1)
  expect(frameCallbacks).toHaveLength(1)

  await runAnimationFrame(16)
  await second
  expect(rpc.invoke).toHaveBeenCalledTimes(2)
  expect(RendererFrameScheduler.state.frameCount).toBe(2)
})

test('spaces frame starts without adding the previous RPC duration', async () => {
  let resolveFirst: (() => void) | undefined
  rpc.invoke.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        resolveFirst = resolve
      }),
  )
  const first = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'first']])
  await flushMicrotasks()
  await runAnimationFrame(0)

  currentTime = 10
  resolveFirst!()
  await first

  const second = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'second']])
  await flushMicrotasks()
  await runAnimationFrame(16)

  await second
  expect(rpc.invoke).toHaveBeenCalledTimes(2)
})

test('resolves every caller only after its shared frame succeeds', async () => {
  let firstResolved = false
  let secondResolved = false
  const first = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'first']]).then(() => {
    firstResolved = true
  })
  const second = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'second']]).then(() => {
    secondResolved = true
  })
  await flushMicrotasks()

  expect(firstResolved).toBe(false)
  expect(secondResolved).toBe(false)
  await runAnimationFrame(0)
  await Promise.all([first, second])
  expect(firstResolved).toBe(true)
  expect(secondResolved).toBe(true)
})

test('rejects a failed frame and resets CSS optimization state', async () => {
  const error = new Error('renderer failed')
  rpc.invoke.mockRejectedValueOnce(error)
  const command = ['Viewlet.setCss', 1, '.item {}']
  const first = RendererFrameScheduler.sendMultiple([command])
  const second = RendererFrameScheduler.sendMultiple([command])
  const resultsPromise = Promise.allSettled([first, second])
  await flushMicrotasks()
  await runAnimationFrame(0)

  const results = await resultsPromise
  expect(results).toEqual([
    { reason: error, status: 'rejected' },
    { reason: error, status: 'rejected' },
  ])
  expect(NormalizeRendererCommands.state.cssTexts.size).toBe(0)

  const recovered = RendererFrameScheduler.sendMultiple([command])
  await flushMicrotasks()
  await runAnimationFrame(16)
  await recovered
  expect(rpc.invoke).toHaveBeenLastCalledWith('Viewlet.sendMultiple', [command])
})

test('does not send direct empty patches', async () => {
  await RendererFrameScheduler.invoke('Viewlet.setPatches', 1, [])

  expect(rpc.invoke).not.toHaveBeenCalled()
})

test('suppresses unchanged direct stylesheets', async () => {
  await RendererFrameScheduler.invoke('Css.addCssStyleSheet', 'ContributedColorTheme', ':root {}')
  await RendererFrameScheduler.invoke('Css.addCssStyleSheet', 'ContributedColorTheme', ':root {}')

  expect(rpc.invoke).toHaveBeenCalledTimes(1)
  expect(rpc.invoke).toHaveBeenCalledWith('Css.addCssStyleSheet', 'ContributedColorTheme', ':root {}')
})

test('recovers the direct stylesheet cache after an RPC failure', async () => {
  const error = new Error('renderer failed')
  rpc.invoke.mockRejectedValueOnce(error)
  await expect(RendererFrameScheduler.invoke('Css.addCssStyleSheet', 'ContributedColorTheme', ':root {}')).rejects.toBe(error)

  await RendererFrameScheduler.invoke('Css.addCssStyleSheet', 'ContributedColorTheme', ':root {}')

  expect(rpc.invoke).toHaveBeenCalledTimes(2)
})

test('clears direct stylesheet state after disposal', async () => {
  const command = ['Viewlet.setCss', 1, '.item {}']
  const first = RendererFrameScheduler.sendMultiple([command])
  await flushMicrotasks()
  await runAnimationFrame(0)
  await first

  await RendererFrameScheduler.invoke('Viewlet.dispose', 1)

  const second = RendererFrameScheduler.sendMultiple([command])
  await flushMicrotasks()
  await runAnimationFrame(16)
  await second
  expect(rpc.invoke).toHaveBeenLastCalledWith('Viewlet.sendMultiple', [command])
})

test('orders invokeAndTransfer after pending render work', async () => {
  const render = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'render']])
  const transfer = RendererFrameScheduler.invokeAndTransfer('IpcParent.create', {})
  await flushMicrotasks()
  await runAnimationFrame(0)
  await Promise.all([render, transfer])

  expect(rpc.invoke).toHaveBeenCalledTimes(1)
  expect(rpc.invokeAndTransfer).toHaveBeenCalledWith('IpcParent.create', {})
  expect(rpc.invoke.mock.invocationCallOrder[0]).toBeLessThan(rpc.invokeAndTransfer.mock.invocationCallOrder[0])
})

test('invokeUnordered - does not hold back render batches', async () => {
  const preload = Promise.withResolvers<void>()
  rpc.invoke.mockImplementationOnce(() => preload.promise)
  const pending = RendererFrameScheduler.invokeUnordered('Viewlet.preloadPendingIcons', 1, 500)
  const render = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'render']])
  await flushMicrotasks()
  await runAnimationFrame(0)
  await render

  expect(rpc.invoke.mock.calls).toEqual([
    ['Viewlet.preloadPendingIcons', 1, 500],
    ['Viewlet.sendMultiple', [['Viewlet.send', 1, 'render']]],
  ])
  preload.resolve()
  await pending
})

test('a suspended animation frame cannot block rendering and following RPCs', async () => {
  jest.useFakeTimers()
  const frame = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'startup']])
  const css = RendererFrameScheduler.invoke('Css.addCssStyleSheet', 'title-bar', '.TitleBar {}')
  await flushMicrotasks()
  const lateFrame = frameCallbacks.shift()!
  currentTime = 100
  await jest.advanceTimersByTimeAsync(100)
  expect(rpc.invoke.mock.calls).toEqual([
    ['Viewlet.sendMultiple', [['Viewlet.send', 1, 'startup']]],
    ['Css.addCssStyleSheet', 'title-bar', '.TitleBar {}'],
  ])
  await Promise.all([frame, css])
  lateFrame(100)
  await flushMicrotasks()
  expect(rpc.invoke).toHaveBeenCalledTimes(2)
  expect(frameCallbacks).toHaveLength(0)
})

test('commits an explicit render barrier without waiting for another animation frame', async () => {
  await RendererFrameScheduler.sendMultipleImmediately([['Viewlet.send', 1, 'mount']])

  expect(frameCallbacks).toHaveLength(0)
  expect(rpc.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.send', 1, 'mount']])
})

test('flushes a waiting frame in arrival order and ignores its late animation callback', async () => {
  jest.useFakeTimers()
  const first = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'content']])
  await flushMicrotasks()
  const lateFrame = frameCallbacks.shift()!
  currentTime = 5
  const barrier = RendererFrameScheduler.sendMultipleImmediately([['Viewlet.send', 1, 'mount']])
  await Promise.all([first, barrier])

  expect(rpc.invoke.mock.calls).toEqual([
    [
      'Viewlet.sendMultiple',
      [
        ['Viewlet.send', 1, 'content'],
        ['Viewlet.send', 1, 'mount'],
      ],
    ],
  ])
  expect(RendererFrameScheduler.state.lastFrameTime).toBe(5)
  lateFrame(16)
  await jest.advanceTimersByTimeAsync(100)
  expect(rpc.invoke).toHaveBeenCalledTimes(1)
})

test('keeps an immediate render behind preceding RPCs and before following RPCs', async () => {
  const previousRpc = Promise.withResolvers<void>()
  rpc.invoke.mockReturnValueOnce(previousRpc.promise)
  const previous = RendererFrameScheduler.invoke('Window.test')
  const render = RendererFrameScheduler.sendMultipleImmediately([['Viewlet.send', 1, 'mount']])
  const following = RendererFrameScheduler.invoke('Viewlet.focusSelector', 1, '[name="editor"]')
  await flushMicrotasks()
  expect(rpc.invoke).toHaveBeenCalledTimes(1)
  previousRpc.resolve()
  await Promise.all([previous, render, following])

  expect(rpc.invoke.mock.calls).toEqual([
    ['Window.test'],
    ['Viewlet.sendMultiple', [['Viewlet.send', 1, 'mount']]],
    ['Viewlet.focusSelector', 1, '[name="editor"]'],
  ])
  expect(frameCallbacks).toHaveLength(0)
})

test('ordinary renders still observe the frame interval after an immediate barrier', async () => {
  await RendererFrameScheduler.sendMultipleImmediately([['Viewlet.send', 1, 'mount']])
  const next = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'update']])
  await flushMicrotasks()
  await runAnimationFrame(8)
  expect(rpc.invoke).toHaveBeenCalledTimes(1)
  await runAnimationFrame(16)
  await next
  expect(rpc.invoke).toHaveBeenCalledTimes(2)
})

test('an immediate render failure rejects shared callers and permits recovery', async () => {
  const error = new Error('renderer failed')
  rpc.invoke.mockRejectedValueOnce(error)
  const command = ['Viewlet.setCss', 1, '.item {}']
  const first = RendererFrameScheduler.sendMultiple([command])
  const barrier = RendererFrameScheduler.sendMultipleImmediately([command])
  expect(await Promise.allSettled([first, barrier])).toEqual([
    { reason: error, status: 'rejected' },
    { reason: error, status: 'rejected' },
  ])
  expect(NormalizeRendererCommands.state.cssTexts.size).toBe(0)
  await RendererFrameScheduler.sendMultipleImmediately([command])
  expect(rpc.invoke).toHaveBeenLastCalledWith('Viewlet.sendMultiple', [command])
})

test('renders frames while a worker is starting', async () => {
  const { promise: workerReady, resolve: handleWorkerReady } = Promise.withResolvers<void>()
  rpc.invokeAndTransfer.mockReturnValueOnce(workerReady)
  let launched = false
  const before = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'before']])
  const launch = RendererFrameScheduler.invokeAndTransfer('IpcParent.create', { url: '/worker.js' }).then(() => {
    launched = true
  })
  const cursor = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'cursor']])
  await flushMicrotasks()
  expect(rpc.invokeAndTransfer).not.toHaveBeenCalled()

  await runAnimationFrame(0)
  await before
  await flushMicrotasks()
  expect(rpc.invokeAndTransfer).toHaveBeenCalledWith('IpcParent.create', { url: '/worker.js' })
  await runAnimationFrame(16)
  await cursor

  expect(launched).toBe(false)
  expect(rpc.invoke).toHaveBeenLastCalledWith('Viewlet.sendMultiple', [['Viewlet.send', 1, 'cursor']])

  handleWorkerReady()
  await launch
  expect(launched).toBe(true)
})

test('reports a failed worker launch without affecting later frames', async () => {
  const error = new Error('worker failed to start')
  rpc.invokeAndTransfer.mockRejectedValueOnce(error)

  await expect(RendererFrameScheduler.invokeAndTransfer('IpcParent.create', {})).rejects.toBe(error)

  const frame = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'after']])
  await flushMicrotasks()
  await runAnimationFrame(0)
  await frame
  expect(rpc.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.send', 1, 'after']])
})

test('waits for other transfers before sending later frames', async () => {
  const { promise: transferred, resolve: handleTransferred } = Promise.withResolvers<void>()
  rpc.invokeAndTransfer.mockReturnValueOnce(transferred)
  const transfer = RendererFrameScheduler.invokeAndTransfer('WebView.setPort', 1)
  const frame = RendererFrameScheduler.sendMultiple([['Viewlet.send', 1, 'after']])
  await flushMicrotasks()

  expect(frameCallbacks).toHaveLength(0)

  handleTransferred()
  await transfer
  await flushMicrotasks()
  await runAnimationFrame(0)
  await frame
  expect(rpc.invoke).toHaveBeenCalledTimes(1)
})
