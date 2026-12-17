import { expect, test } from '@jest/globals'
import * as VirtualListFocusPreviousPage from '../src/parts/VirtualList/VirtualListFocusPreviousPage.js'

test('focusPreviousPage - already at start', () => {
  const state = {
    focusedIndex: 0,
    headerHeight: 0,
    items: [1, 2],
  }
  expect(VirtualListFocusPreviousPage.focusPreviousPage(state)).toBe(state)
})

test('focusPreviousPage - scroll up one full page', () => {
  const state = {
    focusedIndex: 3,
    headerHeight: 0,
    height: 62 * 3,
    itemHeight: 62,
    items: [1, 2, 3, 4, 5, 6],
    maxLineY: 6,
    minLineY: 3,
  }
  expect(VirtualListFocusPreviousPage.focusPreviousPage(state)).toMatchObject({
    focusedIndex: 1,
    maxLineY: 5,
    minLineY: 1,
  })
})

test('focusPreviousPage - scroll up half a page', () => {
  const state = {
    focusedIndex: 1,
    headerHeight: 0,
    height: 62 * 3,
    itemHeight: 62,
    items: [1, 2, 3, 4, 5, 6],
    maxLineY: 4,
    minLineY: 1,
  }
  expect(VirtualListFocusPreviousPage.focusPreviousPage(state)).toMatchObject({
    focusedIndex: 0,
    maxLineY: 4,
    minLineY: 0,
  })
})
