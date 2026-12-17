import { expect, test } from '@jest/globals'
import * as VirtualListFocusNextPage from '../src/parts/VirtualList/VirtualListFocusNextPage.js'

test('focusNextPage - scroll down one full page', () => {
  const state = {
    focusedIndex: 0,
    headerHeight: 0,
    height: 62 * 3,
    itemHeight: 62,
    items: [1, 2, 3, 4, 5, 6],
    maxLineY: 3,
    minLineY: 0,
  }
  expect(VirtualListFocusNextPage.focusNextPage(state)).toMatchObject({
    focusedIndex: 4,
    maxLineY: 5,
    minLineY: 1,
  })
})

test('focusNextPage - scroll down half a page', () => {
  const state = {
    focusedIndex: 4,
    headerHeight: 0,
    height: 62 * 3,
    itemHeight: 62,
    items: [1, 2, 3, 4, 5, 6],
    maxLineY: 6,
    minLineY: 3,
  }
  expect(VirtualListFocusNextPage.focusNextPage(state)).toMatchObject({
    focusedIndex: 5,
    maxLineY: 6,
    minLineY: 2,
  })
})

test('focusNextPage - already at end', () => {
  const state = {
    focusedIndex: 1,
    headerHeight: 0,
    items: [1, 2],
    maxLineY: 2,
    minLineY: 1,
  }
  expect(VirtualListFocusNextPage.focusNextPage(state)).toBe(state)
})
