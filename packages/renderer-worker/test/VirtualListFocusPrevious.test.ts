import { expect, test } from '@jest/globals'
import * as VirtualListFocusPrevious from '../src/parts/VirtualList/VirtualListFocusPrevious.js'

test('focusPrevious', () => {
  const state = {
    focusedIndex: 1,
    headerHeight: 0,
    itemHeight: 62,
    items: [1, 2, 3],
  }
  expect(VirtualListFocusPrevious.focusPrevious(state)).toMatchObject({
    focusedIndex: 0,
  })
})

test('focusPrevious - at start', () => {
  const state = {
    focusedIndex: 0,
    headerHeight: 0,
    itemHeight: 62,
    items: [1, 2, 3],
  }
  expect(VirtualListFocusPrevious.focusPrevious(state)).toMatchObject({
    focusedIndex: 0,
  })
})

test('focusPrevious - no items', () => {
  const state = {
    focusedIndex: -1,
    headerHeight: 0,
    itemHeight: 62,
    items: [],
  }
  expect(VirtualListFocusPrevious.focusPrevious(state)).toBe(state)
})
