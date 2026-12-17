import { expect, test } from '@jest/globals'
import * as VirtualList from '../src/parts/VirtualList/VirtualList.js'
import * as VirtualListHandleTouchEnd from '../src/parts/VirtualList/VirtualListHandleTouchEnd.js'

test('handleTouchEnd - empty touches array', () => {
  const state = VirtualList.create({
    headerHeight: 0,
    itemHeight: 62,
    minimumSliderSize: 1,
  })
  expect(VirtualListHandleTouchEnd.handleTouchEnd(state, [])).toBe(state)
})
