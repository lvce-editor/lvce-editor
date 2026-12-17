export interface SideBarFocusModeLayoutStateSnapshot {
  readonly activityBarSashVisible: boolean
  readonly activityBarVisible: boolean
  readonly mainVisible: boolean
  readonly panelSashVisible: boolean
  readonly panelVisible: boolean
  readonly previewSashVisible: boolean
  readonly previewVisible: boolean
  readonly secondaryPreviewSashVisible: boolean
  readonly secondaryPreviewVisible: boolean
  readonly secondarySideBarVisible: boolean
  readonly secondarySideBarWidth: number
  readonly sideBarLocation: number
  readonly sideBarSashVisible: boolean
  readonly sideBarVisible: boolean
  readonly sideBarWidth: number
  readonly statusBarVisible: boolean
  readonly titleBarVisible: boolean
}

export interface WidgetReference {
  readonly parentUid: number
  readonly uid: number
}

export interface BrowserFullWidthState {
  readonly addressFocused: boolean
  readonly addressSelection?: { start: number; end: number }
  readonly browserBounds: { x: number; y: number; width: number; height: number }
  readonly browserUid: number
  readonly browserWasVisible?: boolean
  readonly hiddenBrowserUids: readonly number[]
  readonly hideTitleBar?: boolean
  readonly ideFocusUid: number | undefined
  readonly layout: Partial<LayoutState>
}

export interface LayoutState {
  readonly activityBarHeight: number
  readonly activityBarId: number
  readonly activityBarLeft: number
  readonly activityBarSashId: number
  readonly activityBarSashVisible: boolean
  readonly activityBarTop: number
  readonly activityBarVisible: boolean

  readonly activityBarWidth: number

  readonly aiNativeActivityBarVisible?: boolean
  readonly aiNativeLayout?: boolean
  readonly aiNativeLayoutExited?: boolean
  readonly aiNativeLayoutExitedViewUid?: number
  readonly aiNativeSettingsId?: number
  readonly applicationId?: string
  readonly assetDir: string
  readonly authErrorMessage: string
  readonly backendUrl: string
  readonly badgeCounts: Record<string, number>
  readonly browserFullWidth?: BrowserFullWidthState
  readonly browserTabDragSource?: number
  readonly browserTabDropTargetHovered?: boolean
  readonly commands: readonly any[]
  readonly commit: string
  readonly contentAreaId: number
  readonly contentAreaVisible: boolean
  readonly explicitBounds: boolean
  readonly fullScreen: boolean
  readonly initial: boolean
  readonly isStandalone?: boolean
  readonly mainHeight: number
  readonly mainId: number
  readonly mainLeft: number
  readonly mainTop: number
  readonly mainVisible: boolean
  readonly mainWidth: number
  readonly mountedViewletsBySource: Readonly<Record<number, readonly number[]>>
  readonly panelAlignment: 'center' | 'justify' | 'left' | 'right'
  readonly panelHeight: number
  readonly panelHeightBeforeMaximize: number
  readonly panelId: number
  readonly panelLeft: number
  readonly panelMaxHeight: number
  readonly panelMaximized: boolean
  readonly panelMinHeight: number
  readonly panelSashId: number
  readonly panelSashVisible: boolean
  readonly panelTop: number
  readonly panelView: string
  readonly panelVisible: boolean
  readonly panelWidth: number
  readonly platform: number
  readonly previewActionsEventListeners: readonly unknown[]
  readonly previewActionsUid: number
  readonly previewHeight: number
  readonly previewId: number
  readonly previewLeft: number
  readonly previewMaxHeight: number
  readonly previewMaxWidth: number
  readonly previewMinHeight: number
  readonly previewMinWidth: number
  readonly previewOrientation: 'horizontal' | 'vertical'
  readonly previewSashId: number
  readonly previewSashVisible: boolean
  readonly previewTop: number
  readonly previewUri: string
  readonly previewViewletId: string
  readonly previewVisible: boolean
  readonly previewWidth: number
  readonly previewWidthBeforeClose: number
  readonly restore: boolean
  readonly sashId: any
  readonly secondaryPreviewActionsEventListeners: readonly unknown[]
  readonly secondaryPreviewActionsUid: number
  readonly secondaryPreviewHeight: number
  readonly secondaryPreviewId: number
  readonly secondaryPreviewLeft: number
  readonly secondaryPreviewMaxHeight: number
  readonly secondaryPreviewMaxWidth: number
  readonly secondaryPreviewMinHeight: number
  readonly secondaryPreviewMinWidth: number
  readonly secondaryPreviewPlacement?: 'bottomLeft'
  readonly secondaryPreviewSashId: number
  readonly secondaryPreviewSashVisible: boolean
  readonly secondaryPreviewTop: number
  readonly secondaryPreviewUri: string
  readonly secondaryPreviewViewletId: string
  readonly secondaryPreviewVisible: boolean
  readonly secondaryPreviewWidth: number
  readonly secondarySideBarHeight: number
  readonly secondarySideBarId: number
  readonly secondarySideBarLeft: number
  readonly secondarySideBarMaxWidth: number
  readonly secondarySideBarMinWidth: number
  readonly secondarySideBarTop: number
  readonly secondarySideBarView: string
  readonly secondarySideBarViewlets?: readonly string[]
  readonly secondarySideBarVisible: boolean
  readonly secondarySideBarWidth: number
  readonly sideBarFocusMode: boolean
  readonly sideBarFocusModeLayout: SideBarFocusModeLayoutStateSnapshot | undefined
  readonly sideBarFocusModeTarget: 'primary' | 'secondary'
  readonly sideBarHeight: number
  readonly sideBarId: number
  readonly sideBarLeft: number
  readonly sideBarLocation: number
  readonly sideBarMaxWidth: number
  readonly sideBarMinWidth: number
  readonly sideBarSashId: number
  readonly sideBarSashVisible: boolean
  readonly sideBarTop: number
  readonly sideBarView: string
  readonly sideBarVisible: boolean
  readonly sideBarWidth: number
  readonly statusBarHeight: number
  readonly statusBarId: number
  readonly statusBarLeft: number
  readonly statusBarTop: number
  readonly statusBarVisible: boolean
  readonly statusBarWidth: number
  readonly titleBarHeight: number
  readonly titleBarId: number
  readonly titleBarLeft: number
  readonly titleBarless: boolean
  readonly titleBarNative: boolean
  readonly titleBarTop: number
  readonly titleBarVisible: boolean
  readonly titleBarVisibleBeforeFullScreen: boolean
  readonly titleBarWidth: number
  readonly uid: number
  readonly updateProgress: number
  readonly updateState: string
  readonly userName: string
  readonly userState: string
  readonly userSubscriptionPlan: string
  readonly userUsedTokens: number
  readonly widgetReferences: readonly WidgetReference[]
  readonly widgetRevisions: Readonly<Record<number, number>>
  readonly windowHeight: number
  readonly windowWidth: number
  readonly workbenchId: number
  readonly workbenchVisible: boolean
  readonly workspaceProgressId?: number
  readonly workspaceProgressKind?: 'container'
  readonly workspaceProgressMessage?: string
}

export interface LayoutStateResult {
  readonly commands: readonly any[]
  readonly newState: LayoutState
}
