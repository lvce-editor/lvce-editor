import { expect, jest, test } from '@jest/globals'
import * as SideBarLocationType from '../src/parts/SideBarLocationType/SideBarLocationType.js'
import { getLayoutVirtualDom } from '../src/parts/GetLayoutVirtualDom/GetLayoutVirtualDom.ts'

const disposeFunctional = jest.fn((_uid: number) => [])
const activityBarInvoke = jest.fn<(...args: unknown[]) => Promise<unknown[]>>(async () => [])
const commandExecute = jest.fn(async (..._args: readonly unknown[]) => undefined)
const setAiNativeLayout = jest.fn(async (_aiNativeLayout: boolean, _notify?: boolean) => undefined)
jest.unstable_mockModule('../src/parts/ActivityBarWorker/ActivityBarWorker.js', () => ({ invoke: activityBarInvoke }))
jest.unstable_mockModule('../src/parts/Command/Command.js', () => ({ execute: commandExecute }))
jest.unstable_mockModule('../src/parts/ColorTheme/ColorTheme.js', () => ({ setAiNativeLayout }))
jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({
  disposeFunctional,
  resize: async () => [],
}))
const layoutStates = new Map<number, unknown>()
jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => ({
  getInstance: () => undefined,
  getState: (uid: number) => layoutStates.get(uid),
  setState: (uid: number, state: unknown) => layoutStates.set(uid, state),
}))
jest.unstable_mockModule('../src/parts/SaveState/SaveState.js', () => ({
  saveViewletState: async () => undefined,
  saveViewletStateWithStorageId: async () => undefined,
}))
const viewletLoad = jest.fn<(options: { readonly id: string; readonly parentUid: number }, ...args: readonly unknown[]) => Promise<unknown[]>>(
  async () => [],
)
jest.unstable_mockModule('../src/parts/ViewletManager/ViewletManager.js', () => ({ load: viewletLoad }))
const LayoutPoints = await import('../src/parts/ViewletLayout/LayoutPoints.ts')
const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')

const createState = () => {
  return LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    activityBarSashVisible: true,
    activityBarVisible: true,
    activityBarWidth: 48,
    mainVisible: true,
    panelHeight: 180,
    panelMaxHeight: 600,
    panelMinHeight: 150,
    panelSashVisible: true,
    panelVisible: true,
    previewMinWidth: 100,
    previewSashVisible: true,
    previewVisible: true,
    previewWidth: 300,
    secondarySideBarMinWidth: 220,
    secondarySideBarVisible: true,
    secondarySideBarWidth: 260,
    sideBarMaxWidth: 9_999_999,
    sideBarMinWidth: 170,
    sideBarSashVisible: true,
    sideBarVisible: true,
    sideBarWidth: 280,
    statusBarHeight: 20,
    statusBarVisible: true,
    titleBarHeight: 35,
    titleBarVisible: true,
    windowHeight: 800,
    windowWidth: 1200,
  })
}

test('enterSideBarFocusMode gives the side bar the full content area', async () => {
  const state = createState()
  const result = await ViewletLayout.enterSideBarFocusMode(state)

  expect(result.newState).toEqual(
    expect.objectContaining({
      activityBarVisible: false,
      mainVisible: false,
      panelVisible: false,
      previewVisible: false,
      secondarySideBarVisible: false,
      sideBarFocusMode: true,
      sideBarHeight: state.windowHeight - state.titleBarHeight - state.statusBarHeight,
      sideBarLeft: 0,
      sideBarSashVisible: false,
      sideBarTop: state.titleBarHeight,
      sideBarVisible: true,
      sideBarWidth: 1200,
    }),
  )
})

test('enterSideBarFocusMode gives the secondary side bar the full content area', async () => {
  const state = createState()
  const result = await ViewletLayout.enterSideBarFocusMode(state, 'secondary')

  expect(result.newState).toEqual(
    expect.objectContaining({
      activityBarVisible: false,
      mainVisible: false,
      panelVisible: false,
      previewVisible: false,
      secondarySideBarHeight: state.windowHeight - state.titleBarHeight - state.statusBarHeight,
      secondarySideBarLeft: 0,
      secondarySideBarTop: state.titleBarHeight,
      secondarySideBarVisible: true,
      secondarySideBarWidth: 1200,
      sideBarFocusMode: true,
      sideBarFocusModeTarget: 'secondary',
      sideBarVisible: false,
    }),
  )
})

test('leaveSideBarFocusMode restores the previous layout', async () => {
  const state = createState()
  const focused = await ViewletLayout.enterSideBarFocusMode(state)
  const restored = await ViewletLayout.leaveSideBarFocusMode(focused.newState)

  expect(restored.newState).toEqual(
    expect.objectContaining({
      activityBarVisible: true,
      mainVisible: true,
      panelVisible: true,
      previewVisible: true,
      secondarySideBarVisible: true,
      sideBarFocusMode: false,
      sideBarFocusModeLayout: undefined,
      sideBarSashVisible: true,
      sideBarVisible: true,
      sideBarWidth: state.sideBarWidth,
    }),
  )
})

test('returning from a cold AI-native reload creates missing IDE parts before referencing them', async () => {
  const state = createState()
  const focused = await ViewletLayout.enterSideBarFocusMode(state, 'primary', true)
  const saved = ViewletLayout.saveState(focused.newState)
  const reloaded = ViewletLayout.loadContent(ViewletLayout.create(2), {
    ...saved,
    Layout: { bounds: { windowWidth: state.windowWidth, windowHeight: state.windowHeight } },
  })
  viewletLoad.mockClear()
  const result = await ViewletLayout.leaveSideBarFocusMode(reloaded)
  expect(result.newState.mainId).not.toBe(-1)
  expect(result.newState.titleBarId).not.toBe(-1)
  expect(result.newState.statusBarId).not.toBe(-1)
  expect(viewletLoad.mock.calls.map(([options]) => options.id)).toEqual(expect.arrayContaining(['Main', 'TitleBar', 'StatusBar']))
  expect(viewletLoad.mock.calls.every(([options]) => options.parentUid === reloaded.uid)).toBe(true)
})

test('a fresh direct chat route selects chat in the default window without an application owner', async () => {
  const { state: location } = await import('../src/parts/LocationState/LocationState.js')
  const previous = location.href
  location.href = 'https://example.com/chat-view-2/chat/'
  try {
    const restored = ViewletLayout.loadContent(ViewletLayout.create(517), {
      Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
    })
    expect(restored.aiNativeLayout).toBe(true)
    expect(restored.sideBarView).toBe('chat2.views.chat')
  } finally {
    location.href = previous
  }
})

test('returning to an initialized IDE reuses its existing workbench parts', async () => {
  const state = {
    ...createState(),
    mainId: 11,
    activityBarId: 12,
    sideBarId: 13,
    secondarySideBarId: 14,
    titleBarId: 15,
    statusBarId: 16,
    panelId: 17,
    previewId: 18,
  }
  const focused = await ViewletLayout.enterSideBarFocusMode(state, 'primary', true)
  viewletLoad.mockClear()
  const result = await ViewletLayout.leaveSideBarFocusMode(focused.newState)
  expect(result.newState.mainId).toBe(11)
  expect(viewletLoad).not.toHaveBeenCalled()
})

test('toggleSideBar toggles Chat 2 sessions in AI-native layout', async () => {
  const state = createState()
  const aiNativeState = { ...state, aiNativeLayout: true, sideBarFocusMode: true }

  const result = await ViewletLayout.toggleSideBar(aiNativeState)

  expect(commandExecute).toHaveBeenCalledWith('ExtensionHost.executeCommand', 'chat2.toggleSessionsList')
  expect(result).toEqual({ newState: aiNativeState, commands: [] })
})

test('leaveSideBarFocusMode restores the secondary side bar width', async () => {
  const state = createState()
  const focused = await ViewletLayout.enterSideBarFocusMode(state, 'secondary')
  const restored = await ViewletLayout.leaveSideBarFocusMode(focused.newState)

  expect(restored.newState).toEqual(
    expect.objectContaining({
      secondarySideBarVisible: true,
      secondarySideBarWidth: state.secondarySideBarWidth,
      sideBarFocusMode: false,
      sideBarFocusModeLayout: undefined,
      sideBarFocusModeTarget: 'primary',
      sideBarVisible: true,
      sideBarWidth: state.sideBarWidth,
    }),
  )
})

test('focus mode follows window resizes', async () => {
  const focused = await ViewletLayout.enterSideBarFocusMode(createState())
  const resized = await ViewletLayout.handleResize(focused.newState, 900, 600)

  expect(resized.newState.sideBarWidth).toBe(900)
  expect(resized.newState.sideBarHeight).toBe(600 - resized.newState.titleBarHeight - resized.newState.statusBarHeight)
})

test('secondary side bar focus mode follows window resizes', async () => {
  const focused = await ViewletLayout.enterSideBarFocusMode(createState(), 'secondary')
  const resized = await ViewletLayout.handleResize(focused.newState, 900, 600)

  expect(resized.newState.secondarySideBarWidth).toBe(900)
  expect(resized.newState.secondarySideBarHeight).toBe(600 - resized.newState.titleBarHeight - resized.newState.statusBarHeight)
})

test('saveState preserves the normal side bar width while focused', async () => {
  const state = createState()
  const focused = await ViewletLayout.enterSideBarFocusMode(state)

  expect(ViewletLayout.saveState(focused.newState)).toEqual(
    expect.objectContaining({
      activityBarVisible: true,
      panelVisible: true,
      previewVisible: true,
      secondarySideBarVisible: true,
      sideBarWidth: state.sideBarWidth,
    }),
  )
})

test('saveState preserves the normal secondary side bar width while focused', async () => {
  const state = createState()
  const focused = await ViewletLayout.enterSideBarFocusMode(state, 'secondary')

  expect(ViewletLayout.saveState(focused.newState)).toEqual(
    expect.objectContaining({
      secondarySideBarVisible: true,
      secondarySideBarWidth: state.secondarySideBarWidth,
      sideBarVisible: true,
      sideBarWidth: state.sideBarWidth,
    }),
  )
})

test('AI-native layout is restored while keeping the IDE layout available to return to', async () => {
  const state = createState()
  const focused = await ViewletLayout.enterSideBarFocusMode(state, 'primary', true)
  const saved = ViewletLayout.saveState(focused.newState)
  const restored = ViewletLayout.loadContent(ViewletLayout.create(2), {
    ...saved,
    Layout: { bounds: { windowWidth: state.windowWidth, windowHeight: state.windowHeight } },
  })

  expect(saved.aiNativeLayout).toBe(true)
  expect(restored).toEqual(
    expect.objectContaining({
      aiNativeLayout: true,
      sideBarFocusMode: true,
      sideBarFocusModeTarget: 'primary',
      sideBarFocusModeLayout: expect.objectContaining({
        activityBarVisible: true,
        mainVisible: true,
        panelVisible: true,
        sideBarVisible: true,
        sideBarWidth: state.sideBarWidth,
      }),
      sideBarWidth: state.windowWidth - 48,
      titleBarVisible: false,
      statusBarVisible: false,
    }),
  )

  const returnedToIde = await ViewletLayout.leaveSideBarFocusMode(restored)
  expect(returnedToIde.newState).toEqual(
    expect.objectContaining({
      aiNativeLayout: false,
      sideBarFocusMode: false,
      sideBarWidth: state.sideBarWidth,
      mainVisible: true,
      panelVisible: true,
      sideBarVisible: true,
    }),
  )
})

test('the startup chat layout opens Chat from a saved IDE layout', () => {
  const restored = ViewletLayout.loadContent(ViewletLayout.create(2), {
    Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
    initialLayoutMode: 'chat',
    sideBarView: 'Explorer',
    sideBarVisible: false,
  })

  expect(restored).toEqual(
    expect.objectContaining({
      aiNativeLayout: true,
      mainVisible: false,
      sideBarView: 'chat2.views.chat',
      sideBarVisible: true,
      sideBarFocusModeLayout: expect.objectContaining({ sideBarVisible: false }),
    }),
  )
})

test('the startup IDE layout overrides a saved chat layout', () => {
  const restored = ViewletLayout.loadContent(ViewletLayout.create(2), {
    Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
    initialLayoutMode: 'ide',
    aiNativeLayout: true,
    sideBarView: 'chat2.views.chat',
    sideBarWidth: 360,
  })

  expect(restored.aiNativeLayout).toBeFalsy()
  expect(restored).toEqual(expect.objectContaining({ mainVisible: true, sideBarView: 'Explorer', sideBarWidth: 360 }))
})

test('a mobile standalone launch opens Chat 2 in the AI-native layout', () => {
  const restored = ViewletLayout.loadContent(ViewletLayout.create(2), {
    Layout: { bounds: { isStandalone: true, windowWidth: 390, windowHeight: 844 } },
  })

  expect(restored).toEqual(
    expect.objectContaining({
      aiNativeLayout: true,
      sideBarFocusMode: true,
      sideBarView: 'chat2.views.chat',
      sideBarVisible: true,
      sideBarFocusModeLayout: expect.objectContaining({
        mainVisible: true,
        sideBarVisible: true,
        sideBarWidth: expect.any(Number),
      }),
    }),
  )
})

test('standalone launches on desktop retain the IDE layout', () => {
  const restored = ViewletLayout.loadContent(ViewletLayout.create(2), {
    Layout: { bounds: { isStandalone: true, windowWidth: 1200, windowHeight: 800 } },
  })

  expect(restored.aiNativeLayout).toBeFalsy()
  expect(restored.sideBarView).toBe('Explorer')
})

test.each([
  ['older saved state', {}],
  ['restore false', { aiNativeLayout: true, restore: false }],
])('%s does not restore AI-native layout', (_name, savedState) => {
  const state = createState()
  const restored = ViewletLayout.loadContent(ViewletLayout.create(2), {
    ...savedState,
    Layout: { bounds: { windowWidth: state.windowWidth, windowHeight: state.windowHeight } },
  })

  expect(restored.aiNativeLayout).toBeFalsy()
  expect(restored).toEqual(
    expect.objectContaining({
      sideBarFocusMode: false,
      mainVisible: true,
      titleBarVisible: true,
      statusBarVisible: true,
    }),
  )
})

test('hidden layout visibility commands are no-ops while focus mode is active', async () => {
  const focused = await ViewletLayout.enterSideBarFocusMode(createState())

  expect(await ViewletLayout.hidePanel(focused.newState)).toEqual({
    newState: focused.newState,
    commands: [],
  })
  expect(await ViewletLayout.showActivityBar(focused.newState)).toEqual({
    newState: focused.newState,
    commands: [],
  })
  expect(await ViewletLayout.hideActivityBar(focused.newState)).toEqual({
    newState: focused.newState,
    commands: [],
  })
})

test('enterSideBarFocusMode is a no-op when the side bar is hidden', async () => {
  const state = {
    ...createState(),
    sideBarVisible: false,
  }

  expect(await ViewletLayout.enterSideBarFocusMode(state)).toEqual({
    newState: state,
    commands: [],
  })
})

test('enterSideBarFocusMode is a no-op when the secondary side bar is hidden', async () => {
  const state = {
    ...createState(),
    secondarySideBarVisible: false,
  }

  expect(await ViewletLayout.enterSideBarFocusMode(state, 'secondary')).toEqual({
    newState: state,
    commands: [],
  })
})

test.each([SideBarLocationType.Left, SideBarLocationType.Right])(
  'AI-native layout preserves sidebar location %s and restores IDE bounds after resizing',
  async (sideBarLocation) => {
    const state = LayoutPoints.getPoints({ ...createState(), sideBarLocation })
    const result = await ViewletLayout.enterSideBarFocusMode(state, 'primary', true)
    expect(result.newState).toEqual(
      expect.objectContaining({
        aiNativeLayout: true,
        activityBarVisible: true,
        sideBarLocation,
        activityBarLeft: sideBarLocation === SideBarLocationType.Right ? 1152 : 0,
        activityBarWidth: 48,
        sideBarLeft: sideBarLocation === SideBarLocationType.Right ? 0 : 48,
        sideBarWidth: 1152,
        sideBarTop: 0,
        sideBarHeight: 800,
        titleBarVisible: false,
        statusBarVisible: false,
      }),
    )
    expect(getLayoutVirtualDom(result.newState)[0].className.includes('AiNativeLayoutRight')).toBe(sideBarLocation === SideBarLocationType.Right)
    const resized = LayoutPoints.getPoints({ ...result.newState, windowWidth: 900, windowHeight: 600 })
    expect(resized.sideBarWidth).toBe(852)
    expect(resized.activityBarLeft).toBe(sideBarLocation === SideBarLocationType.Right ? 852 : 0)
    const restored = await ViewletLayout.leaveSideBarFocusMode(resized)
    expect(restored.newState).toEqual(
      expect.objectContaining({
        aiNativeLayout: false,
        sideBarWidth: state.sideBarWidth,
        sideBarLocation: state.sideBarLocation,
        titleBarVisible: true,
        statusBarVisible: true,
        windowWidth: 900,
        windowHeight: 600,
      }),
    )
  },
)

test('AI-native layout restricts the existing activity bar and restores it on exit', async () => {
  activityBarInvoke.mockClear()
  const state = { ...createState(), activityBarId: 42 }

  const focused = await ViewletLayout.enterSideBarFocusMode(state, 'primary', true)
  expect(activityBarInvoke).toHaveBeenCalledWith('ActivityBar.setAiNativeLayout', 42, true)
  expect(activityBarInvoke).toHaveBeenCalledWith('ActivityBar.diff2', 42)
  expect(activityBarInvoke).toHaveBeenCalledWith('ActivityBar.render2', 42, [])

  activityBarInvoke.mockClear()
  await ViewletLayout.leaveSideBarFocusMode(focused.newState)
  expect(activityBarInvoke).toHaveBeenCalledWith('ActivityBar.setAiNativeLayout', 42, false)
})

test.each([SideBarLocationType.Left, SideBarLocationType.Right])(
  'AI-native activity bar can be hidden, stays hidden after resize, and can be shown on sidebar location %s',
  async (sideBarLocation) => {
    const state = LayoutPoints.getPoints({ ...createState(), sideBarLocation })
    const focused = await ViewletLayout.enterSideBarFocusMode(state, 'primary', true)
    const hidden = await ViewletLayout.hideActivityBar(focused.newState)

    expect(hidden.newState).toEqual(
      expect.objectContaining({
        activityBarVisible: false,
        activityBarWidth: 0,
        sideBarLeft: 0,
        sideBarWidth: 1200,
      }),
    )
    const resized = await ViewletLayout.handleResize(hidden.newState, 900, 600)
    expect(resized.newState).toEqual(
      expect.objectContaining({
        activityBarVisible: false,
        activityBarWidth: 0,
        sideBarWidth: 900,
      }),
    )

    const shown = await ViewletLayout.showActivityBar(resized.newState)
    expect(shown.newState).toEqual(
      expect.objectContaining({
        activityBarVisible: true,
        activityBarWidth: 48,
        sideBarWidth: 852,
      }),
    )
  },
)

test('AI-native activity bar visibility survives reload and exiting AI-native restores the IDE layout', async () => {
  const state = createState()
  const focused = await ViewletLayout.enterSideBarFocusMode(state, 'primary', true)
  const hidden = await ViewletLayout.hideActivityBar(focused.newState)
  const saved = ViewletLayout.saveState(hidden.newState)
  const restored = ViewletLayout.loadContent(ViewletLayout.create(2), {
    ...saved,
    Layout: { bounds: { windowWidth: state.windowWidth, windowHeight: state.windowHeight } },
  })

  expect(restored).toEqual(
    expect.objectContaining({
      aiNativeLayout: true,
      aiNativeActivityBarVisible: false,
      activityBarVisible: false,
      activityBarWidth: 0,
      sideBarWidth: state.windowWidth,
    }),
  )

  const returnedToIde = await ViewletLayout.leaveSideBarFocusMode(restored)
  expect(returnedToIde.newState).toEqual(
    expect.objectContaining({
      aiNativeLayout: false,
      aiNativeActivityBarVisible: false,
      activityBarVisible: true,
      activityBarWidth: 48,
    }),
  )
})

test('restoring AI-native chat keeps the primary chat when the secondary default is also chat', async () => {
  const state = { ...createState(), sideBarView: 'chat2.views.chat', secondarySideBarView: 'chat2.views.chat' }
  const focused = await ViewletLayout.enterSideBarFocusMode(state, 'primary', true)
  const restored = ViewletLayout.loadContent(ViewletLayout.create(2), {
    ...ViewletLayout.saveState(focused.newState),
    Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } },
  })
  expect(restored.sideBarView).toBe('chat2.views.chat')
  expect(restored.aiNativeLayout).toBe(true)
})

test('a fresh application at the chat route opens chat without saved layout state', async () => {
  const applications = await import('../src/parts/ApplicationRegistry/ApplicationRegistry.ts')
  applications.create({
    href: 'https://editor.example/chat-view-2/chat/',
    id: 'fresh-chat-route',
    layoutUid: 9501,
    workspacePath: '',
    workspaceUri: '',
  })
  try {
    const restored = ViewletLayout.loadContent(ViewletLayout.create(9501), { Layout: { bounds: { windowWidth: 1200, windowHeight: 800 } } })
    expect(restored.sideBarView).toBe('chat2.views.chat')
    expect(restored.aiNativeLayout).toBe(true)
  } finally {
    await applications.remove('fresh-chat-route')
  }
})

test('leaving AI-native layout disposes the transient settings view', async () => {
  const focused = await ViewletLayout.enterSideBarFocusMode(createState(), 'primary', true)
  const { openSettings } = await import('../src/parts/AiNativeLayout/AiNativeLayout.ts')
  const opened = await openSettings(focused.newState)
  const result = await ViewletLayout.leaveSideBarFocusMode(opened.newState)
  expect(disposeFunctional).toHaveBeenCalledWith(opened.newState.aiNativeSettingsId as number)
  expect(result.newState.aiNativeSettingsId).toBeUndefined()
  expect(result.newState.aiNativeLayout).toBe(false)
  expect(result.newState.sideBarFocusMode).toBe(false)
})
