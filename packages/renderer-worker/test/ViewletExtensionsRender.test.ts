import { expect, test } from '@jest/globals'
import * as ViewletExtensions from '../src/parts/ViewletExtensions/ViewletExtensions.ipc.js'
import * as ViewletManager from '../src/parts/ViewletManager/ViewletManager.js'
import * as ViewletModuleId from '../src/parts/ViewletModuleId/ViewletModuleId.js'

const render = (oldState, newState) => {
  return ViewletManager.render(ViewletExtensions, oldState, newState, ViewletModuleId.Extensions)
}

test.skip('render - same state', () => {
  const oldState = {
    ...ViewletExtensions.create(),
    deltaY: 62,
    height: 124,
    items: [
      {
        authorId: 'test publisher 1',
        id: 'test-publisher.test-extension-1',
        name: 'test extension 1',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 2',
        id: 'test-publisher.test-extension-2',
        name: 'test extension 2',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 3',
        id: 'test-publisher.test-extension-3',
        name: 'test extension 3',
        version: '0.0.1',
      },
    ],
  }
  const newState = oldState
  expect(render(oldState, newState)).toEqual([])
})

test.skip('render - filtered extensions are different', () => {
  const oldState = {
    ...ViewletExtensions.create(),
    deltaY: 62,
    height: 124,
    items: [
      {
        authorId: 'test publisher 1',
        id: 'test-publisher.test-extension-1',
        name: 'test extension 1',
        version: '0.0.1',
      },
    ],
    maxLineY: 1,
  }
  const newState = {
    ...oldState,
    items: [
      {
        authorId: 'test publisher 2',
        id: 'test-publisher.test-extension-2',
        name: 'test extension 2',
        version: '0.0.1',
      },
    ],
  }
  expect(render(oldState, newState)).toEqual([])
})

test.skip('render - negative margin is different', () => {
  const oldState = {
    ...ViewletExtensions.create(),
    deltaY: 62,
    finalDeltaY: 0,
    height: 124,
    items: [
      {
        authorId: 'test publisher 1',
        id: 'test-publisher.test-extension-1',
        name: 'test extension 1',
        version: '0.0.1',
      },
    ],
  }
  const newState = {
    ...oldState,
    deltaY: 10,
  }
  expect(render(oldState, newState)).toEqual([['Viewlet.send', 'Extensions', 'setExtensionsDom', expect.any(Array)]])
})

test.skip('render - focused index is different', () => {
  const oldState = {
    ...ViewletExtensions.create(),
    deltaY: 62,
    focusedIndex: 0,
    height: 124,
    items: [
      {
        authorId: 'test publisher 1',
        id: 'test-publisher.test-extension-1',
        name: 'test extension 1',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 2',
        id: 'test-publisher.test-extension-2',
        name: 'test extension 2',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 3',
        id: 'test-publisher.test-extension-3',
        name: 'test extension 3',
        version: '0.0.1',
      },
    ],
  }
  const newState = {
    ...oldState,
    focusedIndex: 1,
  }
  expect(render(oldState, newState)).toEqual([['Viewlet.send', 'Extensions', 'setExtensionsDom', expect.any(Array)]])
})
