import { expect, test } from '@jest/globals'
import * as ViewletList from '../src/parts/ViewletList/ViewletList.js'

test('create', () => {
  const state = ViewletList.create()
  expect(state).toBeDefined()
})

test('focusFirst', async () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 1,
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
    ],
  }
  expect(ViewletList.focusFirst(state)).toMatchObject({ focusedIndex: 0 })
})

test('focusFirst - no items', () => {
  const state = ViewletList.create()
  expect(ViewletList.focusFirst(state)).toBe(state)
})

test('focusLast', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 0,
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
    ],
  }
  expect(ViewletList.focusLast(state)).toMatchObject({
    focusedIndex: 1,
  })
})

test('focusLast - no items', () => {
  const state = ViewletList.create()
  expect(ViewletList.focusLast(state)).toBe(state)
})

test('focusNext', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 0,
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
    ],
  }
  expect(ViewletList.focusNext(state)).toMatchObject({ focusedIndex: 1 })
})

test('focusNext - already at end', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 1,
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
    ],
  }
  expect(ViewletList.focusNext(state)).toBe(state)
})

test('focusNextPage - scroll down one full page', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 0,
    height: ViewletList.ITEM_HEIGHT * 3,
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
      {
        authorId: 'test publisher 4',
        id: 'test-publisher.test-extension-4',
        name: 'test extension 4',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 5',
        id: 'test-publisher.test-extension-5',
        name: 'test extension 5',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 6',
        id: 'test-publisher.test-extension-6',
        name: 'test extension 6',
        version: '0.0.1',
      },
    ],
    maxLineY: 3,
    minLineY: 0,
  }
  expect(ViewletList.focusNextPage(state)).toMatchObject({
    focusedIndex: 4,
    maxLineY: 5,
    minLineY: 2,
  })
})

test('focusNextPage - scroll down half a page', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 4,
    height: ViewletList.ITEM_HEIGHT * 3,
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
      {
        authorId: 'test publisher 4',
        id: 'test-publisher.test-extension-4',
        name: 'test extension 4',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 5',
        id: 'test-publisher.test-extension-5',
        name: 'test extension 5',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 6',
        id: 'test-publisher.test-extension-6',
        name: 'test extension 6',
        version: '0.0.1',
      },
    ],
    maxLineY: 6,
    minLineY: 3,
  }
  expect(ViewletList.focusNextPage(state)).toMatchObject({
    focusedIndex: 5,
    maxLineY: 6,
    minLineY: 3,
  })
})

test('focusNextPage - already at end', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 1,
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
    ],
    maxLineY: 2,
    minLineY: 1,
  }
  expect(ViewletList.focusNextPage(state)).toBe(state)
})

test('focusNext - no items', async () => {
  const state = ViewletList.create()
  expect(ViewletList.focusNext(state)).toBe(state)
})

test('focusPrevious', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 1,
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
    ],
  }
  expect(ViewletList.focusPrevious(state)).toMatchObject({
    focusedIndex: 0,
  })
})

test('focusPrevious - already at start', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 0,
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
    ],
  }
  expect(ViewletList.focusPrevious(state)).toBe(state)
})

test('focusPrevious - no items', () => {
  const state = ViewletList.create()
  expect(ViewletList.focusPrevious(state)).toBe(state)
})

test('focusPreviousPage - already at start', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 0,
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
    ],
  }
  expect(ViewletList.focusPreviousPage(state)).toBe(state)
})

test('focusPreviousPage - scroll up one full page', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 3,
    height: ViewletList.ITEM_HEIGHT * 3,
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
      {
        authorId: 'test publisher 4',
        id: 'test-publisher.test-extension-4',
        name: 'test extension 4',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 5',
        id: 'test-publisher.test-extension-5',
        name: 'test extension 5',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 6',
        id: 'test-publisher.test-extension-6',
        name: 'test extension 6',
        version: '0.0.1',
      },
    ],
    maxLineY: 6,
    minLineY: 3,
  }
  expect(ViewletList.focusPreviousPage(state)).toMatchObject({
    focusedIndex: 1,
    maxLineY: 4,
    minLineY: 1,
  })
})

test('focusPreviousPage - scroll up half a page', () => {
  const state = {
    ...ViewletList.create(),
    focusedIndex: 1,
    height: ViewletList.ITEM_HEIGHT * 3,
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
      {
        authorId: 'test publisher 4',
        id: 'test-publisher.test-extension-4',
        name: 'test extension 4',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 5',
        id: 'test-publisher.test-extension-5',
        name: 'test extension 5',
        version: '0.0.1',
      },
      {
        authorId: 'test publisher 6',
        id: 'test-publisher.test-extension-6',
        name: 'test extension 6',
        version: '0.0.1',
      },
    ],
    maxLineY: 4,
    minLineY: 1,
  }
  expect(ViewletList.focusPreviousPage(state)).toMatchObject({
    focusedIndex: 0,
    maxLineY: 3,
    minLineY: 0,
  })
})

test('handleWheel - scroll down', () => {
  const state = {
    ...ViewletList.create(),
    deltaY: 0,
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
  expect(ViewletList.handleWheel(state, 62)).toMatchObject({
    deltaY: 62,
    minLineY: 1,
  })
})

test('handleWheel - scroll up', () => {
  const state = {
    ...ViewletList.create(),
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
  expect(ViewletList.handleWheel(state, -62)).toMatchObject({
    deltaY: 0,
    minLineY: 0,
  })
})
