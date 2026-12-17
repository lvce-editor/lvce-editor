import { expect, test } from '@jest/globals'
import * as VirtualList from '../src/parts/VirtualList/VirtualList.js'
import * as VirtualListHandleTouchMove from '../src/parts/VirtualList/VirtualListHandleTouchMove.js'

test('handleTouchMove - empty touches array', () => {
  const state = VirtualList.create({
    headerHeight: 0,
    itemHeight: 62,
    minimumSliderSize: 1,
  })
  expect(VirtualListHandleTouchMove.handleTouchMove(state, 0, [])).toBe(state)
})

test('handleTouchMove - scroll up', () => {
  const state = {
    ...VirtualList.create({
      headerHeight: 0,
      itemHeight: 62,
      minimumSliderSize: 1,
    }),
    deltaY: 10,
    finalDeltaY: 62 * 2 - 62,
    height: 62,
    items: [1, 2, 3],
    touchOffsetY: 0,
  }
  const newState = VirtualListHandleTouchMove.handleTouchMove(state, 0, [{ identifier: 0, x: 10, y: -10 }])
  expect(newState.touchOffsetY).toBe(-10)
  expect(newState.deltaY).toBe(20)
})
