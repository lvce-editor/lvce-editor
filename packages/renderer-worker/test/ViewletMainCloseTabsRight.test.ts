import { beforeEach, expect, jest, test } from '@jest/globals'
import type { MainState } from '../src/parts/ViewletMain/ViewletMainTypes.ts'

beforeEach(() => {
  jest.resetAllMocks()
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

jest.unstable_mockModule('../src/parts/SharedProcess/SharedProcess.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => {
  return {
    disposeFunctional() {
      return []
    },
  }
})

jest.unstable_mockModule('../src/parts/Css/Css.js', () => {
  return {
    addDynamicCss: jest.fn(() => {}),
    loadCssStyleSheet: jest.fn(() => {}),
    loadCssStyleSheets: jest.fn(() => {}),
  }
})

jest.unstable_mockModule('../src/parts/ViewletEditorText/ViewletEditorText.js', () => {
  return {
    create() {
      return {}
    },
    hasFunctionalRender: true,
    loadContent(state) {
      return state
    },
    render: [],
  }
})

const ViewletStates = await import('../src/parts/ViewletStates/ViewletStates.js')
const ViewletMain = await import('../src/parts/ViewletMain/ViewletMain.js')
const ViewletMainCloseTabsRight = await import('../src/parts/ViewletMain/ViewletMainCloseTabsRight.ts')

test.skip('closeTabsRight - 0 0 - first tab is focused and first tab is selected', async () => {
  const state: MainState = {
    ...ViewletMain.create(1, '', 0, 0, 100, 100),
    activeGroupIndex: 0,
    focusedIndex: 0,
    groups: [
      {
        activeIndex: 0,
        editors: [
          {
            uid: 1,
            uri: '/test/file-1.txt',
          },
          {
            uid: 2,
            uri: '/test/file-2.txt',
          },
          {
            uid: 3,
            uri: '/test/file-3.txt',
          },
        ],
        focusedIndex: 0,
        height: 0,
        tabsUid: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ],
  }
  ViewletStates.set('EditorText', {
    factory: {
      loadContent() {},
      refresh() {},
    },
    renderedState: {},
    state: {},
  })
  const { newState } = await ViewletMainCloseTabsRight.closeTabsRight(state)
  expect(newState.groups[0].editors).toEqual([
    {
      uid: 1,
      uri: '/test/file-1.txt',
    },
  ])
})

test.skip('closeTabsRight - 0 1 - first tab is focused and second tab is selected', async () => {
  const state: MainState = {
    ...ViewletMain.create(1, '', 0, 0, 100, 100),
    activeGroupIndex: 0,
    focusedIndex: 0,
    groups: [
      {
        activeIndex: 1,
        editors: [
          {
            uid: 1,
            uri: '/test/file-1.txt',
          },
          {
            uid: 2,
            uri: '/test/file-2.txt',
          },
          {
            uid: 3,
            uri: '/test/file-3.txt',
          },
        ],
        focusedIndex: 0,
        height: 0,
        tabsUid: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ],
  }
  ViewletStates.set('EditorText', {
    factory: {
      loadContent() {},
      refresh() {},
    },
    renderedState: {},
    state: {},
  })
  const { newState } = await ViewletMainCloseTabsRight.closeTabsRight(state)
  expect(newState.groups[0].editors).toEqual([
    {
      uid: 1,
      uri: '/test/file-1.txt',
    },
  ])
})

test.skip('closeTabsRight - 0 2 - first tab is focused and third tab is selected', async () => {
  const state: MainState = {
    ...ViewletMain.create(1, '', 0, 0, 100, 100),
    activeGroupIndex: 0,
    focusedIndex: 0,
    groups: [
      {
        activeIndex: 2,
        editors: [
          {
            uid: 1,
            uri: '/test/file-1.txt',
          },
          {
            uid: 2,
            uri: '/test/file-2.txt',
          },
          {
            uid: 3,
            uri: '/test/file-3.txt',
          },
        ],
        focusedIndex: 0,
        height: 0,
        tabsUid: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ],
  }
  ViewletStates.set('EditorText', {
    factory: {
      loadContent() {},
      refresh() {},
    },
    renderedState: {},
    state: {},
  })
  const { newState } = await ViewletMainCloseTabsRight.closeTabsRight(state)
  expect(newState.groups[0].editors).toEqual([
    {
      uid: 1,
      uri: '/test/file-1.txt',
    },
  ])
})

test.skip('closeTabsRight - 1 0 - second tab is focused and first tab is selected', async () => {
  const state: MainState = {
    ...ViewletMain.create(1, '', 0, 0, 100, 100),
    activeGroupIndex: 0,
    focusedIndex: 0,
    groups: [
      {
        activeIndex: 0,
        editors: [
          {
            uid: 1,
            uri: '/test/file-1.txt',
          },
          {
            uid: 2,
            uri: '/test/file-2.txt',
          },
          {
            uid: 3,
            uri: '/test/file-3.txt',
          },
        ],
        focusedIndex: 1,
        height: 0,
        tabsUid: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ],
  }
  ViewletStates.set('EditorText', {
    factory: {
      loadContent() {},
      refresh() {},
    },
    renderedState: {},
    state: {},
  })
  const { newState } = await ViewletMainCloseTabsRight.closeTabsRight(state)
  expect(newState.groups[0].editors).toEqual([
    {
      uid: 1,
      uri: '/test/file-1.txt',
    },
    {
      uid: 2,
      uri: '/test/file-2.txt',
    },
  ])
})

test.skip('closeTabsRight - 1 1 - second tab is focused and second tab is selected', async () => {
  const state: MainState = {
    ...ViewletMain.create(1, '', 0, 0, 100, 100),
    activeGroupIndex: 0,
    focusedIndex: 0,
    groups: [
      {
        activeIndex: 1,
        editors: [
          {
            uid: 1,
            uri: '/test/file-1.txt',
          },
          {
            uid: 2,
            uri: '/test/file-2.txt',
          },
          {
            uid: 3,
            uri: '/test/file-3.txt',
          },
        ],
        focusedIndex: 1,
        height: 0,
        tabsUid: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ],
  }
  ViewletStates.set('EditorText', {
    factory: {
      loadContent() {},
      refresh() {},
    },
    renderedState: {},
    state: {},
  })
  const { newState } = await ViewletMainCloseTabsRight.closeTabsRight(state)
  expect(newState.groups[0].editors).toEqual([
    {
      uid: 1,
      uri: '/test/file-1.txt',
    },
    {
      uid: 2,
      uri: '/test/file-2.txt',
    },
  ])
})

test.skip('closeTabsRight - 1 2 - second tab is focused and third tab is selected', async () => {
  const state: MainState = {
    ...ViewletMain.create(1, '', 0, 0, 100, 100),
    activeGroupIndex: 0,
    focusedIndex: 0,
    groups: [
      {
        activeIndex: 2,
        editors: [
          {
            uid: 1,
            uri: '/test/file-1.txt',
          },
          {
            uid: 2,
            uri: '/test/file-2.txt',
          },
          {
            uid: 3,
            uri: '/test/file-3.txt',
          },
        ],
        focusedIndex: 1,
        height: 0,
        tabsUid: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ],
  }
  ViewletStates.set('EditorText', {
    factory: {
      loadContent() {},
      refresh() {},
    },
    renderedState: {},
    state: {},
  })
  const { newState } = await ViewletMainCloseTabsRight.closeTabsRight(state)
  expect(newState.groups[0].editors).toEqual([
    {
      uid: 1,
      uri: '/test/file-1.txt',
    },
    {
      uid: 2,
      uri: '/test/file-2.txt',
    },
  ])
})

test.skip('closeTabsRight - 2 0 - third tab is focused and first tab is selected', async () => {
  const state: MainState = {
    ...ViewletMain.create(1, '', 0, 0, 100, 100),
    activeGroupIndex: 0,
    focusedIndex: 0,
    groups: [
      {
        activeIndex: 0,
        editors: [
          {
            uid: 1,
            uri: '/test/file-1.txt',
          },
          {
            uid: 2,
            uri: '/test/file-2.txt',
          },
          {
            uid: 3,
            uri: '/test/file-3.txt',
          },
        ],
        focusedIndex: 2,
        height: 0,
        tabsUid: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ],
  }
  ViewletStates.set('EditorText', {
    factory: {
      loadContent() {},
      refresh() {},
    },
    renderedState: {},
    state: {},
  })
  const { newState } = await ViewletMainCloseTabsRight.closeTabsRight(state)
  expect(newState.groups[0].editors).toEqual([
    {
      uid: 1,
      uri: '/test/file-1.txt',
    },
    {
      uid: 2,
      uri: '/test/file-2.txt',
    },
    {
      uid: 3,
      uri: '/test/file-3.txt',
    },
  ])
})

test.skip('closeTabsRight - 2 1 - third tab is focused and second tab is selected', async () => {
  const state: MainState = {
    ...ViewletMain.create(1, '', 0, 0, 100, 100),
    activeGroupIndex: 0,
    focusedIndex: 0,
    groups: [
      {
        activeIndex: 1,
        editors: [
          {
            uid: 1,
            uri: '/test/file-1.txt',
          },
          {
            uid: 2,
            uri: '/test/file-2.txt',
          },
          {
            uid: 3,
            uri: '/test/file-3.txt',
          },
        ],
        focusedIndex: 2,
        height: 0,
        tabsUid: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ],
  }
  ViewletStates.set('EditorText', {
    factory: {
      loadContent() {},
      refresh() {},
    },
    renderedState: {},
    state: {},
  })
  const { newState } = await ViewletMainCloseTabsRight.closeTabsRight(state)
  expect(newState.groups[0].editors).toEqual([
    {
      uid: 1,
      uri: '/test/file-1.txt',
    },
    {
      uid: 2,
      uri: '/test/file-2.txt',
    },
    {
      uid: 3,
      uri: '/test/file-3.txt',
    },
  ])
})

test.skip('closeTabsRight - 2 2 - third tab is focused and third tab is selected', async () => {
  const state: MainState = {
    ...ViewletMain.create(1, '', 0, 0, 100, 100),
    activeGroupIndex: 0,
    focusedIndex: 0,
    groups: [
      {
        activeIndex: 1,
        editors: [
          {
            uid: 1,
            uri: '/test/file-1.txt',
          },
          {
            uid: 2,
            uri: '/test/file-2.txt',
          },
          {
            uid: 3,
            uri: '/test/file-3.txt',
          },
        ],
        focusedIndex: 2,
        height: 0,
        tabsUid: 0,
        width: 0,
        x: 0,
        y: 0,
      },
    ],
  }
  ViewletStates.set('EditorText', {
    factory: {
      loadContent() {},
      refresh() {},
    },
    renderedState: {},
    state: {},
  })
  const { newState } = await ViewletMainCloseTabsRight.closeTabsRight(state)
  expect(newState.groups[0].editors).toEqual([
    {
      uid: 1,
      uri: '/test/file-1.txt',
    },
    {
      uid: 2,
      uri: '/test/file-2.txt',
    },
    {
      uid: 3,
      uri: '/test/file-3.txt',
    },
  ])
})
