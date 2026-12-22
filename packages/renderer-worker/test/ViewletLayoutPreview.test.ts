import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/SaveState/SaveState.js', () => {
  return {
    saveViewletState: jest.fn(() => undefined),
    saveViewletStateWithStorageId: jest.fn(() => undefined),
  }
})

jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => {
  return {
    executeViewletCommand: jest.fn(),
    disposeFunctional: jest.fn(() => []),
    resize: jest.fn(() => []),
  }
})

jest.unstable_mockModule('../src/parts/ViewletManager/ViewletManager.js', () => {
  return {
    load: jest.fn(() => []),
  }
})

jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => {
  return {
    getAllInstances: jest.fn(() => ({})),
    getInstance: jest.fn(() => undefined),
    getState: jest.fn(() => ({ uid: 12 })),
    setState: jest.fn(() => undefined),
  }
})

const SaveState = await import('../src/parts/SaveState/SaveState.js')
const Viewlet = await import('../src/parts/Viewlet/Viewlet.js')
const ViewletManager = await import('../src/parts/ViewletManager/ViewletManager.js')
const HtmlPreviewUrl = await import('../src/parts/HtmlPreviewUrl/HtmlPreviewUrl.js')
const GetWebAssetUrl = await import('../src/parts/GetWebAssetUrl/GetWebAssetUrl.js')
const SideBarLocationType = await import('../src/parts/SideBarLocationType/SideBarLocationType.js')
const LayoutPoints = await import('../src/parts/ViewletLayout/LayoutPoints.ts')
const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')
const ViewletLayoutRender2 = await import('../src/parts/ViewletLayout/ViewletLayoutRender2.ts')
const ViewletStates = await import('../src/parts/ViewletStates/ViewletStates.js')

beforeEach(() => {
  jest.resetAllMocks()
  // @ts-ignore
  SaveState.saveViewletState.mockResolvedValue(undefined)
  // @ts-ignore
  SaveState.saveViewletStateWithStorageId.mockResolvedValue(undefined)
  // @ts-ignore
  Viewlet.disposeFunctional.mockReturnValue([])
  // @ts-ignore
  Viewlet.resize.mockResolvedValue([])
  // @ts-ignore
  ViewletManager.load.mockResolvedValue([['Viewlet.createFunctionalRoot', 'Preview', 1, true]])
  // @ts-ignore
  ViewletStates.getAllInstances.mockReturnValue({})
  // @ts-ignore
  ViewletStates.getInstance.mockReturnValue(undefined)
  // @ts-ignore
  ViewletStates.getState.mockReturnValue({ uid: 12 })
})

test('loadContent enables preview sash when preview is restored', () => {
  const state = ViewletLayout.create(1)

  const result = ViewletLayout.loadContent(state, {
    Layout: {
      bounds: {
        windowWidth: 1200,
        windowHeight: 800,
      },
    },
    previewVisible: true,
    previewWidth: 400,
  })

  expect(result).toMatchObject({
    previewVisible: true,
    previewSashVisible: true,
    previewViewletId: 'Preview',
  })
})

test('loadContent places chat 2 in the secondary side bar by default', () => {
  const result = ViewletLayout.loadContent(ViewletLayout.create(1), {
    Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
  })

  expect(result).toMatchObject({
    secondarySideBarView: 'chat2.views.chat',
    secondarySideBarViewlets: ['chat2.views.chat'],
  })
})

test('loadContent preserves standalone display mode for authentication', () => {
  const result = ViewletLayout.loadContent(ViewletLayout.create(1), {
    Layout: { bounds: { isStandalone: true, windowWidth: 412, windowHeight: 915 } },
  })

  expect(result.isStandalone).toBe(true)
})

test('toggleSecondarySideBar opens the default chat 2 view', async () => {
  const initial = ViewletLayout.loadContent(ViewletLayout.create(1), {
    Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
  })

  const result = await ViewletLayout.toggleSecondarySideBar(initial)

  expect(result.newState).toMatchObject({
    secondarySideBarView: 'chat2.views.chat',
    secondarySideBarVisible: true,
  })
})

test('loadContent migrates the previous default chat placement to chat 2', () => {
  const result = ViewletLayout.loadContent(ViewletLayout.create(1), {
    Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
    secondarySideBarView: 'Chat',
    secondarySideBarViewlets: [],
  })

  expect(result).toMatchObject({
    secondarySideBarView: 'chat2.views.chat',
    secondarySideBarViewlets: ['chat2.views.chat'],
  })
})

test('loadContent migrates the legacy chat viewlet inside moved secondary sidebar viewlets', () => {
  const result = ViewletLayout.loadContent(ViewletLayout.create(1), {
    Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
    secondarySideBarView: 'Explorer',
    secondarySideBarViewlets: ['Chat', 'Search', 'chat2.views.chat'],
  })

  expect(result).toMatchObject({
    secondarySideBarViewlets: ['chat2.views.chat', 'Search'],
  })
})

test('layout save and restore preserve moved secondary sidebar viewlets', () => {
  const state = {
    ...ViewletLayout.create(1),
    secondarySideBarViewlets: ['Explorer', 'Search'],
  }

  expect(ViewletLayout.saveState(state).secondarySideBarViewlets).toEqual(['Explorer', 'Search'])
  expect(
    ViewletLayout.loadContent(state, {
      Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
      secondarySideBarViewlets: ['Explorer', 'Search'],
    }),
  ).toMatchObject({
    secondarySideBarViewlets: ['Explorer', 'Search'],
  })
})

test('loadContent restores both preview areas independently', () => {
  const state = ViewletLayout.create(1)

  const result = ViewletLayout.loadContent(state, {
    Layout: {
      bounds: {
        windowWidth: 1200,
        windowHeight: 800,
      },
    },
    previewUri: 'simple-browser://',
    previewViewletId: 'SimpleBrowser',
    previewVisible: true,
    previewWidth: 400,
    secondaryPreviewUri: 'gpt-voice.views.default',
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 400,
  })
  expect(result).toMatchObject({
    previewLeft: 400,
    previewSashVisible: true,
    previewUri: 'simple-browser://',
    previewVisible: true,
    secondaryPreviewLeft: 800,
    secondaryPreviewSashVisible: true,
    secondaryPreviewUri: 'gpt-voice.views.default',
    secondaryPreviewVisible: true,
  })
})

test('loadContent restores vertically stacked preview areas', () => {
  const state = ViewletLayout.create(1)

  const result = ViewletLayout.loadContent(state, {
    Layout: {
      bounds: {
        windowWidth: 1200,
        windowHeight: 800,
      },
    },
    previewHeight: 300,
    previewOrientation: 'vertical',
    previewVisible: true,
    previewWidth: 400,
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 400,
  })

  expect(result).toMatchObject({
    previewHeight: 300,
    previewLeft: 800,
    previewOrientation: 'vertical',
    previewTop: 20,
    previewWidth: 400,
    secondaryPreviewHeight: 480,
    secondaryPreviewLeft: 800,
    secondaryPreviewTop: 320,
    secondaryPreviewWidth: 400,
  })
  expect(ViewletLayout.saveState(result)).toMatchObject({
    previewHeight: 300,
    previewOrientation: 'vertical',
  })
})

test('loadSecondaryPreviewIfVisible restores the simple browser in the secondary preview', async () => {
  const state = ViewletLayout.create(1)

  const result = ViewletLayout.loadContent(state, {
    Layout: {
      bounds: {
        windowWidth: 1200,
        windowHeight: 800,
      },
    },
    secondaryPreviewUri: 'simple-browser://12',
    secondaryPreviewViewletId: 'SimpleBrowser',
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 400,
  })

  expect(result).toMatchObject({
    secondaryPreviewUri: 'simple-browser://12',
    secondaryPreviewViewletId: 'SimpleBrowser',
    secondaryPreviewVisible: true,
  })
  // @ts-ignore
  ViewletStates.getState.mockReturnValue(result)

  await ViewletLayout.loadSecondaryPreviewIfVisible(result)

  expect(ViewletManager.load).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'SimpleBrowser',
      uri: 'simple-browser://12',
    }),
    false,
    true,
    undefined,
  )
})

test('loadPreviewIfVisible restores the simple browser preview', async () => {
  const state = ViewletLayout.loadContent(ViewletLayout.create(1), {
    Layout: {
      bounds: {
        windowWidth: 1200,
        windowHeight: 800,
      },
    },
    previewUri: 'simple-browser://',
    previewViewletId: 'SimpleBrowser',
    previewVisible: true,
    previewWidth: 400,
  })
  // @ts-ignore
  ViewletStates.getState.mockReturnValue(state)

  await ViewletLayout.loadPreviewIfVisible(state)

  expect(ViewletManager.load).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'SimpleBrowser',
      uri: 'simple-browser://',
    }),
    false,
    true,
    undefined,
  )
  expect(Viewlet.resize).not.toHaveBeenCalled()
})

test('loadSecondaryPreviewIfVisible restores its extension view', async () => {
  const state = ViewletLayout.loadContent(ViewletLayout.create(1), {
    Layout: {
      bounds: {
        windowWidth: 1200,
        windowHeight: 800,
      },
    },
    secondaryPreviewUri: 'gpt-voice.views.default',
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 400,
  })
  // @ts-ignore
  ViewletStates.getState.mockReturnValue(state)

  await ViewletLayout.loadSecondaryPreviewIfVisible(state)

  expect(ViewletManager.load).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'ExtensionView',
      uri: 'gpt-voice.views.default',
      width: 400,
      x: 800,
    }),
    false,
    true,
    undefined,
  )
})

test('loadPreviewIfVisible uses the latest preview bounds when the window is resized during restore', async () => {
  const state = ViewletLayout.loadContent(ViewletLayout.create(1), {
    Layout: {
      bounds: {
        windowWidth: 1200,
        windowHeight: 800,
      },
    },
    previewUri: 'simple-browser://',
    previewViewletId: 'SimpleBrowser',
    previewVisible: true,
    previewWidth: 400,
  })
  const latestState = LayoutPoints.getPoints({
    ...state,
    windowWidth: 1600,
    windowHeight: 900,
  })
  // @ts-ignore
  ViewletStates.getState.mockReturnValue(latestState)

  const result = await ViewletLayout.loadPreviewIfVisible(state)
  // @ts-ignore
  const loadedViewlet = ViewletManager.load.mock.calls[0][0]
  const latestBounds = {
    x: latestState.previewLeft,
    y: latestState.previewTop,
    width: latestState.previewWidth,
    height: latestState.previewHeight,
  }

  expect(Viewlet.resize).toHaveBeenCalledWith(loadedViewlet.uid, latestBounds)
  expect(result.newState).toMatchObject({
    previewHeight: latestBounds.height,
    previewLeft: latestBounds.x,
    previewTop: latestBounds.y,
    previewWidth: latestBounds.width,
  })
})

test('loadContent ignores saved layout when restore is disabled', () => {
  const state = ViewletLayout.create(1)

  const result = ViewletLayout.loadContent(state, {
    Layout: {
      bounds: {
        windowWidth: 1200,
        windowHeight: 800,
      },
    },
    panelVisible: true,
    previewVisible: true,
    restore: false,
    secondarySideBarVisible: true,
    sideBarView: 'Search',
  })

  expect(result).toMatchObject({
    panelVisible: false,
    previewVisible: false,
    restore: false,
    secondarySideBarVisible: false,
    sideBarView: 'Explorer',
    sideBarVisible: true,
  })
})

test('showPreview enables preview sash', async () => {
  const state = {
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    statusBarHeight: 20,
    titleBarHeight: 35,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.showPreview(state, 'file:///test.html')

  expect(result.newState).toMatchObject({
    previewVisible: true,
    previewSashVisible: true,
    previewUri: 'html-preview:///file/test.html',
    previewViewletId: 'SimpleBrowser',
  })
})

test('showPreview opens memfs HTML with a readable preview URL', async () => {
  const state = {
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    statusBarHeight: 20,
    titleBarHeight: 35,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.showPreview(state, 'memfs://inventing-on-principles.html')

  expect(result.newState).toMatchObject({
    previewVisible: true,
    previewUri: 'html-preview:///memfs/inventing-on-principles.html',
    previewViewletId: 'SimpleBrowser',
  })
})

test('showPreview keeps the preview hidden until its viewlet has loaded', async () => {
  let resolveLoad: (commands: unknown[][]) => void = () => {}
  const loading = new Promise<unknown[][]>((resolve) => {
    resolveLoad = resolve
  })
  let latestState
  // @ts-ignore
  ViewletManager.load.mockReturnValue(loading)
  // @ts-ignore
  ViewletStates.setState.mockImplementation((_uid, state) => {
    latestState = state
  })
  // @ts-ignore
  ViewletStates.getState.mockImplementation(() => latestState)
  const state = {
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    statusBarHeight: 20,
    titleBarHeight: 35,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const resultPromise = ViewletLayout.showPreview(state, 'file:///test.html')

  expect(latestState).toMatchObject({
    previewVisible: false,
    previewUri: 'html-preview:///file/test.html',
  })

  resolveLoad([['Viewlet.createFunctionalRoot', 'Preview', 2, true]])
  const result = await resultPromise
  expect(result.newState).toMatchObject({
    previewVisible: true,
    previewUri: 'html-preview:///file/test.html',
  })
})

test('showPreview opens the simple browser in the preview area', async () => {
  const state = {
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    statusBarHeight: 20,
    titleBarHeight: 35,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.showPreview(state, 'simple-browser://')

  expect(result.newState).toMatchObject({
    previewVisible: true,
    previewSashVisible: true,
    previewUri: 'simple-browser://',
    previewViewletId: 'SimpleBrowser',
  })
  expect(ViewletManager.load).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'SimpleBrowser',
      uri: 'simple-browser://',
    }),
    false,
    true,
    undefined,
  )
})

test('showPreview opens the packaged accounts view in the simple browser', async () => {
  const state = {
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    statusBarHeight: 20,
    titleBarHeight: 35,
    windowHeight: 800,
    windowWidth: 1200,
  }
  const accountsUrl = GetWebAssetUrl.getWebAssetUrl(
    '/test',
    'packages/renderer-worker/node_modules/@lvce-editor/accounts-view/index.html',
    'lvce-oss://-',
  )
  const previewUrl = HtmlPreviewUrl.encode(accountsUrl)

  const result = await ViewletLayout.showPreview(state, accountsUrl)

  expect(result.newState).toMatchObject({
    previewVisible: true,
    previewUri: previewUrl,
    previewViewletId: 'SimpleBrowser',
  })
  expect(ViewletManager.load).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'SimpleBrowser',
      uri: previewUrl,
    }),
    false,
    true,
    undefined,
  )

  const reopenedState = { ...result.newState, previewId: 7 }
  await ViewletLayout.showPreview(reopenedState, accountsUrl)
  expect(Viewlet.executeViewletCommand).toHaveBeenCalledWith(7, 'openTab', previewUrl, 'foreground-tab')
})

test('showPreview opens HTML in the existing browser without a second preview area', async () => {
  const state = { ...ViewletLayout.create(1), previewVisible: true, previewViewletId: 'SimpleBrowser', previewId: 7 }
  const result = await ViewletLayout.showPreview(state, 'file:///test.html')
  expect(result).toEqual({ newState: state, commands: [] })
  expect(Viewlet.executeViewletCommand).toHaveBeenCalledWith(7, 'openTab', 'html-preview:///file/test.html', 'foreground-tab')
  expect(ViewletManager.load).not.toHaveBeenCalled()
  expect(Viewlet.disposeFunctional).not.toHaveBeenCalled()
})

test.each([
  ['left', SideBarLocationType.Left],
  ['right', SideBarLocationType.Right],
])('preview uses the space below the shortened status bar with the side bar on the %s', (_name, sideBarLocation) => {
  const state = LayoutPoints.getPoints(
    {
      ...ViewletLayout.create(1),
      previewMinWidth: 100,
      previewVisible: true,
      previewWidth: 400,
      statusBarHeight: 20,
      statusBarVisible: true,
      titleBarHeight: 35,
      titleBarVisible: true,
      windowHeight: 800,
      windowWidth: 1200,
    },
    sideBarLocation,
  )

  expect(state).toMatchObject({
    previewHeight: 765,
    previewLeft: 800,
    previewTop: 35,
    previewWidth: 400,
    statusBarWidth: 800,
  })
})

test.each([
  ['left', SideBarLocationType.Left],
  ['right', SideBarLocationType.Right],
])('hidden status bar leaves the main and preview areas at full height with the side bar on the %s', (_name, sideBarLocation) => {
  const state = LayoutPoints.getPoints(
    {
      ...ViewletLayout.create(1),
      previewMinWidth: 100,
      previewVisible: true,
      previewWidth: 400,
      statusBarHeight: 20,
      statusBarVisible: false,
      titleBarHeight: 35,
      titleBarVisible: true,
      windowHeight: 800,
      windowWidth: 1200,
    },
    sideBarLocation,
  )

  expect(state).toMatchObject({
    mainHeight: 765,
    previewHeight: 765,
    statusBarTop: 800,
  })
})

test.each([
  ['left', SideBarLocationType.Left],
  ['right', SideBarLocationType.Right],
])('primary and secondary previews form three columns with the side bar on the %s', (_name, sideBarLocation) => {
  const state = LayoutPoints.getPoints(
    {
      ...ViewletLayout.create(1),
      previewMinWidth: 100,
      previewVisible: true,
      previewWidth: 400,
      secondaryPreviewMinWidth: 100,
      secondaryPreviewVisible: true,
      secondaryPreviewWidth: 400,
      statusBarHeight: 20,
      statusBarVisible: true,
      titleBarHeight: 35,
      titleBarVisible: true,
      windowHeight: 800,
      windowWidth: 1200,
    },
    sideBarLocation,
  )

  expect(state).toMatchObject({
    panelWidth: 400,
    previewLeft: 400,
    previewWidth: 400,
    secondaryPreviewLeft: 800,
    secondaryPreviewWidth: 400,
    statusBarWidth: 400,
  })
})

test.each([
  ['left', SideBarLocationType.Left],
  ['right', SideBarLocationType.Right],
])('togglePreviewOrientation stacks both previews with the side bar on the %s', async (_name, sideBarLocation) => {
  const state = LayoutPoints.getPoints(
    {
      ...ViewletLayout.create(1),
      previewMinHeight: 100,
      previewMinWidth: 100,
      previewVisible: true,
      previewWidth: 400,
      secondaryPreviewMinHeight: 100,
      secondaryPreviewMinWidth: 100,
      secondaryPreviewVisible: true,
      secondaryPreviewWidth: 400,
      statusBarHeight: 20,
      statusBarVisible: true,
      titleBarHeight: 20,
      titleBarVisible: true,
      windowHeight: 800,
      windowWidth: 1200,
    },
    sideBarLocation,
  )

  const result = await ViewletLayout.togglePreviewOrientation(state)

  expect(result.newState).toMatchObject({
    panelWidth: 800,
    previewHeight: 390,
    previewLeft: 800,
    previewOrientation: 'vertical',
    previewTop: 20,
    previewWidth: 400,
    secondaryPreviewHeight: 390,
    secondaryPreviewLeft: 800,
    secondaryPreviewTop: 410,
    secondaryPreviewWidth: 400,
    statusBarWidth: 800,
  })

  const horizontalResult = await ViewletLayout.togglePreviewOrientation(result.newState)

  expect(horizontalResult.newState).toMatchObject({
    panelWidth: 400,
    previewHeight: 780,
    previewLeft: 400,
    previewOrientation: 'horizontal',
    previewWidth: 400,
    secondaryPreviewHeight: 780,
    secondaryPreviewLeft: 800,
    secondaryPreviewTop: 20,
    secondaryPreviewWidth: 400,
    statusBarWidth: 400,
  })
})

test('resizing the divider between vertically stacked previews changes their heights', async () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    previewHeight: 300,
    previewMinHeight: 100,
    previewMinWidth: 100,
    previewOrientation: 'vertical',
    previewVisible: true,
    previewWidth: 400,
    sashId: 'SecondaryPreview',
    secondaryPreviewMinHeight: 100,
    secondaryPreviewMinWidth: 100,
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 400,
    statusBarHeight: 20,
    statusBarVisible: true,
    titleBarHeight: 20,
    titleBarVisible: true,
    windowHeight: 800,
    windowWidth: 1200,
  })

  const result = await ViewletLayout.handleSashPointerMove(state, 800, 500)

  expect(result.newState).toMatchObject({
    previewHeight: 480,
    secondaryPreviewHeight: 300,
    secondaryPreviewTop: 500,
  })
})

test('showSecondaryPreview keeps an open primary preview mounted', async () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    panelHeight: 200,
    panelMaxHeight: 600,
    panelMinHeight: 150,
    panelVisible: true,
    previewId: 7,
    previewMinWidth: 100,
    previewUri: 'simple-browser://',
    previewViewletId: 'SimpleBrowser',
    previewVisible: true,
    previewWidth: 400,
    secondaryPreviewMinWidth: 100,
    secondaryPreviewWidth: 400,
    statusBarHeight: 20,
    statusBarVisible: true,
    titleBarHeight: 35,
    titleBarVisible: true,
    windowHeight: 800,
    windowWidth: 1200,
  })

  const result = await ViewletLayout.showSecondaryPreview(state, 'gpt-voice.views.default')

  expect(result.newState).toMatchObject({
    previewId: 7,
    previewUri: 'simple-browser://',
    previewVisible: true,
    secondaryPreviewUri: 'gpt-voice.views.default',
    secondaryPreviewViewletId: 'ExtensionView',
    secondaryPreviewVisible: true,
  })
  expect(Viewlet.disposeFunctional).not.toHaveBeenCalledWith(7)
  expect(ViewletManager.load).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'ExtensionView',
      uri: 'gpt-voice.views.default',
      x: 800,
      width: 400,
    }),
    false,
    true,
    undefined,
  )
  expect(result.newState.secondaryPreviewHeight).toBe(result.newState.windowHeight - result.newState.secondaryPreviewTop)
  expect(result.commands).toContainEqual([
    'Viewlet.setBounds',
    expect.any(Number),
    0,
    0,
    result.newState.secondaryPreviewWidth,
    result.newState.secondaryPreviewHeight,
  ])
})

test('showPreview keeps code visible when voice chat is already open', async () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    panelHeight: 200,
    panelMaxHeight: 600,
    panelMinHeight: 150,
    panelVisible: true,
    previewMinWidth: 100,
    secondaryPreviewId: 8,
    secondaryPreviewMinWidth: 100,
    secondaryPreviewUri: 'gpt-voice.views.default',
    secondaryPreviewViewletId: 'ExtensionView',
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 600,
    statusBarHeight: 20,
    statusBarVisible: true,
    titleBarHeight: 35,
    titleBarVisible: true,
    windowHeight: 800,
    windowWidth: 1200,
  })

  const result = await ViewletLayout.showPreview(state, 'simple-browser://')

  expect(result.newState).toMatchObject({
    previewLeft: 400,
    previewUri: 'simple-browser://',
    previewVisible: true,
    previewWidth: 400,
    secondaryPreviewId: 8,
    secondaryPreviewLeft: 800,
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 400,
  })
  expect(Viewlet.disposeFunctional).not.toHaveBeenCalledWith(8)
  expect(result.newState.previewHeight).toBe(result.newState.windowHeight - result.newState.previewTop)
  expect(result.commands).toContainEqual(['Viewlet.setBounds', expect.any(Number), 0, 0, result.newState.previewWidth, result.newState.previewHeight])
})

test('hideSecondaryPreview leaves the primary preview mounted', async () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    previewId: 7,
    previewMinWidth: 100,
    previewUri: 'simple-browser://',
    previewViewletId: 'SimpleBrowser',
    previewVisible: true,
    previewWidth: 400,
    secondaryPreviewActionsUid: 9,
    secondaryPreviewId: 8,
    secondaryPreviewMinWidth: 100,
    secondaryPreviewUri: 'gpt-voice.views.default',
    secondaryPreviewViewletId: 'ExtensionView',
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 400,
    statusBarHeight: 20,
    titleBarHeight: 35,
    windowHeight: 800,
    windowWidth: 1200,
  })

  const result = await ViewletLayout.hideSecondaryPreview(state)

  expect(result.newState).toMatchObject({
    previewId: 7,
    previewUri: 'simple-browser://',
    previewVisible: true,
    secondaryPreviewActionsUid: -1,
    secondaryPreviewId: -1,
    secondaryPreviewVisible: false,
  })
  expect(Viewlet.disposeFunctional).toHaveBeenCalledWith(8)
  expect(Viewlet.disposeFunctional).toHaveBeenCalledWith(9)
  expect(Viewlet.disposeFunctional).not.toHaveBeenCalledWith(7)
})

test('resizing the primary preview preserves the secondary preview width', async () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    previewId: 7,
    previewMinWidth: 100,
    previewVisible: true,
    previewWidth: 400,
    sashId: 'Preview',
    secondaryPreviewId: 8,
    secondaryPreviewMinWidth: 100,
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 400,
    statusBarHeight: 20,
    titleBarHeight: 35,
    windowHeight: 800,
    windowWidth: 1200,
  })

  const result = await ViewletLayout.handleSashPointerMove(state, 350, 400)

  expect(result.newState).toMatchObject({
    previewLeft: 350,
    previewWidth: 450,
    secondaryPreviewLeft: 800,
    secondaryPreviewWidth: 400,
  })
})

test('maximizing the window keeps the browser preview at half of the window width', async () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    previewMinWidth: 100,
    previewUri: 'simple-browser://',
    previewViewletId: 'SimpleBrowser',
    previewVisible: true,
    previewWidth: 480,
    sideBarMinWidth: 170,
    sideBarVisible: true,
    sideBarWidth: 240,
    titleBarHeight: 35,
    windowHeight: 1000,
    windowWidth: 960,
  })

  const maximized = await ViewletLayout.handleResize(state, 1920, 1080)

  expect(maximized.newState).toMatchObject({
    previewLeft: 960,
    previewWidth: 960,
    windowWidth: 1920,
  })

  const restored = await ViewletLayout.handleResize(maximized.newState, 960, 1000)

  expect(restored.newState).toMatchObject({
    previewLeft: 480,
    previewWidth: 480,
    windowWidth: 960,
  })
})

test('resizing the window keeps the share of both side by side preview areas', async () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    previewMinWidth: 100,
    previewVisible: true,
    previewWidth: 300,
    secondaryPreviewMinWidth: 100,
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: 200,
    titleBarHeight: 35,
    windowHeight: 800,
    windowWidth: 1000,
  })

  const result = await ViewletLayout.handleResize(state, 2000, 800)

  expect(result.newState).toMatchObject({
    previewLeft: 1000,
    previewWidth: 600,
    secondaryPreviewLeft: 1600,
    secondaryPreviewWidth: 400,
  })
})

test('double clicking the preview sash resets the preview to half the window width', async () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    previewMinWidth: 100,
    previewVisible: true,
    previewWidth: 400,
    sideBarMinWidth: 170,
    sideBarVisible: true,
    sideBarWidth: 240,
    windowHeight: 800,
    windowWidth: 1200,
  })

  const result = await ViewletLayout.handleSashDoubleClick(state, 'Preview')

  expect(result.newState).toMatchObject({
    previewLeft: 600,
    previewWidth: 600,
  })
})

test.each([
  ['left', SideBarLocationType.Left],
  ['right', SideBarLocationType.Right],
])('panel ends at the preview and preview uses the space beside it with the side bar on the %s', (_name, sideBarLocation) => {
  const state = LayoutPoints.getPoints(
    {
      ...ViewletLayout.create(1),
      panelHeight: 200,
      panelMaxHeight: 600,
      panelMinHeight: 150,
      panelVisible: true,
      previewMinWidth: 100,
      previewVisible: true,
      previewWidth: 400,
      statusBarHeight: 20,
      statusBarVisible: true,
      titleBarHeight: 35,
      titleBarVisible: true,
      windowHeight: 800,
      windowWidth: 1200,
    },
    sideBarLocation,
  )

  expect(state).toMatchObject({
    panelHeight: 200,
    panelLeft: 0,
    panelTop: 580,
    panelWidth: 800,
    previewHeight: 765,
    previewLeft: 800,
    previewTop: 35,
    previewWidth: 400,
  })
})

test('showPreview replaces an open file preview with the simple browser', async () => {
  const state = {
    ...ViewletLayout.create(1),
    previewHeight: 600,
    previewId: 7,
    previewLeft: 600,
    previewTop: 35,
    previewUri: 'file:///test.html',
    previewVisible: true,
    previewWidth: 600,
  }

  const result = await ViewletLayout.showPreview(state, 'simple-browser://')

  expect(SaveState.saveViewletStateWithStorageId).toHaveBeenCalledWith(7, 'Preview')
  expect(Viewlet.disposeFunctional).toHaveBeenCalledWith(7)
  expect(ViewletManager.load).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'SimpleBrowser',
      uri: 'simple-browser://',
      x: 600,
      y: 35,
      width: 600,
      height: 600,
    }),
    false,
    true,
    undefined,
  )
  expect(result.newState).toMatchObject({
    previewUri: 'simple-browser://',
    previewViewletId: 'SimpleBrowser',
    previewVisible: true,
  })
})

test('resizing the preview updates the adjoining layout and preserves its vertical position', async () => {
  const state = {
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    mainWidth: 752,
    panelVisible: true,
    panelWidth: 800,
    previewHeight: 745,
    previewId: 7,
    previewLeft: 800,
    previewMinWidth: 100,
    previewTop: 35,
    previewUri: 'simple-browser://',
    previewViewletId: 'SimpleBrowser',
    previewVisible: true,
    previewWidth: 400,
    sashId: 'Preview',
    sideBarVisible: false,
    statusBarHeight: 20,
    statusBarVisible: true,
    statusBarWidth: 800,
    titleBarHeight: 35,
    titleBarVisible: true,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.handleSashPointerMove(state, 700, 400)

  // The panel stops at the activity bar (652 to 700), so it spans the main area and not the activity bar.
  expect(result.newState).toMatchObject({
    activityBarLeft: 652,
    mainWidth: 652,
    panelWidth: 652,
    previewHeight: 765,
    previewLeft: 700,
    previewTop: 35,
    previewWidth: 500,
    statusBarWidth: 700,
  })
})

test('hidePreview disables preview sash', async () => {
  const state = {
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    previewId: 7,
    previewSashVisible: true,
    previewVisible: true,
    statusBarHeight: 20,
    titleBarHeight: 35,
    windowHeight: 800,
    windowWidth: 1200,
  }

  const result = await ViewletLayout.hidePreview(state)

  expect(result.newState).toMatchObject({
    previewId: -1,
    previewVisible: false,
    previewSashVisible: false,
  })
  expect(SaveState.saveViewletStateWithStorageId).toHaveBeenCalledWith(7, 'Preview')
  expect(Viewlet.disposeFunctional).toHaveBeenCalledWith(7)
})

test('showPreview restores the resized preview width after hiding', async () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    previewId: 7,
    previewMinWidth: 100,
    previewUri: 'file:///test.html',
    previewViewletId: 'Preview',
    previewVisible: true,
    previewWidth: 400,
    statusBarHeight: 20,
    titleBarHeight: 35,
    windowHeight: 1080,
    windowWidth: 1920,
  })

  const hidden = await ViewletLayout.hidePreview(state)
  const reopened = await ViewletLayout.showPreview(hidden.newState, 'file:///test.html')

  expect(reopened.newState).toMatchObject({
    previewLeft: 1520,
    previewVisible: true,
    previewWidth: 400,
  })
})

test.each([SideBarLocationType.Left, SideBarLocationType.Right])(
  'bottom-left browser keeps the right preview full height (%s)',
  (sideBarLocation) => {
    const initial = ViewletLayout.loadContent(ViewletLayout.create(1), {
      Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
      previewVisible: true,
      previewWidth: 600,
      previewViewletId: 'SimpleBrowser',
      sideBarLocation,
    })
    const result = LayoutPoints.getPoints({
      ...initial,
      secondaryPreviewVisible: true,
      secondaryPreviewPlacement: 'bottomLeft',
      secondaryPreviewHeight: 350,
    })
    expect(result.previewLeft).toBe(initial.previewLeft)
    expect(result.previewHeight).toBe(initial.previewHeight)
    expect(result.secondaryPreviewLeft).toBe(0)
    expect(result.secondaryPreviewWidth).toBe(initial.previewLeft)
    expect(result.secondaryPreviewTop).toBe(450)
    expect(result.secondaryPreviewHeight).toBe(350)
    expect(result.mainTop + result.mainHeight).toBeLessThanOrEqual(result.secondaryPreviewTop)
    const resized = LayoutPoints.getPoints({ ...result, windowWidth: 1000, windowHeight: 500 })
    expect(resized.secondaryPreviewTop + resized.secondaryPreviewHeight).toBe(500)
    expect(resized.secondaryPreviewWidth).toBe(resized.previewLeft)
    expect(resized.mainHeight).toBeGreaterThan(0)
    const closed = LayoutPoints.getPoints({ ...result, secondaryPreviewVisible: false })
    expect(closed.mainHeight).toBe(initial.mainHeight)
  },
)

test('invalid browser drops leave preview slots and source intact', async () => {
  const state = { ...ViewletLayout.create(1), browserTabDragSource: 3, previewLeft: 600, windowHeight: 800 }
  const result = await ViewletLayout.handleBrowserTabDrop(state, 900, 700)
  expect(result.newState).toEqual({ ...state, browserTabDragSource: undefined })
  expect(ViewletManager.load).not.toHaveBeenCalled()
  expect(Viewlet.executeViewletCommand).not.toHaveBeenCalled()
})

test('allows a bottom-left browser tab drag back to a right Simple Browser preview', async () => {
  const source = { hostState: { draggedTabBrowserViewId: 10, isDraggingTab: true } }
  // @ts-ignore
  ViewletStates.getInstance.mockReturnValue({ state: source })
  const state = {
    ...ViewletLayout.create(1),
    browserTabDragSource: 3,
    previewId: 4,
    previewLeft: 600,
    previewVisible: true,
    previewViewletId: 'SimpleBrowser',
    secondaryPreviewId: 3,
    secondaryPreviewPlacement: 'bottomLeft' as const,
    secondaryPreviewVisible: true,
    titleBarVisible: true,
    titleBarHeight: 40,
    windowHeight: 800,
    windowWidth: 1200,
  }
  const result = await ViewletLayout.handleBrowserTabDrop(state, 900, 500)
  expect(result.newState).toEqual({ ...state, browserTabDragSource: undefined })
  expect(Viewlet.executeViewletCommand).toHaveBeenCalledWith(3, 'moveTabToBrowser', 10, 4)
})

test('begins a return drag only from a bottom-left browser with an active tab drag', async () => {
  const source = { hostState: { draggedTabBrowserViewId: 10, hasLoginChallenge: false, isDraggingTab: true } }
  // @ts-ignore
  ViewletStates.getInstance.mockReturnValue({ state: source })
  const state = {
    ...ViewletLayout.create(1),
    previewId: 4,
    previewVisible: true,
    previewViewletId: 'SimpleBrowser',
    secondaryPreviewId: 3,
    secondaryPreviewPlacement: 'bottomLeft' as const,
    secondaryPreviewVisible: true,
  }
  const result = await ViewletLayout.beginBrowserTabDrag(state, 3)
  expect(result.newState.browserTabDragSource).toBe(3)
  expect(Viewlet.executeViewletCommand).toHaveBeenCalledWith(4, 'hideForTabDrag')
  const unsupported = (await ViewletLayout.beginBrowserTabDrag({ ...state, previewViewletId: 'Preview' }, 3)).newState
  expect(unsupported.previewViewletId).toBe('Preview')
  expect(unsupported.browserTabDragSource).toBeUndefined()
})

test('restores the right preview after a cancelled return drag', async () => {
  const state = {
    ...ViewletLayout.create(1),
    browserTabDragSource: 3,
    previewId: 4,
    secondaryPreviewId: 3,
    secondaryPreviewPlacement: 'bottomLeft' as const,
  }
  const result = await ViewletLayout.endBrowserTabDrag(state, 3)
  expect(result.newState).toEqual({ ...state, browserTabDragSource: undefined })
  expect(Viewlet.executeViewletCommand).toHaveBeenCalledWith(4, 'showAfterTabDrag')
})

test('paints the browser tab transfer target only while the drag is over it', async () => {
  const source = { hostState: { draggedTabBrowserViewId: 10, hasLoginChallenge: false, isDraggingTab: true } }
  // @ts-ignore
  ViewletStates.getInstance.mockReturnValue({ state: source })
  const initial = { ...ViewletLayout.create(1), previewId: 3 }
  const dragging = (await ViewletLayout.beginBrowserTabDrag(initial, 3)).newState
  expect(dragging.browserTabDragSource).toBe(3)
  expect(ViewletLayoutRender2.render[1].apply(initial, dragging)[0][2]).toContain('--BrowserDropOpacity: 0;')

  const overTarget = ViewletLayout.handleBrowserTabDragOver(dragging).newState
  expect(ViewletLayoutRender2.render[1].apply(dragging, overTarget)[0][2]).toContain('--BrowserDropOpacity: 1;')
  expect(ViewletLayoutRender2.render[0].isEqual(dragging, overTarget)).toBe(true)
  expect(ViewletLayout.handleBrowserTabDragOver(overTarget).newState).toBe(overTarget)

  const outsideTarget = ViewletLayout.handleBrowserTabDragLeave(overTarget).newState
  expect(outsideTarget.browserTabDragSource).toBe(3)
  expect(ViewletLayoutRender2.render[1].apply(overTarget, outsideTarget)[0][2]).toContain('--BrowserDropOpacity: 0;')

  const cancelled = (await ViewletLayout.endBrowserTabDrag(overTarget, 3)).newState
  const dropped = (await ViewletLayout.handleBrowserTabDrop(overTarget, -1, -1)).newState
  for (const finished of [cancelled, dropped]) {
    expect(finished.browserTabDragSource).toBeUndefined()
    expect(ViewletLayoutRender2.render[1].apply(overTarget, finished)[0][2]).toContain('--BrowserDropOpacity: 0;')
    expect(ViewletLayout.handleBrowserTabDragOver(finished).newState).toBe(finished)
  }
})
