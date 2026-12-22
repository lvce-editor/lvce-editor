import { expect, test } from '@jest/globals'
import * as DomEventListenerFunctions from '../src/parts/DomEventListenerFunctions/DomEventListenerFunctions.js'
import * as SideBarLocationType from '../src/parts/SideBarLocationType/SideBarLocationType.js'
import * as VirtualDomElements from '../src/parts/VirtualDomElements/VirtualDomElements.js'
import { getLayoutVirtualDom } from '../src/parts/GetLayoutVirtualDom/GetLayoutVirtualDom.ts'

const getProgressDom = (workspaceProgressMessage: string, workspaceProgressKind?: 'container') => {
  const state = {
    activityBarVisible: false,
    browserFullWidth: undefined,
    mainVisible: true,
    mainId: 1,
    mountedViewletsBySource: {},
    panelSashVisible: false,
    panelVisible: false,
    panelId: -1,
    previewSashVisible: false,
    previewVisible: false,
    previewId: -1,
    secondaryPreviewSashVisible: false,
    secondaryPreviewVisible: false,
    secondaryPreviewId: -1,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: false,
    statusBarId: -1,
    titleBarVisible: false,
    titleBarId: -1,
    widgetReferences: [],
    workspaceProgressKind,
    workspaceProgressMessage,
  }
  // @ts-ignore
  return getLayoutVirtualDom(state)
}

const isPlaceholder = ({ node }): boolean => node.type === VirtualDomElements.Text && node.text === ''

const getVisibleChildren = ({ children }): readonly any[] => children.filter((child) => !isPlaceholder(child))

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
    mainVisible: true,
    mainId: 1,
    panelSashVisible: true,
    panelVisible: true,
    panelId: 2,
    previewSashVisible: true,
    previewActionsUid: 6,
    previewVisible: true,
    previewId: 3,
    secondarySideBarVisible: true,
    secondarySideBarId: 4,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: true,
    sideBarVisible: true,
    sideBarId: 5,
    statusBarVisible: false,
    statusBarId: -1,
    titleBarVisible: false,
    titleBarId: -1,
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
        onDblClick: DomEventListenerFunctions.HandleSashDoubleClick,
        tabIndex: -1,
        onContextMenu: DomEventListenerFunctions.HandleContextMenu,
      }),
      expect.objectContaining({
        className: 'Viewlet Sash SashVertical SashSecondarySideBar',
        tabIndex: -1,
        onContextMenu: DomEventListenerFunctions.HandleContextMenu,
      }),
      expect.objectContaining({
        className: 'Viewlet Sash SashVertical SashPreview',
        onDblClick: DomEventListenerFunctions.HandleSashPreviewDoubleClick,
        tabIndex: -1,
        onContextMenu: DomEventListenerFunctions.HandleContextMenu,
      }),
      expect.objectContaining({
        className: 'Viewlet Sash SashHorizontal SashPanel',
        tabIndex: -1,
        onContextMenu: DomEventListenerFunctions.HandleContextMenu,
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
  expect(dom).toContainEqual(expect.objectContaining({ className: 'PreviewAreaContent', childCount: 1 }))
})

test('getLayoutVirtualDom overlays the workspace with remote SSH progress', () => {
  // @ts-ignore
  const dom = getProgressDom('Installing the LVCE Editor server…')
  const overlay = dom.find((node) => node.className === 'WorkspaceProgressOverlay')

  expect(overlay).toMatchObject({ className: 'WorkspaceProgressOverlay', childCount: 1 })
  expect(dom).toContainEqual(
    expect.objectContaining({
      ariaLabel: 'Loading Remote SSH Workspace…',
      className: 'WorkspaceProgressDialog',
      role: 'dialog',
      ariaModal: true,
    }),
  )
  expect(dom).toContainEqual(
    expect.objectContaining({
      ariaLabel: 'Cancel opening Remote SSH workspace',
      title: 'Cancel opening Remote SSH workspace',
      onClick: DomEventListenerFunctions.HandleClickCancelWorkspaceProgress,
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
      className: 'WorkspaceProgressDialog',
      role: 'dialog',
      ariaModal: true,
    }),
  )
  expect(dom).toContainEqual(
    expect.objectContaining({
      ariaLabel: 'Cancel reopening in container',
      title: 'Cancel reopening in container',
      onClick: DomEventListenerFunctions.HandleClickCancelWorkspaceProgress,
    }),
  )
  expect(dom.map((node) => node.text).filter(Boolean)).toEqual(['Reopening in Container…', stage])
})

test('getLayoutVirtualDom does not render the preview close button when preview is hidden', () => {
  const state = {
    activityBarVisible: false,
    mainVisible: true,
    mainId: 1,
    panelSashVisible: false,
    panelVisible: false,
    panelId: -1,
    previewSashVisible: false,
    previewVisible: false,
    previewId: -1,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: false,
    statusBarId: -1,
    titleBarVisible: false,
    titleBarId: -1,
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom.some((node) => node.className?.includes('PreviewCloseButton'))).toBe(false)
  expect(dom).not.toContainEqual(expect.objectContaining({ className: 'Viewlet Sash SashVertical SashPreview' }))
})

test('getLayoutVirtualDom renders the panel sash when the panel is hidden', () => {
  const state = {
    activityBarVisible: false,
    mainVisible: true,
    mainId: 1,
    panelSashVisible: true,
    panelVisible: false,
    panelId: -1,
    previewSashVisible: false,
    previewVisible: false,
    previewId: -1,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: true,
    statusBarId: 2,
    titleBarVisible: false,
    titleBarId: -1,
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
    mainVisible: true,
    mainId: 1,
    panelSashVisible: false,
    panelVisible: true,
    panelId: 2,
    previewSashVisible: false,
    previewVisible: false,
    previewId: -1,
    secondaryPreviewSashVisible: false,
    secondaryPreviewVisible: false,
    secondaryPreviewId: -1,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: true,
    statusBarId: 3,
    titleBarVisible: false,
    titleBarId: -1,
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
    mainVisible: true,
    mainId: 1,
    panelSashVisible: false,
    panelVisible: true,
    panelId: 4,
    previewActionsUid: 3,
    previewSashVisible: true,
    previewVisible: true,
    previewId: 2,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: true,
    statusBarId: 5,
    titleBarVisible: true,
    titleBarId: 10,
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
  expect(getVisibleChildren(contentArea).map(({ node }) => node.uid)).toEqual([1])
  expect(previewArea.children.map(({ node }) => node.uid ?? node.className)).toEqual(['PreviewAreaContent', 3, 'IconButton PreviewCloseButton'])
  expect(previewArea.children[0].children.map(({ node }) => node.uid)).toEqual([2])
})

test('getLayoutVirtualDom renders an independently closable secondary preview', () => {
  const state = {
    activityBarVisible: false,
    mainVisible: true,
    mainId: 1,
    panelSashVisible: false,
    panelVisible: false,
    panelId: -1,
    previewSashVisible: false,
    previewVisible: false,
    previewId: -1,
    secondaryPreviewActionsUid: 7,
    secondaryPreviewSashVisible: true,
    secondaryPreviewVisible: true,
    secondaryPreviewId: 6,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: false,
    statusBarId: -1,
    titleBarVisible: false,
    titleBarId: -1,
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
    mainVisible: true,
    mainId: 1,
    panelSashVisible: false,
    panelVisible: false,
    panelId: -1,
    previewActionsUid: -1,
    previewOrientation: 'vertical',
    previewSashVisible: true,
    previewVisible: true,
    previewId: 2,
    secondaryPreviewActionsUid: -1,
    secondaryPreviewSashVisible: true,
    secondaryPreviewVisible: true,
    secondaryPreviewId: 3,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: false,
    statusBarId: -1,
    titleBarVisible: false,
    titleBarId: -1,
  }

  // @ts-ignore
  const workbench = parseVirtualDom(getLayoutVirtualDom(state))
  const [body] = getVisibleChildren(workbench)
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
    mainVisible: true,
    mainId: 1,
    mountedViewletsBySource: { 50: [10] },
    panelSashVisible: false,
    panelVisible: false,
    panelId: -1,
    previewSashVisible: false,
    previewVisible: false,
    previewId: -1,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: false,
    statusBarId: -1,
    titleBarVisible: false,
    titleBarId: -1,
    widgetReferences: [
      { parentUid: 10, uid: 20 },
      { parentUid: 11, uid: 21 },
    ],
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom.at(-1)).toEqual({ type: 100, uid: 20 })
  expect(dom.some((node) => node.uid === 21)).toBe(false)
  expect(getVisibleChildren(parseVirtualDom(dom))).toHaveLength(2)
})

test('getLayoutVirtualDom keeps title bar widgets mounted after editor mount references are published', () => {
  const state = {
    activityBarVisible: false,
    mainVisible: true,
    mainId: 1,
    mountedViewletsBySource: { 50: [10] },
    panelSashVisible: false,
    panelVisible: false,
    panelId: -1,
    previewSashVisible: false,
    previewVisible: false,
    previewId: -1,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: false,
    statusBarId: -1,
    titleBarVisible: true,
    titleBarId: 6,
    widgetReferences: [
      { parentUid: 6, uid: 20 },
      { parentUid: 11, uid: 21 },
    ],
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom.at(-1)).toEqual({ type: 100, uid: 20 })
  expect(dom.some((node) => node.uid === 21)).toBe(false)
  expect(getVisibleChildren(parseVirtualDom(dom))).toHaveLength(3)

  // @ts-ignore
  const hiddenDom = getLayoutVirtualDom({ ...state, titleBarVisible: false })
  expect(hiddenDom.some((node) => node.uid === 20)).toBe(false)
})

test('getLayoutVirtualDom keeps widgets visible before mounted viewlets are first published', () => {
  const state = {
    activityBarVisible: false,
    mainVisible: true,
    mainId: 1,
    panelSashVisible: false,
    panelVisible: false,
    panelId: -1,
    previewSashVisible: false,
    previewVisible: false,
    previewId: -1,
    secondarySideBarVisible: false,
    secondarySideBarId: -1,
    sideBarLocation: SideBarLocationType.Left,
    sideBarSashVisible: false,
    sideBarVisible: false,
    sideBarId: -1,
    statusBarVisible: false,
    statusBarId: -1,
    titleBarVisible: false,
    titleBarId: -1,
    widgetReferences: [{ parentUid: 10, uid: 20 }],
  }

  // @ts-ignore
  const dom = getLayoutVirtualDom(state)

  expect(dom.at(-1)).toEqual({ type: 100, uid: 20 })
})

const workbenchState = {
  activityBarVisible: true,
  activityBarId: 1,
  mainVisible: true,
  mainId: 2,
  mountedViewletsBySource: {},
  panelSashVisible: true,
  panelVisible: true,
  panelId: 3,
  previewActionsUid: 4,
  previewSashVisible: true,
  previewVisible: true,
  previewId: 5,
  secondaryPreviewActionsUid: -1,
  secondaryPreviewSashVisible: true,
  secondaryPreviewVisible: true,
  secondaryPreviewId: 6,
  secondarySideBarVisible: true,
  secondarySideBarId: 7,
  sideBarSashVisible: true,
  sideBarVisible: true,
  sideBarId: 8,
  statusBarVisible: true,
  statusBarId: 9,
  titleBarVisible: true,
  titleBarId: 10,
  widgetReferences: [{ parentUid: 2, uid: 11 }],
}

const getReferencePaths = (tree: any): Record<number, string> => {
  const paths: Record<number, string> = {}
  const visit = ({ children, node }, path: string): void => {
    if (node.type === VirtualDomElements.Reference) {
      paths[node.uid] = path
    }
    for (const [index, child] of children.entries()) {
      visit(child, `${path}/${index}`)
    }
  }
  visit(tree, '')
  return paths
}

test.each(
  [SideBarLocationType.Left, SideBarLocationType.Right].flatMap((sideBarLocation) =>
    [
      { titleBarVisible: false },
      { activityBarVisible: false },
      { sideBarVisible: false, sideBarSashVisible: false },
      { secondarySideBarVisible: false },
      { panelVisible: false },
      { panelSashVisible: false },
      { statusBarVisible: false },
      { previewVisible: false, previewSashVisible: false },
      { secondaryPreviewVisible: false, secondaryPreviewSashVisible: false },
    ].map((hidden) => ({ sideBarLocation, hidden })),
  ),
)('getLayoutVirtualDom keeps the position of other views when hiding a part: %j', ({ sideBarLocation, hidden }) => {
  const state = { ...workbenchState, sideBarLocation }
  // @ts-ignore
  const visiblePaths = getReferencePaths(parseVirtualDom(getLayoutVirtualDom(state)))
  // @ts-ignore
  const hiddenPaths = getReferencePaths(parseVirtualDom(getLayoutVirtualDom({ ...state, ...hidden })))

  expect(Object.keys(visiblePaths)).toHaveLength(11)
  expect(Object.keys(hiddenPaths).length).toBeGreaterThan(8)
  expect(visiblePaths).toMatchObject(hiddenPaths)
})

test('getLayoutVirtualDom does not add placeholders after the last visible part', () => {
  const state = { ...workbenchState, sideBarLocation: SideBarLocationType.Left, secondarySideBarVisible: false, secondaryPreviewVisible: false }
  // @ts-ignore
  const dom = getLayoutVirtualDom({ ...state, secondaryPreviewSashVisible: false })
  expect(dom.filter((node) => node.type === VirtualDomElements.Text)).toEqual([])
})
