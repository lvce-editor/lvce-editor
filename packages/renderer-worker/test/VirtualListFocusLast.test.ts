import { expect, test } from '@jest/globals'
import * as VirtualListFocusLast from '../src/parts/VirtualList/VirtualListFocusLast.js'

test('focusLast', () => {
  const state = {
    focusedIndex: 0,
    itemHeight: 62,
    items: [1, 2, 3],
  }
  expect(VirtualListFocusLast.focusLast(state)).toMatchObject({
    focusedIndex: 2,
  })
})

test.skip('focusLast - no items', () => {
  const state = {
    focusedIndex: -1,
    itemHeight: 62,
    items: [],
  }
  expect(VirtualListFocusLast.focusLast(state)).toBe(state)
})
