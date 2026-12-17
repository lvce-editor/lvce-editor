import { expect, test } from '@jest/globals'
import * as DomEventListenerFunctions from '../src/parts/DomEventListenerFunctions/DomEventListenerFunctions.js'
import { getLayoutVirtualDom } from '../src/parts/GetLayoutVirtualDom/GetLayoutVirtualDom.ts'
import * as SideBarLocationType from '../src/parts/SideBarLocationType/SideBarLocationType.js'

const getProgressDom = (workspaceProgressMessage: string, workspaceProgressKind?: 'container') => {
  const state = {
    activityBarVisible: false,
    browserFullWidth: undefined,
    mainId: 1,
    mainVisible: true,
    mountedViewletsBySource: {},
    panelId: -1,
    panelSashVisible: false,
    panelVisible: false,
    previewId: -1,
    previewSashVisible: false,
    previewVisible: false,
    secondaryPreviewId: -1,
    secondaryPreviewSashVisible: false,
    secondaryPreviewVisible: false,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: -1,
    statusBarVisible: false,
    titleBarId: -1,
    titleBarVisible: false,
    widgetReferences: [],
    workspaceProgressKind,
    workspaceProgressMessage,
  }
  // @ts-ignore
  return getLayoutVirtualDom(state)
}

const parseVirtualDom = (dom: readonly any[]) => {
  let index = 0
  const parseNode = (): any => {
    const node = dom[index++]
    const children = Array.from({ length: node.childCount || 0 }, parseNode)
    return { children, node }
  }
  const root = parseNode()
  expect(index).toBe(dom.length)
  return root
}

test('getLayoutVirtualDom renders sashes with tabIndex -1', () => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    panelId: 2,
    panelSashVisible: true,
    panelVisible: true,
    previewActionsUid: 6,
    previewId: 3,
    previewSashVisible: true,
    previewVisible: true,
    secondarySideBarId: 4,
    secondarySideBarVisible: true,
    sideBarId: 5,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: true,
    sideBarVisible: true,
    statusBarId: -1,
    statusBarVisible: false,
    titleBarId: -1,
    titleBarVisible: false,
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)
  const sashes = dom.filter((node) => node.className?.includes('Sash'))
  const previewCloseButton = dom.find((node) => node.className?.includes('PreviewCloseButton'))
  const previewActions = dom.find((node) => node.uid === 6)

  expect(sashes).toHaveLength(4)
  expect(sashes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        className: 'Viewlet Sash SashVertical SashSideBar',
        onContextMenu: DomEventListenerFunctions.HandleContextMenu,
        onDblClick: DomEventListenerFunctions.HandleSashDoubleClick,
        tabIndex: -1,
      }),
      expect.objectContaining({
        className: 'Viewlet Sash SashVertical SashSecondarySideBar',
        onContextMenu: DomEventListenerFunctions.HandleContextMenu,
        tabIndex: -1,
      }),
      expect.objectContaining({
        className: 'Viewlet Sash SashVertical SashPreview',
        onContextMenu: DomEventListenerFunctions.HandleContextMenu,
        onDblClick: DomEventListenerFunctions.HandleSashPreviewDoubleClick,
        tabIndex: -1,
      }),
      expect.objectContaining({
        className: 'Viewlet Sash SashHorizontal SashPanel',
        onContextMenu: DomEventListenerFunctions.HandleContextMenu,
        tabIndex: -1,
      }),
    ]),
  )
  expect(previewCloseButton).toEqual(
    expect.objectContaining({
      ariaLabel: 'Close Preview',
      onClick: DomEventListenerFunctions.HandleClickClose,
      title: 'Close Preview',
    }),
  )
  expect(previewActions).toEqual({
    type: 100,
    uid: 6,
  })
  expect(dom).toContainEqual(expect.objectContaining({ childCount: 1, className: 'PreviewAreaContent' }))
})

test('getLayoutVirtualDom overlays the workspace with remote SSH progress', () => {
  // @ts-ignore
  const dom = getProgressDom('Installing the LVCE Editor server…')
  const overlay = dom.find((node) => node.className === 'WorkspaceProgressOverlay')

  expect(overlay).toMatchObject({ childCount: 1, className: 'WorkspaceProgressOverlay' })
  expect(dom).toContainEqual(
    expect.objectContaining({
      ariaLabel: 'Loading Remote SSH Workspace…',
      ariaModal: true,
      className: 'WorkspaceProgressDialog',
      role: 'dialog',
    }),
  )
  expect(dom).toContainEqual(
    expect.objectContaining({
      ariaLabel: 'Cancel opening Remote SSH workspace',
      onClick: DomEventListenerFunctions.HandleClickCancelWorkspaceProgress,
      title: 'Cancel opening Remote SSH workspace',
    }),
  )
  expect(dom.map((node) => node.text).filter(Boolean)).toEqual(['Loading Remote SSH Workspace…', 'Installing the LVCE Editor server…'])
})

test('getLayoutVirtualDom labels container progress and preserves long stage text for CSS truncation', () => {
  const stage = `Downloading image sha256:${'a'.repeat(64)}`
  // @ts-ignore
  const dom = getProgressDom(stage, 'container')

  expect(dom).toContainEqual(
    expect.objectContaining({
      ariaLabel: 'Reopening in Container…',
      ariaModal: true,
      className: 'WorkspaceProgressDialog',
      role: 'dialog',
    }),
  )
  expect(dom).toContainEqual(
    expect.objectContaining({
      ariaLabel: 'Cancel reopening in container',
      onClick: DomEventListenerFunctions.HandleClickCancelWorkspaceProgress,
      title: 'Cancel reopening in container',
    }),
  )
  expect(dom.map((node) => node.text).filter(Boolean)).toEqual(['Reopening in Container…', stage])
})

test('getLayoutVirtualDom does not render the preview close button when preview is hidden', () => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    panelId: -1,
    panelSashVisible: false,
    panelVisible: false,
    previewId: -1,
    previewSashVisible: false,
    previewVisible: false,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: -1,
    statusBarVisible: false,
    titleBarId: -1,
    titleBarVisible: false,
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom.some((node) => node.className?.includes('PreviewCloseButton'))).toBe(false)
  expect(dom).not.toContainEqual(expect.objectContaining({ className: 'Viewlet Sash SashVertical SashPreview' }))
})

test('getLayoutVirtualDom renders the panel sash when the panel is hidden', () => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    panelId: -1,
    panelSashVisible: true,
    panelVisible: false,
    previewId: -1,
    previewSashVisible: false,
    previewVisible: false,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: 2,
    statusBarVisible: true,
    titleBarId: -1,
    titleBarVisible: false,
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom).toContainEqual(
    expect.objectContaining({
      className: 'Viewlet Sash SashHorizontal SashPanel',
      onPointerDown: DomEventListenerFunctions.HandleSashPanelPointerDown,
    }),
  )
})

test('getLayoutVirtualDom places the panel before the status bar', () => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    panelId: 2,
    panelSashVisible: false,
    panelVisible: true,
    previewId: -1,
    previewSashVisible: false,
    previewVisible: false,
    secondaryPreviewId: -1,
    secondaryPreviewSashVisible: false,
    secondaryPreviewVisible: false,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: 3,
    statusBarVisible: true,
    titleBarId: -1,
    titleBarVisible: false,
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)
  const panelIndex = dom.findIndex((node) => node.uid === state.panelId)
  const statusBarIndex = dom.findIndex((node) => node.uid === state.statusBarId)

  expect(panelIndex).toBeGreaterThan(-1)
  expect(statusBarIndex).toBeGreaterThan(panelIndex)
})

test.each([
  ['left', SideBarLocationType.Left],
  ['right', SideBarLocationType.Right],
])('getLayoutVirtualDom places the preview beside the main workbench column with the side bar on the %s', (_name, sideBarLocation) => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    panelId: 4,
    panelSashVisible: false,
    panelVisible: true,
    previewActionsUid: 3,
    previewId: 2,
    previewSashVisible: true,
    previewVisible: true,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: 5,
    statusBarVisible: true,
    titleBarId: 10,
    titleBarVisible: true,
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)
  const workbench = parseVirtualDom(dom)
  const body = workbench.children[1]
  const mainColumn = body.children[0]
  const contentArea = mainColumn.children[0]
  const previewArea = body.children[2]

  expect(workbench.children.map(({ node }) => node.uid ?? node.className)).toEqual([10, 'WorkbenchBody'])
  expect(body.children.map(({ node }) => node.className)).toEqual(['WorkbenchMain', 'Viewlet Sash SashVertical SashPreview', 'PreviewArea'])
  expect(mainColumn.children.map(({ node }) => node.uid ?? node.className)).toEqual(['ContentArea', 4, 5])
  expect(contentArea.children.map(({ node }) => node.uid)).toEqual([1])
  expect(previewArea.children.map(({ node }) => node.uid ?? node.className)).toEqual(['PreviewAreaContent', 3, 'IconButton PreviewCloseButton'])
  expect(previewArea.children[0].children.map(({ node }) => node.uid)).toEqual([2])
})

test('getLayoutVirtualDom renders an independently closable secondary preview', () => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    panelId: -1,
    panelSashVisible: false,
    panelVisible: false,
    previewId: -1,
    previewSashVisible: false,
    previewVisible: false,
    secondaryPreviewActionsUid: 7,
    secondaryPreviewId: 6,
    secondaryPreviewSashVisible: true,
    secondaryPreviewVisible: true,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: -1,
    statusBarVisible: false,
    titleBarId: -1,
    titleBarVisible: false,
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        className: 'Viewlet Sash SashVertical SashSecondaryPreview',
        onPointerDown: DomEventListenerFunctions.HandleSashSecondaryPreviewPointerDown,
      }),
      expect.objectContaining({
        ariaLabel: 'Close Secondary Preview',
        className: 'IconButton SecondaryPreviewCloseButton',
        onClick: DomEventListenerFunctions.HandleClickCloseSecondaryPreview,
      }),
      { type: 100, uid: 6 },
      { type: 100, uid: 7 },
    ]),
  )
})

test('getLayoutVirtualDom groups vertically stacked preview areas', () => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    panelId: -1,
    panelSashVisible: false,
    panelVisible: false,
    previewActionsUid: -1,
    previewId: 2,
    previewOrientation: 'vertical',
    previewSashVisible: true,
    previewVisible: true,
    secondaryPreviewActionsUid: -1,
    secondaryPreviewId: 3,
    secondaryPreviewSashVisible: true,
    secondaryPreviewVisible: true,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: -1,
    statusBarVisible: false,
    titleBarId: -1,
    titleBarVisible: false,
  }

  // @ts-ignore
  const workbench = parseVirtualDom(getLayoutVirtualDom(state))
  const body = workbench.children[0]
  const previewAreas = body.children[2]

  expect(body.children.map(({ node }) => node.className)).toEqual([
    'WorkbenchMain',
    'Viewlet Sash SashVertical SashPreview',
    'PreviewAreas PreviewAreasVertical',
  ])
  expect(previewAreas.children.map(({ node }) => node.className)).toEqual([
    'PreviewArea',
    'Viewlet Sash SashHorizontal SashSecondaryPreview',
    'PreviewArea SecondaryPreviewArea',
  ])
})

test('getLayoutVirtualDom renders visible widgets as the final Workbench children', () => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    mountedViewletsBySource: { 50: [10] },
    panelId: -1,
    panelSashVisible: false,
    panelVisible: false,
    previewId: -1,
    previewSashVisible: false,
    previewVisible: false,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: -1,
    statusBarVisible: false,
    titleBarId: -1,
    titleBarVisible: false,
    widgetReferences: [
      { parentUid: 10, uid: 20 },
      { parentUid: 11, uid: 21 },
    ],
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom.at(-1)).toEqual({ type: 100, uid: 20 })
  expect(dom.some((node) => node.uid === 21)).toBe(false)
  expect(dom[0].childCount).toBe(2)
})

test('getLayoutVirtualDom keeps title bar widgets mounted after editor mount references are published', () => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    mountedViewletsBySource: { 50: [10] },
    panelId: -1,
    panelSashVisible: false,
    panelVisible: false,
    previewId: -1,
    previewSashVisible: false,
    previewVisible: false,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: -1,
    statusBarVisible: false,
    titleBarId: 6,
    titleBarVisible: true,
    widgetReferences: [
      { parentUid: 6, uid: 20 },
      { parentUid: 11, uid: 21 },
    ],
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom.at(-1)).toEqual({ type: 100, uid: 20 })
  expect(dom.some((node) => node.uid === 21)).toBe(false)
  expect(dom[0].childCount).toBe(3)

  // @ts-ignore
  const hiddenDom = getLayoutVirtualDom({ ...state, titleBarVisible: false })
  expect(hiddenDom.some((node) => node.uid === 20)).toBe(false)
})

test('getLayoutVirtualDom keeps widgets visible before mounted viewlets are first published', () => {
  const state = {
    activityBarVisible: false,
    mainId: 1,
    mainVisible: true,
    panelId: -1,
    panelSashVisible: false,
    panelVisible: false,
    previewId: -1,
    previewSashVisible: false,
    previewVisible: false,
    secondarySideBarId: -1,
    secondarySideBarVisible: false,
    sideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    statusBarId: -1,
    statusBarVisible: false,
    titleBarId: -1,
    titleBarVisible: false,
    widgetReferences: [{ parentUid: 10, uid: 20 }],
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom.at(-1)).toEqual({ type: 100, uid: 20 })
})
