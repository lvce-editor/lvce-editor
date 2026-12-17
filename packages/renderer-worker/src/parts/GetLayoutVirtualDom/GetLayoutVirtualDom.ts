import type { LayoutState } from '../ViewletLayout/LayoutState.ts'
import * as DomEventListenerFunctions from '../DomEventListenerFunctions/DomEventListenerFunctions.js'
import * as PreviewOrientation from '../PreviewOrientation/PreviewOrientation.js'
import * as SideBarLocationType from '../SideBarLocationType/SideBarLocationType.js'
import { isCompactTitleBar } from '../ViewletLayout/IsCompactTitleBar.ts'
import * as VirtualDomElements from '../VirtualDomElements/VirtualDomElements.js'
import { text } from '../VirtualDomHelpers/VirtualDomHelpers.js'

const getMainContentsVirtualDom = (state: LayoutState) => {
  const { mainId, mainVisible, panelId, panelSashVisible, panelVisible } = state
  const children: any[] = []

  if (mainVisible && mainId !== -1) {
    children.push({
      type: VirtualDomElements.Reference,
      uid: mainId,
    })
  }

  if (panelSashVisible) {
    children.push(getSashPanelDom())
  }

  if (panelVisible && panelId !== -1) {
    children.push({
      type: VirtualDomElements.Reference,
      uid: panelId,
    })
  }

  return [
    {
      childCount: children.length,
      className: 'MainContents',
      type: VirtualDomElements.Div,
    },
    ...children,
  ]
}

const getSashSideBarDom = () => {
  return [
    {
      childCount: 1,
      className: 'Viewlet Sash SashVertical SashSideBar',
      onContextMenu: DomEventListenerFunctions.HandleContextMenu,
      onDblClick: DomEventListenerFunctions.HandleSashDoubleClick,
      onPointerDown: DomEventListenerFunctions.HandleSashSideBarPointerDown,
      role: 'none',
      tabIndex: -1,
      type: VirtualDomElements.Button,
    },
    {
      childCount: 0,
      type: VirtualDomElements.Div,
    },
  ]
}

const getSashSecondarySideBarDom = () => {
  return [
    {
      childCount: 1,
      className: 'Viewlet Sash SashVertical SashSecondarySideBar',
      onContextMenu: DomEventListenerFunctions.HandleContextMenu,
      onPointerDown: DomEventListenerFunctions.HandleSashSecondarySideBarPointerDown,
      role: 'none',
      tabIndex: -1,
      type: VirtualDomElements.Button,
    },
    {
      childCount: 0,
      type: VirtualDomElements.Div,
    },
  ]
}

const getSashPreviewDom = () => {
  return {
    className: 'Viewlet Sash SashVertical SashPreview',
    onContextMenu: DomEventListenerFunctions.HandleContextMenu,
    onDblClick: DomEventListenerFunctions.HandleSashPreviewDoubleClick,
    onPointerDown: DomEventListenerFunctions.HandleSashPreviewPointerDown,
    role: 'none',
    tabIndex: -1,
    type: VirtualDomElements.Div,
  }
}

const getSashSecondaryPreviewDom = (horizontal = false) => {
  return {
    className: `Viewlet Sash ${horizontal ? 'SashHorizontal' : 'SashVertical'} SashSecondaryPreview`,
    onContextMenu: DomEventListenerFunctions.HandleContextMenu,
    onPointerDown: DomEventListenerFunctions.HandleSashSecondaryPreviewPointerDown,
    role: 'none',
    tabIndex: -1,
    type: VirtualDomElements.Div,
  }
}

const getSashPanelDom = () => {
  return {
    className: 'Viewlet Sash SashHorizontal SashPanel',
    onContextMenu: DomEventListenerFunctions.HandleContextMenu,
    onPointerDown: DomEventListenerFunctions.HandleSashPanelPointerDown,
    role: 'none',
    tabIndex: -1,
    type: VirtualDomElements.Div,
  }
}

const getActivityBarDom = (activityBarId: number) => [
  { childCount: 1, className: 'ActivityBarLayout', onWheel: 'handleActivityBarWheel', type: VirtualDomElements.Div },
  activityBarId === -1
    ? { childCount: 0, className: 'Viewlet ActivityBar', type: VirtualDomElements.Div }
    : { type: VirtualDomElements.Reference, uid: activityBarId },
]

const getSideBarDom = (sideBarId: number) => {
  if (sideBarId === -1) {
    return {
      childCount: 0,
      className: 'Viewlet SideBar',
      type: VirtualDomElements.Div,
    }
  }
  return {
    type: VirtualDomElements.Reference,
    uid: sideBarId,
  }
}

const getSecondarySideBarDom = (secondarySideBarId: number) => {
  if (secondarySideBarId === -1) {
    return {
      childCount: 0,
      className: 'Viewlet SecondarySideBar',
      type: VirtualDomElements.Div,
    }
  }
  return {
    type: VirtualDomElements.Reference,
    uid: secondarySideBarId,
  }
}

const getSettingsDom = (uid: number) => [
  { childCount: 2, className: 'AiNativeSettings', type: VirtualDomElements.Div },
  { childCount: 2, className: 'AiNativeSettingsHeader', type: VirtualDomElements.Div },
  { childCount: 1, className: 'AiNativeSettingsTitle', type: VirtualDomElements.Div },
  text('Settings'),
  {
    ariaLabel: 'Close Settings',
    childCount: 1,
    className: 'IconButton AiNativeSettingsClose',
    onClick: 'closeSettings',
    title: 'Close Settings',
    type: VirtualDomElements.Button,
  },
  { childCount: 0, className: 'MaskIcon MaskIconClose', type: VirtualDomElements.Div },
  { type: VirtualDomElements.Reference, uid },
]

const getMainDom = (mainId: number) => {
  if (mainId === -1) {
    return {
      childCount: 0,
      className: 'Viewlet Main',
      type: VirtualDomElements.Div,
    }
  }
  return {
    type: VirtualDomElements.Reference,
    uid: mainId,
  }
}

const getPreviewDom = (previewId: number) => {
  if (previewId === -1) {
    return {
      childCount: 0,
      className: 'Viewlet Preview',
      type: VirtualDomElements.Div,
    }
  }
  return {
    type: VirtualDomElements.Reference,
    uid: previewId,
  }
}

const getSecondaryPreviewDom = (secondaryPreviewId: number) => {
  if (secondaryPreviewId === -1) {
    return {
      childCount: 0,
      className: 'Viewlet SecondaryPreview',
      type: VirtualDomElements.Div,
    }
  }
  return {
    type: VirtualDomElements.Reference,
    uid: secondaryPreviewId,
  }
}

const getPreviewActionsDom = (previewActionsUid: number) => {
  return {
    type: VirtualDomElements.Reference,
    uid: previewActionsUid,
  }
}

const getPreviewCloseButtonDom = () => {
  return [
    {
      ariaLabel: 'Close Preview',
      childCount: 1,
      className: 'IconButton PreviewCloseButton',
      onClick: DomEventListenerFunctions.HandleClickClose,
      title: 'Close Preview',
      type: VirtualDomElements.Button,
    },
    {
      childCount: 0,
      className: 'MaskIcon MaskIconClose',
      type: VirtualDomElements.Div,
    },
  ]
}

const getSecondaryPreviewCloseButtonDom = () => {
  return [
    {
      ariaLabel: 'Close Secondary Preview',
      childCount: 1,
      className: 'IconButton SecondaryPreviewCloseButton',
      onClick: DomEventListenerFunctions.HandleClickCloseSecondaryPreview,
      title: 'Close Secondary Preview',
      type: VirtualDomElements.Button,
    },
    {
      childCount: 0,
      className: 'MaskIcon MaskIconClose',
      type: VirtualDomElements.Div,
    },
  ]
}

const getPreviewAreaDom = (previewId: number, previewActionsUid: number | undefined, secondary: boolean) => {
  const actionsDom = typeof previewActionsUid === 'number' && previewActionsUid !== -1 ? [getPreviewActionsDom(previewActionsUid)] : []
  const previewDom = secondary ? getSecondaryPreviewDom(previewId) : getPreviewDom(previewId)
  const closeButtonDom = secondary ? getSecondaryPreviewCloseButtonDom() : getPreviewCloseButtonDom()
  return [
    {
      childCount: 2 + actionsDom.length,
      className: secondary ? 'PreviewArea SecondaryPreviewArea' : 'PreviewArea',
      type: VirtualDomElements.Div,
    },
    {
      childCount: 1,
      className: 'PreviewAreaContent',
      type: VirtualDomElements.Div,
    },
    previewDom,
    ...actionsDom,
    ...closeButtonDom,
  ]
}

const getVerticalPreviewAreasDom = (state: LayoutState) => {
  const secondaryPreviewSashDom = state.secondaryPreviewSashVisible ? [getSashSecondaryPreviewDom(true)] : []
  return [
    {
      childCount: 2 + secondaryPreviewSashDom.length,
      className: 'PreviewAreas PreviewAreasVertical',
      type: VirtualDomElements.Div,
    },
    ...getPreviewAreaDom(state.previewId, state.previewActionsUid, false),
    ...secondaryPreviewSashDom,
    ...getPreviewAreaDom(state.secondaryPreviewId, state.secondaryPreviewActionsUid, true),
  ]
}

const getContentAreaVirtualDomLeft = (state: LayoutState) => {
  const {
    activityBarId,
    activityBarVisible,
    mainId,
    mainVisible,
    secondarySideBarId,
    secondarySideBarVisible,
    sideBarId,
    sideBarSashVisible,
    sideBarVisible,
  } = state
  const children: any[] = []

  let delta = 0
  // Add components based on sidebar location
  if (activityBarVisible && activityBarId !== -1) {
    children.push(...getActivityBarDom(activityBarId))
    delta--
  }
  if (sideBarVisible) {
    children.push(getSideBarDom(sideBarId))
  }
  if (sideBarSashVisible) {
    children.push(...getSashSideBarDom())
    delta--
  }
  if (state.aiNativeSettingsId !== undefined) {
    children.push(...getSettingsDom(state.aiNativeSettingsId))
    delta -= 6
  } else if (mainVisible) {
    children.push(getMainDom(mainId))
  }

  if (secondarySideBarVisible) {
    children.push(...getSashSecondarySideBarDom())
    delta--
  }

  if (secondarySideBarVisible) {
    children.push(getSecondarySideBarDom(secondarySideBarId))
  }

  return [
    {
      childCount: children.length + delta,
      className: 'ContentArea',
      type: VirtualDomElements.Div,
    },
    ...children,
  ]
}

const getContentAreaVirtualDomRight = (state: LayoutState) => {
  const {
    activityBarId,
    activityBarVisible,
    mainId,
    mainVisible,
    secondarySideBarId,
    secondarySideBarVisible,
    sideBarId,
    sideBarSashVisible,
    sideBarVisible,
  } = state
  const children: any[] = []
  let delta = 0
  if (secondarySideBarVisible && state.aiNativeSettingsId === undefined) {
    children.push(getSecondarySideBarDom(secondarySideBarId))
    children.push(...getSashSecondarySideBarDom())
    delta--
  }
  if (state.aiNativeSettingsId !== undefined) {
    children.push(...getSettingsDom(state.aiNativeSettingsId))
    delta -= 6
  } else if (mainVisible) {
    children.push(getMainDom(mainId))
  }
  if (secondarySideBarVisible && state.aiNativeSettingsId !== undefined) {
    children.push(getSecondarySideBarDom(secondarySideBarId))
  }
  if (sideBarSashVisible) {
    children.push(...getSashSideBarDom())
    delta--
  }
  if (sideBarVisible) {
    children.push(getSideBarDom(sideBarId))
  }
  if (activityBarVisible) {
    children.push(...getActivityBarDom(activityBarId))
    delta--
  }
  return [
    {
      childCount: children.length + delta,
      className: 'ContentArea',
      type: VirtualDomElements.Div,
    },
    ...children,
  ]
}

const getTitleBarDom = (titleBarId: number) => {
  if (titleBarId === -1) {
    return {
      childCount: 0,
      className: 'Viewlet TitleBar',
      type: VirtualDomElements.Div,
    }
  }
  return {
    type: VirtualDomElements.Reference,
    uid: titleBarId,
  }
}

const getStatusBarDom = (statusBarId: number) => {
  if (statusBarId === -1) {
    return {
      childCount: 0,
      className: 'Viewlet StatusBar',
      type: VirtualDomElements.Div,
    }
  }
  return {
    type: VirtualDomElements.Reference,
    uid: statusBarId,
  }
}
const getPanelDom = (panelId: number) => {
  if (panelId === -1) {
    return {
      childCount: 0,
      className: 'Viewlet Panel',
      type: VirtualDomElements.Div,
    }
  }
  return {
    type: VirtualDomElements.Reference,
    uid: panelId,
  }
}

const getContentAreaVirtualDom = (state: LayoutState) => {
  const { sideBarLocation } = state
  if (sideBarLocation === SideBarLocationType.Left) {
    return getContentAreaVirtualDomLeft(state)
  }
  return getContentAreaVirtualDomRight(state)
}

const getWorkbenchMainDom = (state: LayoutState) => {
  const { panelId, panelVisible, statusBarId, statusBarVisible } = state
  const children: any[] = [...getContentAreaVirtualDom(state)]
  let childCount = 1

  if (panelVisible) {
    childCount++
    children.push(getPanelDom(panelId))
  }

  if (statusBarVisible) {
    childCount++
    children.push(getStatusBarDom(statusBarId))
  }

  return [
    {
      childCount,
      className: 'WorkbenchMain',
      type: VirtualDomElements.Div,
    },
    ...children,
  ]
}

const getWorkbenchBodyDom = (state: LayoutState) => {
  const {
    previewActionsUid,
    previewId,
    previewSashVisible,
    previewVisible,
    secondaryPreviewActionsUid,
    secondaryPreviewId,
    secondaryPreviewSashVisible,
    secondaryPreviewVisible,
  } = state
  if (state.secondaryPreviewPlacement === 'bottomLeft' && state.secondaryPreviewVisible) {
    const right = state.previewVisible ? getPreviewAreaDom(previewId, previewActionsUid, false) : []
    return [
      {
        childCount: 1 + Number(state.previewVisible) + Number(previewSashVisible),
        className: 'WorkbenchBody BrowserBottomLeft',
        type: VirtualDomElements.Div,
      },
      { childCount: 2 + Number(secondaryPreviewSashVisible), className: 'BrowserLeftColumn', type: VirtualDomElements.Div },
      ...getWorkbenchMainDom(state),
      ...(secondaryPreviewSashVisible ? [getSashSecondaryPreviewDom(true)] : []),
      ...getPreviewAreaDom(secondaryPreviewId, secondaryPreviewActionsUid, true),
      ...(previewSashVisible ? [getSashPreviewDom()] : []),
      ...right,
    ]
  }
  const children: any[] = [...getWorkbenchMainDom(state)]
  let childCount = 1
  const previewsAreVertical = state.previewOrientation === PreviewOrientation.Vertical && state.previewVisible && state.secondaryPreviewVisible

  if (previewsAreVertical) {
    if (previewSashVisible) {
      childCount++
      children.push(getSashPreviewDom())
    }
    childCount++
    children.push(...getVerticalPreviewAreasDom(state))
    return [
      {
        childCount,
        className: 'WorkbenchBody',
        type: VirtualDomElements.Div,
      },
      ...children,
    ]
  }

  if (previewSashVisible) {
    childCount++
    children.push(getSashPreviewDom())
  }

  if (previewVisible) {
    childCount++
    children.push(...getPreviewAreaDom(previewId, previewActionsUid, false))
  }

  if (secondaryPreviewSashVisible) {
    childCount++
    children.push(getSashSecondaryPreviewDom())
  }

  if (secondaryPreviewVisible) {
    childCount++
    children.push(...getPreviewAreaDom(secondaryPreviewId, secondaryPreviewActionsUid, true))
  }

  return [
    {
      childCount,
      className: 'WorkbenchBody',
      type: VirtualDomElements.Div,
    },
    ...children,
  ]
}

export const getLayoutVirtualDom = (state: LayoutState) => {
  const { mountedViewletsBySource = {}, panelSashVisible, titleBarId, titleBarVisible, widgetReferences = [] } = state
  const dom: any[] = []
  let workbenchChildCount = 0

  dom.push({
    childCount: 0,
    className: `Viewlet Layout Workbench new${state.titleBarless ? ' TitleBarless' : ''}${isCompactTitleBar(state) ? ' CompactTitleBar' : ''}`,
    id: state.applicationId === undefined ? 'Workbench' : `Workbench-${state.uid}`,
    role: 'application',
    type: VirtualDomElements.Div,
  })

  if (state.aiNativeLayout) {
    dom[0].className += ' AiNativeLayout'
    if (state.aiNativeSettingsId !== undefined) dom[0].className += ' AiNativeSettingsOpen'
    if (state.sideBarLocation === SideBarLocationType.Right) dom[0].className += ' AiNativeLayoutRight'
  } else if (state.aiNativeLayoutExited) dom[0].className += ' IdeLayoutFromAi'

  if (titleBarVisible) {
    workbenchChildCount++
    dom.push(getTitleBarDom(titleBarId))
  }

  if (state.browserFullWidth) {
    dom[0].className += ` BrowserFullWidth${state.browserFullWidth.hideTitleBar ? ' BrowserFullWidthHideTitleBar' : ''}`
    dom[0].childCount = workbenchChildCount + 1
    dom.push({ type: VirtualDomElements.Reference, uid: state.browserFullWidth.browserUid })
    return dom
  }

  workbenchChildCount++
  dom.push(...getWorkbenchBodyDom(state))

  if (panelSashVisible) {
    workbenchChildCount++
    dom.push(getSashPanelDom())
  }

  const mountedSources = Object.values(mountedViewletsBySource)
  const mountedViewlets = new Set([
    ...mountedSources.flat(),
    ...dom.filter((node) => node.type === VirtualDomElements.Reference).map((node) => node.uid),
  ])
  const showAllWidgets = mountedSources.length === 0
  for (const widget of widgetReferences) {
    if (!(showAllWidgets || mountedViewlets.has(widget.parentUid))) {
      continue
    }

    workbenchChildCount++
    dom.push({
      type: VirtualDomElements.Reference,
      uid: widget.uid,
    })
  }

  if (state.browserTabDragSource !== undefined) {
    workbenchChildCount++
    const returningToPreview = state.browserTabDragSource === state.secondaryPreviewId && state.secondaryPreviewPlacement === 'bottomLeft'
    dom.push({
      ariaLabel: returningToPreview ? 'Move browser tab to preview' : 'Move browser tab below editor',
      childCount: 0,
      className: returningToPreview ? 'BrowserPreviewDropTarget' : 'BrowserBottomLeftDropTarget',
      onDragLeave: 'handleBrowserTabDragLeave',
      onDragOver: 'handleBrowserTabDragOver',
      onDrop: 'handleBrowserTabDrop',
      role: 'region',
      type: VirtualDomElements.Div,
    })
  }

  if (state.workspaceProgressMessage) {
    const isContainerProgress = state.workspaceProgressKind === 'container'
    const progressTitle = isContainerProgress ? 'Reopening in Container…' : 'Loading Remote SSH Workspace…'
    const cancelLabel = isContainerProgress ? 'Cancel reopening in container' : 'Cancel opening Remote SSH workspace'
    workbenchChildCount++
    dom.push(
      {
        childCount: 1,
        className: 'WorkspaceProgressOverlay',
        type: VirtualDomElements.Div,
      },
      {
        ariaLabel: progressTitle,
        ariaModal: true,
        childCount: 3,
        className: 'WorkspaceProgressDialog',
        role: 'dialog',
        type: VirtualDomElements.Div,
      },
      {
        ariaLabel: cancelLabel,
        childCount: 1,
        className: 'WorkspaceProgressClose IconButton',
        onClick: DomEventListenerFunctions.HandleClickCancelWorkspaceProgress,
        title: cancelLabel,
        type: VirtualDomElements.Button,
      },
      {
        childCount: 0,
        className: 'MaskIcon MaskIconClose',
        type: VirtualDomElements.Div,
      },
      { childCount: 1, className: 'WorkspaceProgressTitle', type: VirtualDomElements.Span },
      text(progressTitle),
      { childCount: 1, className: 'WorkspaceProgressStage', type: VirtualDomElements.Span },
      text(state.workspaceProgressMessage),
    )
  }

  // Update workbench childCount
  dom[0].childCount = workbenchChildCount

  return dom
}

export const getMainContentsLayoutVirtualDom = getMainContentsVirtualDom
