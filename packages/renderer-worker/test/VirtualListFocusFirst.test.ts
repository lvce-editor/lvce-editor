import { expect, test } from '@jest/globals'
import * as VirtualListFocusFirst from '../src/parts/VirtualList/VirtualListFocusFirst.js'

test('focusFirst', () => {
  const state = {
    focusedIndex: 2,
    itemHeight: 62,
    items: [1, 2, 3],
  }
  expect(VirtualListFocusFirst.focusFirst(state)).toMatchObject({
    focusedIndex: 0,
  })
})
test.skip('focusFirst - no items', () => {
  const state = {
    focusedIndex: -1,
    itemHeight: 62,
    items: [],
  }
  expect(VirtualListFocusFirst.focusFirst(state)).toBe(state)
})
