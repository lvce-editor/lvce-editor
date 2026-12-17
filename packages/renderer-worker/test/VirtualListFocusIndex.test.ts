import { expect, test } from '@jest/globals'
import * as VirtualListFocusIndex from '../src/parts/VirtualList/VirtualListFocusIndex.js'

test('focusIndex', () => {
  const state = {
    focusedIndex: 0,
    headerHeight: 0,
    itemHeight: 62,
    items: [1, 2, 3],
  }
  expect(VirtualListFocusIndex.focusIndex(state, 1)).toMatchObject({
    focusedIndex: 1,
  })
})

test('focusIndex - not in view - causes scrolling down', () => {
  const state = {
    deltaY: 62,
    focusedIndex: 1,
    headerHeight: 0,
    height: 62,
    itemHeight: 62,
    items: [1, 2, 3],
    maxLineY: 2,
    minLineY: 1,
  }
  expect(VirtualListFocusIndex.focusIndex(state, 2)).toMatchObject({
    focusedIndex: 2,
    maxLineY: 3,
    minLineY: 1,
  })
})

test('focusIndex - partially in view - causes scrolling down', () => {
  const state = {
    deltaY: 62,
    finalDeltaY: 3 * 62 - 100,
    focusedIndex: 1,
    headerHeight: 0,
    height: 100,
    itemHeight: 62,
    items: [1, 2, 3],
    maxLineY: 3,
    minLineY: 1,
  }
  expect(VirtualListFocusIndex.focusIndex(state, 2)).toMatchObject({
    deltaY: 24,
    focusedIndex: 2,
    maxLineY: 3,
    minLineY: 0,
  })
})

test('focusIndex - less items - at start', () => {
  const state = {
    deltaY: 0,
    finalDeltaY: 0,
    focusedIndex: -1,
    headerHeight: 0,
    height: 558,
    itemHeight: 62,
    items: [1, 2, 3],
    maxLineY: 3,
    minLineY: 0,
  }
  expect(VirtualListFocusIndex.focusIndex(state, 0)).toMatchObject({
    deltaY: 0,
    focusedIndex: 0,
    maxLineY: 3,
    minLineY: 0,
  })
})

test('focusIndex - less items - at end', () => {
  const state = {
    deltaY: 0,
    finalDeltaY: 0,
    focusedIndex: -1,
    headerHeight: 0,
    height: 558,
    itemHeight: 62,
    items: [1, 2, 3],
    maxLineY: 3,
    minLineY: 0,
  }
  expect(VirtualListFocusIndex.focusIndex(state, 2)).toMatchObject({
    deltaY: 0,
    focusedIndex: 2,
    maxLineY: 3,
    minLineY: 0,
  })
})

test('focusIndex - not in view - causes scrolling up', () => {
  const state = {
    deltaY: 62,
    focusedIndex: 1,
    headerHeight: 0,
    height: 62,
    itemHeight: 62,
    items: [1, 2, 3],
    maxLineY: 2,
    minLineY: 1,
  }
  expect(VirtualListFocusIndex.focusIndex(state, 0)).toMatchObject({
    focusedIndex: 0,
    maxLineY: 2,
    minLineY: 0,
  })
})

test('focusIndex - partially in view - causes scrolling up', () => {
  const state = {
    deltaY: 10,
    focusedIndex: 1,
    headerHeight: 0,
    height: 62,
    itemHeight: 62,
    items: [1, 2, 3],
    maxLineY: 2,
    minimumSliderSize: 20,
    minLineY: 0,
  }
  expect(VirtualListFocusIndex.focusIndex(state, 0)).toMatchObject({
    deltaY: 0,
    focusedIndex: 0,
    maxLineY: 2,
    minLineY: 0,
  })
})
