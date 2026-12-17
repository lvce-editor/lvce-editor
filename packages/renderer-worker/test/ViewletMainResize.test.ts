import { expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({
  resize: jest.fn(() => []),
}))

const ViewletMainResize = await import('../src/parts/ViewletMain/ViewletMainResize.js')

test('resize stores the updated editor group bounds', async () => {
  const state = {
    groups: [
      {
        activeIndex: -1,
        editors: [],
        height: 160,
        tabsUid: -1,
        width: 50,
        x: 0,
        y: 20,
      },
      {
        activeIndex: -1,
        editors: [],
        height: 160,
        tabsUid: -1,
        width: 50,
        x: 50,
        y: 20,
      },
    ],
    height: 160,
    tabHeight: 35,
    width: 100,
    x: 0,
    y: 20,
  }

  const { newState } = await ViewletMainResize.resize(state, {
    height: 160,
    width: 240,
    x: 10,
    y: 5,
  })

  expect(newState.groups).toEqual([
    {
      activeIndex: -1,
      editors: [],
      height: 160,
      tabsUid: -1,
      width: 120,
      x: 0,
      y: 25,
    },
    {
      activeIndex: -1,
      editors: [],
      height: 160,
      tabsUid: -1,
      width: 120,
      x: 120,
      y: 25,
    },
  ])
})
