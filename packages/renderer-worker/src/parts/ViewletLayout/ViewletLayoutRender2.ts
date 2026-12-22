import * as Assert from '../Assert/Assert.ts'
import * as DomEventListenersFunctions from '../DomEventListenerFunctions/DomEventListenerFunctions.js'
import * as PreviewOrientation from '../PreviewOrientation/PreviewOrientation.js'
import * as SashType from '../SashType/SashType.js'
import type { LayoutState } from './LayoutState.ts'
import * as ViewletLayoutRenderDom from './ViewletLayoutRenderDom.ts'

// @ts-ignore
const kWindowWidth = 0
// @ts-ignore
const kWindowHeight = 1

// @ts-ignore
const kMainVisible = 2
// @ts-ignore
const kMainTop = 3
// @ts-ignore
const kMainLeft = 4
// @ts-ignore
const kMainWidth = 5
// @ts-ignore
const kMainHeight = 6

// @ts-ignore
const kActivityBarVisible = 7
// @ts-ignore
const kActivityBarTop = 8
// @ts-ignore
const kActivityBarLeft = 9
// @ts-ignore
const kActivityBarWidth = 10
// @ts-ignore
const kActivityBarHeight = 11

// @ts-ignore
const kSideBarVisible = 12
// @ts-ignore
const kSideBarWidth = 15
// @ts-ignore
const kSideBarMinWidth = 17
// @ts-ignore
const kSideBarMaxWidth = 18

// @ts-ignore
const kPanelVisible = 19
// const kPanelLeft = 21
// @ts-ignore
const kPanelHeight = 23
// @ts-ignore
const kPanelMinHeight = 24
// @ts-ignore
const kPanelMaxHeight = 25

// @ts-ignore
const kStatusBarVisible = 26
// @ts-ignore
const kStatusBarTop = 27
// @ts-ignore
const kStatusBarLeft = 28
// @ts-ignore
const kStatusBarWidth = 29
// @ts-ignore
const kStatusBarHeight = 30

// @ts-ignore
const kTitleBarVisible = 31
// @ts-ignore
const kTitleBarTop = 32
// @ts-ignore
const kTitleBarLeft = 33
// @ts-ignore
const kTitleBarWidth = 34
// @ts-ignore
const kTitleBarHeight = 35

// @ts-ignore
const kPreviewVisible = 36
// @ts-ignore
const kPreviewTop = 37
// @ts-ignore
const kPreviewLeft = 38
// @ts-ignore
const kPreviewWidth = 39
// @ts-ignore
const kPreviewHeight = 40

// @ts-ignore
const kTotal = 46

export const hasFunctionalRender = true
export const hasFunctionalRootRender = true
export const hasFunctionalEvents = true

const renderDom = {
  isEqual(oldState: LayoutState, newState: LayoutState) {
    return (
      oldState.aiNativeSettingsId === newState.aiNativeSettingsId &&
      oldState.aiNativeLayout === newState.aiNativeLayout &&
      oldState.browserFullWidth === newState.browserFullWidth &&
      oldState.browserTabDragSource === newState.browserTabDragSource &&
      oldState.secondaryPreviewPlacement === newState.secondaryPreviewPlacement &&
      oldState.workspaceProgressId === newState.workspaceProgressId &&
      oldState.workspaceProgressMessage === newState.workspaceProgressMessage &&
      oldState.workspaceProgressKind === newState.workspaceProgressKind &&
      oldState.mainVisible === newState.mainVisible &&
      oldState.mainId === newState.mainId &&
      oldState.titleBarVisible === newState.titleBarVisible &&
      oldState.titleBarless === newState.titleBarless &&
      oldState.titleBarId === newState.titleBarId &&
      oldState.activityBarVisible === newState.activityBarVisible &&
      oldState.activityBarId === newState.activityBarId &&
      oldState.panelVisible === newState.panelVisible &&
      oldState.panelId === newState.panelId &&
      oldState.sideBarLocation === newState.sideBarLocation &&
      oldState.sideBarVisible === newState.sideBarVisible &&
      oldState.sideBarId === newState.sideBarId &&
      oldState.secondarySideBarVisible === newState.secondarySideBarVisible &&
      oldState.secondarySideBarId === newState.secondarySideBarId &&
      oldState.statusBarVisible === newState.statusBarVisible &&
      oldState.statusBarId === newState.statusBarId &&
      oldState.panelSashVisible === newState.panelSashVisible &&
      oldState.sideBarSashVisible === newState.sideBarSashVisible &&
      oldState.previewVisible === newState.previewVisible &&
      oldState.previewOrientation === newState.previewOrientation &&
      oldState.previewSashVisible === newState.previewSashVisible &&
      oldState.previewId === newState.previewId &&
      oldState.previewActionsUid === newState.previewActionsUid &&
      oldState.secondaryPreviewVisible === newState.secondaryPreviewVisible &&
      oldState.secondaryPreviewSashVisible === newState.secondaryPreviewSashVisible &&
      oldState.secondaryPreviewId === newState.secondaryPreviewId &&
      oldState.secondaryPreviewActionsUid === newState.secondaryPreviewActionsUid &&
      oldState.secondarySideBarVisible === newState.secondarySideBarVisible &&
      oldState.widgetReferences === newState.widgetReferences &&
      oldState.mountedViewletsBySource === newState.mountedViewletsBySource
    )
  },
  apply(oldState: LayoutState, newState: LayoutState) {
    const commands = ViewletLayoutRenderDom.renderDom(oldState, newState)
    return commands
  },
  multiple: true,
}

const getPixelValue = (value: number) => {
  return Number.isFinite(value) ? `${value}px` : '0px'
}

const getRoundedPixelValue = (value: number) => {
  return `${Math.round(Number.isFinite(value) ? value : 0)}px`
}

const getCss = (newState: LayoutState) => {
  const explicitBounds = newState.explicitBounds
  const windowWidth = newState.windowWidth
  const windowHeight = newState.windowHeight
  const sideBarWidth = newState.sideBarWidth
  const activityBarWidth = newState.activityBarWidth
  const panelHeight = newState.panelHeight
  const panelWidth = newState.panelWidth
  const secondarySideBarWidth = newState.secondarySideBarWidth
  const titleBarHeight = newState.titleBarHeight
  const previewLeft = newState.previewLeft
  const previewHeight = newState.previewHeight
  const previewWidth = newState.previewWidth
  const secondaryPreviewLeft = newState.secondaryPreviewLeft
  const secondaryPreviewTop = newState.secondaryPreviewTop
  const secondaryPreviewHeight = newState.secondaryPreviewHeight
  const secondaryPreviewWidth = newState.secondaryPreviewWidth
  const previewAreasWidth =
    newState.previewOrientation === PreviewOrientation.Vertical ? Math.max(previewWidth, secondaryPreviewWidth) : previewWidth + secondaryPreviewWidth
  const previewVisible = !newState.browserFullWidth && (newState.previewVisible || newState.secondaryPreviewVisible)
  const sashSideBarLeft = newState.sideBarLeft
  const secondarySideBarLeft = newState.secondarySideBarLeft
  const sashPanelTop = newState.panelTop
  const sashPanelLeft = newState.panelLeft
  Assert.number(activityBarWidth)
  Assert.number(panelHeight)
  Assert.number(panelWidth)
  Assert.number(sideBarWidth)
  Assert.number(secondarySideBarWidth)
  Assert.number(titleBarHeight)
  Assert.number(previewLeft)
  Assert.number(previewHeight)
  Assert.number(previewWidth)
  Assert.number(secondaryPreviewLeft)
  Assert.number(secondaryPreviewTop)
  Assert.number(secondaryPreviewHeight)
  Assert.number(secondaryPreviewWidth)
  Assert.number(previewAreasWidth)
  Assert.number(sashSideBarLeft)
  Assert.number(secondarySideBarLeft)
  Assert.number(sashPanelTop)
  Assert.number(sashPanelLeft)
  if (explicitBounds) {
    Assert.number(windowWidth)
    Assert.number(windowHeight)
  }
  const sashSecondarySideBarLeft = secondarySideBarLeft + secondarySideBarWidth
  Assert.number(sashSecondarySideBarLeft)
  const appWidth = explicitBounds ? getPixelValue(windowWidth) : '100%'
  const appHeight = explicitBounds ? getPixelValue(windowHeight) : '100%'
  const rootId = newState.applicationId === undefined ? 'Workbench' : `Workbench-${newState.uid}`
  return `#${rootId} {
  --BrowserDropOpacity: ${newState.browserTabDropTargetHovered ? 1 : 0};
  --BrowserDropWidth: ${getPixelValue(newState.previewLeft)};
  --BrowserDropTop: ${getPixelValue((newState.windowHeight + (newState.titleBarVisible ? newState.titleBarHeight : 0)) / 2)};
  --BrowserReturnDropTop: ${getPixelValue(newState.titleBarVisible ? newState.titleBarHeight : 0)};
  --AppWidth: ${appWidth};
  --AppHeight: ${appHeight};
  --ActivityBarWidth: ${getPixelValue(activityBarWidth)};
  --PanelHeight: ${getPixelValue(panelHeight)};
  --PanelWidth: ${getPixelValue(panelWidth)};
  --SideBarWidth: ${getRoundedPixelValue(sideBarWidth)};
  --SecondarySideBarWidth: ${getRoundedPixelValue(secondarySideBarWidth)};
  --TitleBarHeight: ${getPixelValue(titleBarHeight)};
  --TitleBarLeft: ${getPixelValue(newState.titleBarLeft)};
  --TitleBarWidth: ${getPixelValue(newState.titleBarWidth)};
  --SashPreviewLeft: ${getRoundedPixelValue(previewLeft)};
  --NotificationRight: ${previewVisible ? `calc(100vw - ${getPixelValue(previewLeft)} + 30px)` : '30px'};
  --NotificationMaxWidth: ${previewVisible ? `min(350px, calc(${getPixelValue(previewLeft)} - 60px), calc(100vw - 60px))` : 'min(350px, calc(100vw - 60px))'};
  --PreviewAreasWidth: ${getPixelValue(previewAreasWidth)};
  --PreviewHeight: ${getPixelValue(previewHeight)};
  --PreviewWidth: ${getPixelValue(previewWidth)};
  --SashSecondaryPreviewLeft: ${getRoundedPixelValue(secondaryPreviewLeft)};
  --SashSecondaryPreviewTop: ${getRoundedPixelValue(secondaryPreviewTop)};
  --SecondaryPreviewHeight: ${getPixelValue(secondaryPreviewHeight)};
  --SecondaryPreviewWidth: ${getPixelValue(secondaryPreviewWidth)};
  --SashSideBarLeft: ${getRoundedPixelValue(sashSideBarLeft)};
  --SashSecondarySideBarLeft: ${getRoundedPixelValue(sashSecondarySideBarLeft)};
  --SashPanelTop: ${getRoundedPixelValue(sashPanelTop)};
  --SashPanelLeft: ${getRoundedPixelValue(sashPanelLeft)};
}`
}

const renderCss = {
  isEqual(oldState: LayoutState, newState: LayoutState) {
    return getCss(oldState) === getCss(newState)
  },
  apply(oldState: LayoutState, newState: LayoutState) {
    // @ts-ignore
    const css = getCss(newState)
    return [['Viewlet.setCss', newState.uid, css]]
  },
  multiple: true,
}

export const renderEventListeners = () => {
  return [
    { name: 'closeSettings', params: ['closeSettings'] },
    {
      name: DomEventListenersFunctions.HandleClickCancelWorkspaceProgress,
      params: ['handleCancelWorkspaceProgress'],
    },
    { name: 'handleActivityBarWheel', params: ['handleActivityBarWheel', 'event.deltaY'] },
    { name: 'handleBrowserTabDragOver', params: ['handleBrowserTabDragOver'], preventDefault: true, stopPropagation: true },
    { name: 'handleBrowserTabDragLeave', params: ['handleBrowserTabDragLeave'], stopPropagation: true },
    { name: 'handleBrowserTabDrop', params: ['handleBrowserTabDrop', 'event.clientX', 'event.clientY'], preventDefault: true, stopPropagation: true },
    {
      name: DomEventListenersFunctions.HandleClickClose,
      params: ['hidePreview'],
    },
    {
      name: DomEventListenersFunctions.HandleClickCloseSecondaryPreview,
      params: ['hideSecondaryPreview'],
    },
    {
      name: DomEventListenersFunctions.HandleContextMenu,
      params: ['handleContextMenu'],
    },
    {
      name: DomEventListenersFunctions.HandleSashDoubleClick,
      params: ['handleSashDoubleClick', SashType.SideBar],
    },
    {
      name: DomEventListenersFunctions.HandleSashPreviewDoubleClick,
      params: ['handleSashDoubleClick', SashType.Preview],
    },
    {
      name: DomEventListenersFunctions.HandleSashSideBarPointerDown,
      params: ['handleSashSideBarPointerDown'],
      trackPointerEvents: [DomEventListenersFunctions.HandleSashSideBarPointerMove, DomEventListenersFunctions.HandleSashSideBarPointerUp],
    },
    {
      name: DomEventListenersFunctions.HandleSashSecondarySideBarPointerDown,
      params: ['handleSashSecondarySideBarPointerDown'],
      trackPointerEvents: [DomEventListenersFunctions.HandleSashSideBarPointerMove, DomEventListenersFunctions.HandleSashSideBarPointerUp],
    },
    {
      name: DomEventListenersFunctions.HandleSashSideBarPointerMove,
      params: ['handleSashPointerMove', 'event.clientX', 'event.clientY'],
    },
    {
      name: DomEventListenersFunctions.HandleSashSideBarPointerUp,
      params: ['handleSashPointerUp'],
    },
    {
      name: DomEventListenersFunctions.HandleSashPanelPointerMove,
      params: ['handleSashPointerMove', 'event.clientX', 'event.clientY'],
    },
    {
      name: DomEventListenersFunctions.HandleSashPanelPointerUp,
      params: ['handleSashSideBarPointerUp'],
    },
    {
      name: DomEventListenersFunctions.HandleSashPanelPointerDown,
      params: ['handleSashPanelPointerDown'],
      trackPointerEvents: [DomEventListenersFunctions.HandleSashPanelPointerMove, DomEventListenersFunctions.HandleSashPanelPointerUp],
    },
    {
      name: DomEventListenersFunctions.HandleSashPanelPointerMove,
      params: ['handleSashPointerMove', 'event.clientX', 'event.clientY'],
    },
    {
      name: DomEventListenersFunctions.HandleSashPanelPointerUp,
      params: ['handleSashPanelPointerUp'],
    },
    {
      name: DomEventListenersFunctions.HandleSashPreviewPointerDown,
      params: ['handleSashPreviewPointerDown'],
      trackPointerEvents: [DomEventListenersFunctions.HandleSashSideBarPointerMove, DomEventListenersFunctions.HandleSashSideBarPointerUp],
    },
    {
      name: DomEventListenersFunctions.HandleSashSecondaryPreviewPointerDown,
      params: ['handleSashSecondaryPreviewPointerDown'],
      trackPointerEvents: [DomEventListenersFunctions.HandleSashSideBarPointerMove, DomEventListenersFunctions.HandleSashSideBarPointerUp],
    },
  ]
}

const renderWindowListeners = {
  isEqual(oldState: LayoutState) {
    return !oldState.initial
  },
  apply() {
    return [['Viewlet.attachWindowEvents']]
  },
  multiple: true,
}

export const render = [renderDom, renderCss, renderWindowListeners]
