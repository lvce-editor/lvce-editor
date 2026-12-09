import { expect, jest, test } from '@jest/globals'

const executeViewletCommand = jest.fn(async (..._args: readonly unknown[]) => undefined)

jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({
  executeViewletCommand,
}))

const WorkerViewletAdapters = await import('../src/parts/WorkerViewletAdapters/WorkerViewletAdapters.js')

test('panel side bars own their active view', () => {
  const module = WorkerViewletAdapters.panelSideBar.extendModule()

  expect(module.getOwnedViewletIds({ childUid: 4 })).toEqual([4])
  expect(module.getOwnedViewletIds({ childUid: -1 })).toEqual([])
})

test('panel side bars forward view title changes to the worker', async () => {
  const module = WorkerViewletAdapters.panelSideBar.extendModule()

  module.handleChildTitleChange({ uid: 3 }, 4, 'Testing Display')
  await new Promise((resolve) => setImmediate(resolve))

  expect(executeViewletCommand).toHaveBeenCalledWith(3, 'setChildTitle', 4, 'Testing Display')
})
