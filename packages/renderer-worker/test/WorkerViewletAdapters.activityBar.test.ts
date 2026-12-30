import { beforeEach, expect, jest, test } from '@jest/globals'

const invokeUnordered = jest.fn<(...args: readonly unknown[]) => Promise<void>>()

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke: jest.fn(), invokeUnordered }))

const WorkerViewletAdapters = await import('../src/parts/WorkerViewletAdapters/WorkerViewletAdapters.js')

const state = { uid: 7, commands: [['Viewlet.commitPending', 7, 2]] }

beforeEach(() => {
  invokeUnordered.mockReset()
})

test('activity bar is shown after its icons are loaded', async () => {
  const icons = Promise.withResolvers<void>()
  invokeUnordered.mockReturnValue(icons.promise)
  let loaded: any
  const load = async () => {
    loaded = await WorkerViewletAdapters.activityBar.transformLoadedState(state)
  }
  const promise = load()
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(loaded).toBeUndefined()
  icons.resolve()
  await promise
  expect(loaded).toBe(state)
  expect(invokeUnordered.mock.calls).toEqual([['Viewlet.preloadPendingIcons', 7, 500]])
})

test('activity bar is shown when its icons cannot be preloaded', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  invokeUnordered.mockRejectedValue(new Error('command not found'))
  await expect(WorkerViewletAdapters.activityBar.transformLoadedState(state)).resolves.toBe(state)
  expect(warn).toHaveBeenCalledTimes(1)
  warn.mockRestore()
})
