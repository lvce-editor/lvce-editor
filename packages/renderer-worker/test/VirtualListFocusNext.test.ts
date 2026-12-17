import { expect, test } from '@jest/globals'
import * as VirtualListFocusNext from '../src/parts/VirtualList/VirtualListFocusNext.js'

test('focusNext', () => {
  const state = {
    focusedIndex: 1,
    itemHeight: 62,
    items: [1, 2, 3],
  }
  expect(VirtualListFocusNext.focusNext(state)).toMatchObject({
    focusedIndex: 2,
  })
})

test('focusNext - at end', () => {
  const state = {
    focusedIndex: 2,
    itemHeight: 62,
    items: [1, 2, 3],
  }
  expect(VirtualListFocusNext.focusNext(state)).toMatchObject({
    focusedIndex: 0,
  })
})

test('focusNext - no items', () => {
  const state = {
    focusedIndex: -1,
    itemHeight: 62,
    items: [],
  }
  expect(VirtualListFocusNext.focusNext(state)).toBe(state)
})
