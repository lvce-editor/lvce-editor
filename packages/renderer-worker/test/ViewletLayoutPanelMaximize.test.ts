import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/ViewletManager/ViewletManager.js', () => ({
  load: jest.fn(async () => []),
}))

const panelWorkerInvocations: any[] = []
let panelWorkerDiffResult: any[] = []
let panelWorkerRenderCommands: any[] = []
let currentPanelView = ''

jest.unstable_mockModule('../src/parts/PanelWorker/PanelWorker.js', () => {
  return {
    invoke: async (method, ...args) => {
      panelWorkerInvocations.push([method, ...args])
      switch (method) {
        case 'Panel.diff2':
          return panelWorkerDiffResult
        case 'Panel.getCurrentViewletId':
          return currentPanelView
        case 'Panel.handlePanelLayoutChanged':
        case 'Panel.toggleView':
          return undefined
        case 'Panel.render2':
          return panelWorkerRenderCommands
        default:
          throw new Error(`unexpected panel worker method ${method}`)
      }
    },
    restart: async () => {},
  }
})

const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')
const LayoutPoints = await import('../src/parts/ViewletLayout/LayoutPoints.ts')
const ViewletManager = await import('../src/parts/ViewletManager/ViewletManager.js')
const ViewletStates = await import('../src/parts/ViewletStates/ViewletStates.js')

beforeEach(() => {
  ViewletStates.reset()
  panelWorkerInvocations.length = 0
  panelWorkerDiffResult = []
  panelWorkerRenderCommands = []
  currentPanelView = ''
  jest.mocked(ViewletManager.load).mockResolvedValue([])
})

const createPanelInstance = (uid = 77) => {
  const instance = {
    factory: {
      resize: async (state, dimensions) => {
        return {
          commands: [],
          newState: {
            ...state,
            ...dimensions,
          },
        }
      },
    },
    moduleId: 'Panel',
    renderedState: {
      uid,
    },
    state: {
      uid,
    },
  }
  ViewletStates.set('Panel', instance)
  ViewletStates.set(uid, instance)
}

const createActivityBarInstance = (uid = 88) => {
  const instance = {
    factory: {
      resize: async (state, dimensions) => {
        return {
          commands: [['Viewlet.setBounds', uid, dimensions.x, dimensions.y, dimensions.width, dimensions.height]],
          newState: {
            ...state,
            ...dimensions,
          },
        }
      },
    },
    moduleId: 'ActivityBar',
    renderedState: {
      uid,
    },
    state: {
      uid,
    },
  }
  ViewletStates.set('ActivityBar', instance)
  ViewletStates.set(uid, instance)
}

test('create initializes panelMaximized to false', () => {
  const state = ViewletLayout.create(1)

  expect(state.panelMaximized).toBe(false)
})

test('create initializes explicitBounds to false', () => {
  const state = ViewletLayout.create(1)

  expect(state.explicitBounds).toBe(false)
})

test('setExplicitBounds enables explicit bounds and resizes layout', async () => {
  createActivityBarInstance()
  const state = {
    ...ViewletLayout.create(1),
    activityBarId: 88,
    activityBarVisible: true,
    activityBarWidth: 48,
    mainVisible: true,
    panelMaxHeight: 600,
    panelMinHeight: 150,
    sideBarMaxWidth: 9_999_999,
    sideBarMinWidth: 170,
    statusBarHeight: 20,
    statusBarVisible: true,
    titleBarHeight: 35,
    titleBarVisible: true,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.setExplicitBounds(state, 480, 320)

  expect(result.newState).toMatchObject({
    explicitBounds: true,
    mainHeight: 265,
    mainLeft: 0,
    mainTop: 35,
    mainWidth: 432,
    windowHeight: 320,
    windowWidth: 480,
  })
  expect(result.commands).toEqual([['Viewlet.setBounds', 88, 432, 35, 48, 265]])
})

test('create initializes panelHeightBeforeMaximize to 0', () => {
  const state = ViewletLayout.create(1)

  expect(state.panelHeightBeforeMaximize).toBe(0)
})

test('resizing the panel updates the activity bar height', async () => {
  createActivityBarInstance()
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    panelHeight: 200,
    panelMaxHeight: 600,
    panelMinHeight: 150,
    panelVisible: true,
    sashId: 'Panel',
    statusBarHeight: 20,
    statusBarVisible: true,
    titleBarHeight: 0,
    titleBarVisible: false,
    windowHeight: 800,
    windowWidth: 1200,
  })

  const shrunken = await ViewletLayout.handleSashPointerMove(state, 0, 400)

  expect(shrunken.newState.activityBarHeight).toBe(400)
  expect(shrunken.commands).toContainEqual(['Viewlet.setBounds', 88, 1152, 0, 48, 400])

  const expanded = await ViewletLayout.handleSashPointerMove(shrunken.newState, 0, 600)

  expect(expanded.newState.activityBarHeight).toBe(600)
  expect(expanded.commands).toContainEqual(['Viewlet.setBounds', 88, 1152, 0, 48, 600])
})

test('maximizePanel enlarges panel and sets panelMaximized to true', async () => {
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 200,
    panelMaxHeight: 600,
    panelVisible: true,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.maximizePanel(state)

  expect(result.newState.panelMaximized).toBe(true)
  expect(result.newState.panelHeightBeforeMaximize).toBe(200)
  // Maximized height = min(windowHeight - titleBar - statusBar - mainMin, panelMaxHeight)
  // = min(800 - 0 - 20 - 100, 600) = 600
  expect(result.newState.panelHeight).toBe(600)
})

test('showPanel selects requested panel view when panel is visible', async () => {
  createPanelInstance()
  panelWorkerDiffResult = [11]
  panelWorkerRenderCommands = [['Viewlet.setPatches', 77, []]]
  const state = {
    ...ViewletLayout.create(1),
    panelView: 'Problems',
    panelVisible: true,
  }

  const result = await ViewletLayout.showPanel(state, 'Terminals', 'file:///workspace/folder')

  expect(result.newState.panelView).toBe('Terminals')
  expect(result.commands).toEqual([['Viewlet.setPatches', 77, []]])
  expect(panelWorkerInvocations).toEqual([
    ['Panel.toggleView', 77, 'Terminals', 'file:///workspace/folder'],
    ['Panel.diff2', 77],
    ['Panel.render2', 77, [11]],
  ])
})

test('showPanel selects requested panel view when panel is hidden', async () => {
  jest.mocked(ViewletManager.load).mockResolvedValue([['Viewlet.create', 'Panel', 77]])
  const state = {
    ...ViewletLayout.create(1),
    panelView: 'Output',
    panelVisible: false,
  }

  const result = await ViewletLayout.showPanel(state, 'Problems')

  expect(result.newState.panelVisible).toBe(true)
  expect(result.newState.panelView).toBe('Problems')
  expect(ViewletManager.load).toHaveBeenCalledWith(expect.objectContaining({ id: 'Panel' }), false, true, undefined)
})

test('showPanel opens a hidden panel at the default height when no height is stored', async () => {
  jest.mocked(ViewletManager.load).mockResolvedValue([['Viewlet.create', 'Panel', 77]])
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 0,
    panelMaxHeight: 600,
    panelMinHeight: 150,
    panelVisible: false,
    statusBarHeight: 20,
    statusBarVisible: true,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.showPanel(state, 'Problems')

  expect(result.newState.panelVisible).toBe(true)
  expect(result.newState.panelHeight).toBe(400)
})

test('showPanel keeps the panel visible when Problems is already selected', async () => {
  createPanelInstance()
  const state = {
    ...ViewletLayout.create(1),
    panelView: 'Problems',
    panelVisible: true,
  }

  const result = await ViewletLayout.showPanel(state, 'Problems')

  expect(result.newState.panelVisible).toBe(true)
  expect(result.newState.panelView).toBe('Problems')
  expect(panelWorkerInvocations).toEqual([
    ['Panel.toggleView', 77, 'Problems', ''],
    ['Panel.diff2', 77],
  ])
})

test('togglePanel selects the requested view when a different panel view is visible', async () => {
  createPanelInstance()
  currentPanelView = 'Problems'
  panelWorkerDiffResult = [11]
  panelWorkerRenderCommands = [['Viewlet.setPatches', 77, []]]
  const state = {
    ...ViewletLayout.create(1),
    panelView: 'Terminals',
    panelVisible: true,
  }

  const result = await ViewletLayout.togglePanel(state, 'Terminals')

  expect(result.newState.panelVisible).toBe(true)
  expect(result.newState.panelView).toBe('Terminals')
  expect(result.commands).toEqual([['Viewlet.setPatches', 77, []]])
  expect(panelWorkerInvocations).toEqual([
    ['Panel.getCurrentViewletId', 77],
    ['Panel.toggleView', 77, 'Terminals', ''],
    ['Panel.diff2', 77],
    ['Panel.render2', 77, [11]],
  ])
})

test('togglePanel hides the panel when the requested view is already visible', async () => {
  createPanelInstance()
  currentPanelView = 'Terminals'
  const state = {
    ...ViewletLayout.create(1),
    panelView: 'Terminals',
    panelVisible: true,
  }

  const result = await ViewletLayout.togglePanel(state, 'Terminals')

  expect(result.newState.panelVisible).toBe(false)
  expect(panelWorkerInvocations).toEqual([['Panel.getCurrentViewletId', 77]])
})

test('maximizePanel notifies panel worker when panel instance exists', async () => {
  createPanelInstance()
  panelWorkerDiffResult = [11]
  panelWorkerRenderCommands = [['Viewlet.setPatches', 77, []]]
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 200,
    panelMaxHeight: 600,
    panelVisible: true,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.maximizePanel(state)

  expect(result.commands).toEqual([['Viewlet.setPatches', 77, []]])
  expect(panelWorkerInvocations).toEqual([
    ['Panel.handlePanelLayoutChanged', 77, { maximized: true }],
    ['Panel.diff2', 77],
    ['Panel.render2', 77, [11]],
  ])
})

test('maximizePanel clamps height to panelMaxHeight', async () => {
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 200,
    panelMaxHeight: 400,
    panelVisible: true,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.maximizePanel(state)

  expect(result.newState.panelMaximized).toBe(true)
  // Computed max would be 680, but panelMaxHeight is 400, so clamped to 400
  expect(result.newState.panelHeight).toBe(400)
})

test('maximizePanel is a no-op when already maximized', async () => {
  createPanelInstance()
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 500,
    panelHeightBeforeMaximize: 200,
    panelMaxHeight: 600,
    panelMaximized: true,
    panelVisible: true,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.maximizePanel(state)

  expect(result).toEqual({
    commands: [],
    newState: state,
  })
  expect(panelWorkerInvocations).toEqual([])
})

test('maximizePanel auto-shows the panel if hidden', async () => {
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 200,
    panelMaxHeight: 600,
    panelVisible: false,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.maximizePanel(state)

  expect(result.newState.panelMaximized).toBe(true)
  expect(result.newState.panelVisible).toBe(true)
})

test('unmaximizePanel restores saved height and clears maximized flag', async () => {
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 680,
    panelHeightBeforeMaximize: 200,
    panelMaxHeight: 600,
    panelMaximized: true,
    panelVisible: true,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.unmaximizePanel(state)

  expect(result.newState.panelMaximized).toBe(false)
  expect(result.newState.panelHeight).toBe(200)
})

test('unmaximizePanel notifies panel worker when panel instance exists', async () => {
  createPanelInstance()
  panelWorkerDiffResult = [11]
  panelWorkerRenderCommands = [['Viewlet.setPatches', 77, []]]
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 680,
    panelHeightBeforeMaximize: 200,
    panelMaxHeight: 600,
    panelMaximized: true,
    panelVisible: true,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.unmaximizePanel(state)

  expect(result.commands).toEqual([['Viewlet.setPatches', 77, []]])
  expect(panelWorkerInvocations).toEqual([
    ['Panel.handlePanelLayoutChanged', 77, { maximized: false }],
    ['Panel.diff2', 77],
    ['Panel.render2', 77, [11]],
  ])
})

test('unmaximizePanel is a no-op when not maximized', async () => {
  createPanelInstance()
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 200,
    panelMaxHeight: 600,
    panelMaximized: false,
    panelVisible: true,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.unmaximizePanel(state)

  expect(result).toEqual({
    commands: [],
    newState: state,
  })
  expect(panelWorkerInvocations).toEqual([])
})

test('unmaximizePanel is a no-op when panel is hidden', async () => {
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 200,
    panelHeightBeforeMaximize: 200,
    panelMaxHeight: 600,
    panelMaximized: true,
    panelVisible: false,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.unmaximizePanel(state)

  expect(result).toEqual({
    commands: [],
    newState: state,
  })
})

test('maximizePanel then unmaximizePanel round-trips to original height', async () => {
  const state = {
    ...ViewletLayout.create(1),
    panelHeight: 200,
    panelMaxHeight: 600,
    panelVisible: true,
    statusBarHeight: 20,
    titleBarHeight: 0,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const maximized = await ViewletLayout.maximizePanel(state)
  const unmaximized = await ViewletLayout.unmaximizePanel(maximized.newState)

  expect(unmaximized.newState.panelMaximized).toBe(false)
  expect(unmaximized.newState.panelHeight).toBe(200)
})
