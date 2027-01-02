import * as AreEventListenersEqual from '../AreEventListenersEqual/AreEventListenersEqual.ts'
import * as AiNativeLayout from '../AiNativeLayout/AiNativeLayout.ts'
import * as RuntimeConfig from '../RuntimeConfig/RuntimeConfig.ts'
import * as HtmlPreviewUrl from '../HtmlPreviewUrl/HtmlPreviewUrl.js'
import * as BrowserFullWidth from '../BrowserFullWidth/BrowserFullWidth.js'
import * as SideBarFocusModeBrowsers from '../SideBarFocusModeBrowsers/SideBarFocusModeBrowsers.js'
import * as ActivityBarWorker from '../ActivityBarWorker/ActivityBarWorker.js'
import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as Assert from '../Assert/Assert.ts'
import { boardViewId, getIdePath, isBoardPath, isChatPath, migrateBoardViewId } from '../BoardLayout/BoardLayout.js'
import { assetDir } from '../AssetDir/AssetDir.js'
import * as AuthAccessToken from '../AuthAccessToken/AuthAccessToken.js'
import * as AuthWorker from '../AuthWorker/AuthWorker.js'
import * as AutoUpdateType from '../AutoUpdateType/AutoUpdateType.js'
import * as ColorTheme from '../ColorTheme/ColorTheme.js'
import * as Command from '../Command/Command.js'
import * as Commit from '../Commit/Commit.js'
import * as CreateTerminalCommandLine from '../TerminalCommandLine/TerminalCommandLine.ts'
import * as EditorWorker from '../EditorWorker/EditorWorker.ts'
import * as ElectronWindow from '../ElectronWindow/ElectronWindow.js'
import * as EventListenerSets from '../EventListenerSets/EventListenerSets.ts'
import * as ExtensionHostCommands from '../ExtensionHost/ExtensionHostCommands.js'
import * as ExtensionManagementWorker from '../ExtensionManagementWorker/ExtensionManagementWorker.js'
import * as GetActiveEditor from '../GetActiveEditor/GetActiveEditor.js'
import * as GetActionsVirtualDom from '../GetActionsVirtualDom/GetActionsVirtualDom.js'
import * as GetAutoUpdateType from '../GetAutoUpdateType/GetAutoUpdateType.js'
import * as GetDefaultTitleBarHeight from '../GetDefaultTitleBarHeight/GetDefaultTitleBarHeight.js'
import * as GetExtensionViews from '../GetExtensionViews/GetExtensionViews.ts'
import * as GetTerminalSpawnOptions from '../GetTerminalSpawnOptions/GetTerminalSpawnOptions.js'
import * as Id from '../Id/Id.js'
import * as LayoutKeys from '../LayoutKeys/LayoutKeys.js'
import * as LayoutModules from '../LayoutModules/LayoutModules.ts'
import * as MenuEntriesState from '../MenuEntriesState/MenuEntriesState.js'
import * as Location from '../Location/Location.js'
import { state as locationState } from '../LocationState/LocationState.js'
import * as PanelWorker from '../PanelWorker/PanelWorker.js'
import * as OpenTextSearch from '../OpenTextSearch/OpenTextSearch.ts'
import * as Platform from '../Platform/Platform.js'
import * as PlatformType from '../PlatformType/PlatformType.js'
import * as Preferences from '../Preferences/Preferences.js'
import * as PreviewOrientation from '../PreviewOrientation/PreviewOrientation.js'
import * as ProblemsWorker from '../ProblemsWorker/ProblemsWorker.ts'
import * as Product from '../Product/Product.js'
import * as RenderMainAreaPending from '../RenderMainAreaPending/RenderMainAreaPending.ts'
import { reorderCommands } from '../ReorderCommands/ReorderCommands.js'
import * as RestoredSideBarViews from '../RestoredSideBarViews/RestoredSideBarViews.ts'
import * as SashType from '../SashType/SashType.js'
import * as SaveState from '../SaveState/SaveState.js'
import * as Workspace from '../Workspace/Workspace.js'
import * as SideBarLocationType from '../SideBarLocationType/SideBarLocationType.js'
import * as SourceControlWorker from '../SourceControlWorker/SourceControlWorker.js'
import * as StatusBarWorker from '../StatusBarWorker/StatusBarWorker.js'
import * as TitleBarWorker from '../TitleBarWorker/TitleBarWorker.js'
import { VError } from '../VError/VError.js'
import * as Viewlet from '../Viewlet/Viewlet.js'
import * as ViewletManager from '../ViewletManager/ViewletManager.js'
import * as ViewletMap from '../ViewletMap/ViewletMap.js'
import * as ViewletManagerVisitor from '../ViewletManagerVisitor/ViewletManagerVisitor.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as UpdateDynamicFocusContext from '../UpdateDynamicFocusContext/UpdateDynamicFocusContext.js'
import * as ViewletModule from '../ViewletModule/ViewletModule.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletModuleMap from '../ViewletModuleMap/ViewletModuleMap.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'
import type { WorkspaceRefresh } from '../WorkspaceChanges/WorkspaceChanges.ts'
import { getPoints } from './LayoutPoints.ts'
import type { LayoutState, LayoutStateResult, SideBarFocusModeLayoutStateSnapshot } from './LayoutState.ts'

const mainMinWidth = 100
const defaultPanelHeight = 400
const defaultSecondarySideBarViewletId = 'chat2.views.chat'

const isChatRoute = (uid: number): boolean => {
  const applicationId = ApplicationRegistry.getOwner(uid)
  if (applicationId !== undefined && !ApplicationRegistry.isOpen(applicationId)) {
    return false
  }
  const { href } = applicationId === undefined ? locationState : ApplicationRegistry.get(applicationId)
  return URL.canParse(href) && isChatPath(new URL(href).pathname)
}

const getTwoPreviewAreasWidth = (state: LayoutState): number => {
  return state.previewOrientation === PreviewOrientation.Vertical ? state.windowWidth / 2 : state.windowWidth / 3
}

const getTwoPreviewAreasHeight = (state: LayoutState): number => {
  const previewTop = state.titleBarVisible ? state.titleBarHeight : 0
  return Math.max(0, state.windowHeight - previewTop) / 2
}

const getInitialBackendUrl = () => {
  return Preferences.get('layout.backendUrl') || Product.getBackendUrl()
}

const getDefaultAuthState = () => {
  return {
    authErrorMessage: '',
    userName: '',
    userState: 'loggedOut',
    userSubscriptionPlan: '',
    userUsedTokens: 0,
  }
}

const toAuthState = (state) => {
  return {
    accessToken: AuthAccessToken.get(state.uid),
    signInState: state.userState,
    userName: state.userName,
  }
}

const toUserInfo = (state) => {
  return {
    authErrorMessage: state.authErrorMessage,
    userName: state.userName,
    userState: state.userState,
    userSubscriptionPlan: state.userSubscriptionPlan,
    userUsedTokens: state.userUsedTokens,
  }
}

const toFilteredUserInfo = (state: LayoutState, options: { readonly includeAccessToken?: boolean; readonly includeTokenUsage?: boolean } = {}) => {
  const { includeTokenUsage = true } = options
  const info = {
    ...toUserInfo(state),
    ...(options.includeAccessToken && { authAccessToken: AuthAccessToken.get(state.uid) }),
  }
  if (!includeTokenUsage) {
    delete info.userUsedTokens
  }
  return info
}

const toActivityBarUserLoginState = (userState) => {
  switch (userState) {
    case 'loggedIn':
      return 'logged in'
    case 'loggingIn':
      return 'logging in'
    case 'loggingOut':
      return 'logging out'
    default:
      return 'logged out'
  }
}

export const create = (id: number): LayoutState => {
  Assert.number(id)
  AuthAccessToken.clear(id)
  return {
    sideBarLocation: SideBarLocationType.Right,
    panelAlignment: 'justify',
    uid: id,
    activityBarId: -1,
    activityBarSashId: -1,
    sideBarSashId: -1,
    sideBarId: -1,
    secondarySideBarId: -1,
    panelSashId: -1,
    panelId: -1,
    mainId: -1,
    contentAreaId: -1,
    explicitBounds: false,
    fullScreen: false,
    statusBarId: -1,
    titleBarId: -1,
    workbenchId: -1,
    previewActionsEventListeners: [],
    previewActionsUid: -1,
    previewId: -1,
    previewSashId: -1,
    secondaryPreviewActionsEventListeners: [],
    secondaryPreviewActionsUid: -1,
    secondaryPreviewId: -1,
    secondaryPreviewSashId: -1,
    activityBarVisible: false,
    activityBarSashVisible: false,
    contentAreaVisible: true,
    mainVisible: true,
    panelSashVisible: false,
    panelVisible: false,
    previewSashVisible: false,
    previewVisible: false,
    secondaryPreviewSashVisible: false,
    secondaryPreviewVisible: false,
    sideBarSashVisible: false,
    sideBarFocusMode: false,
    sideBarFocusModeLayout: undefined,
    sideBarFocusModeTarget: 'primary',
    sideBarVisible: false,
    secondarySideBarVisible: false,
    statusBarVisible: false,
    titleBarVisible: false,
    workbenchVisible: false,
    activityBarHeight: 0,
    activityBarLeft: 0,
    activityBarTop: 0,
    activityBarWidth: 0,
    ...getDefaultAuthState(),
    mainHeight: 0,
    mainLeft: 0,
    mainTop: 0,
    mainWidth: 0,
    mountedViewletsBySource: Object.create(null),
    panelHeight: 0,
    panelLeft: 0,
    panelTop: 0,
    panelWidth: 0,
    previewHeight: 0,
    previewLeft: 0,
    previewTop: 0,
    previewWidth: 0,
    previewWidthBeforeClose: 0,
    secondaryPreviewHeight: 0,
    secondaryPreviewLeft: 0,
    secondaryPreviewTop: 0,
    secondaryPreviewWidth: 0,
    sideBarHeight: 0,
    sideBarLeft: 0,
    sideBarTop: 0,
    sideBarWidth: 0,
    secondarySideBarHeight: 0,
    secondarySideBarLeft: 0,
    secondarySideBarTop: 0,
    secondarySideBarWidth: 0,
    statusBarHeight: 0,
    statusBarLeft: 0,
    statusBarTop: 0,
    windowWidth: 0,
    windowHeight: 0,
    statusBarWidth: 0,
    titleBarHeight: 0,
    titleBarless: false,
    titleBarLeft: 0,
    titleBarTop: 0,
    titleBarVisibleBeforeFullScreen: false,
    titleBarWidth: 0,
    panelMaxHeight: 0,
    panelMaximized: false,
    panelHeightBeforeMaximize: 0,
    panelMinHeight: 0,
    previewMaxHeight: 0,
    previewMaxWidth: 0,
    previewMinHeight: 0,
    previewMinWidth: 0,
    previewOrientation: PreviewOrientation.Horizontal,
    secondaryPreviewMaxHeight: 0,
    secondaryPreviewMaxWidth: 0,
    secondaryPreviewMinHeight: 0,
    secondaryPreviewMinWidth: 0,
    restore: true,
    sideBarMaxWidth: 0,
    sideBarMinWidth: 0,
    secondarySideBarMaxWidth: 0,
    secondarySideBarMinWidth: 0,
    titleBarNative: false,
    sideBarView: '',
    secondarySideBarView: '',
    secondarySideBarViewlets: [],
    updateState: 'none',
    updateProgress: 0,
    commit: Commit.commit,
    platform: Platform.getPlatform(),
    assetDir,
    backendUrl: getInitialBackendUrl(),
    badgeCounts: Object.create(null),
    commands: [],
    sashId: SashType.None,
    previewUri: '',
    previewViewletId: ViewletModuleId.Preview,
    secondaryPreviewUri: '',
    secondaryPreviewViewletId: ViewletModuleId.Noop,
    panelView: ViewletModuleId.Problems,
    initial: true,
    widgetReferences: [],
    widgetRevisions: Object.create(null),
  }
}

export const handleWorkspaceProgress = (state: LayoutState, progress: { readonly id: number; readonly message: string }): LayoutState => {
  if (state.workspaceProgressId === progress.id && state.workspaceProgressMessage === progress.message) {
    return state
  }
  const isNewProgress = state.workspaceProgressId !== progress.id
  return {
    ...state,
    workspaceProgressId: progress.message ? progress.id : undefined,
    workspaceProgressMessage: progress.message,
    workspaceProgressKind: progress.message
      ? isNewProgress
        ? progress.message.startsWith('Starting Dev Containers for ')
          ? 'container'
          : undefined
        : state.workspaceProgressKind
      : undefined,
  }
}

export const handleCancelWorkspaceProgress = (state: LayoutState): LayoutState => {
  if (typeof state.workspaceProgressId === 'number') {
    Workspace.cancelProgress(state.workspaceProgressId)
  }
  return state
}

export const setMountedViewlets = (state: LayoutState, sourceUid: number, viewletUids: readonly number[]): LayoutStateResult => {
  Assert.number(sourceUid)
  Assert.array(viewletUids)
  return {
    newState: {
      ...state,
      mountedViewletsBySource: {
        ...state.mountedViewletsBySource,
        [sourceUid]: [...viewletUids],
      },
    },
    commands: [],
  }
}

export const saveState = (state: LayoutState) => {
  const underlying = state.browserFullWidth ? { ...state, ...state.browserFullWidth.layout } : state
  const stateToSave = underlying.sideBarFocusModeLayout ? { ...underlying, ...underlying.sideBarFocusModeLayout } : underlying
  const {
    activityBarVisible,
    panelHeight,
    panelVisible,
    panelView,
    previewUri,
    previewViewletId,
    previewVisible,
    previewWidth,
    previewHeight,
    previewOrientation,
    secondaryPreviewPlacement,
    secondaryPreviewUri,
    secondaryPreviewViewletId,
    secondaryPreviewVisible,
    secondaryPreviewWidth,
    sideBarLocation,
    sideBarView,
    sideBarVisible,
    sideBarWidth,
    secondarySideBarView,
    secondarySideBarViewlets = [],
    secondarySideBarVisible,
    secondarySideBarWidth,
    panelAlignment,
  } = stateToSave
  return {
    aiNativeLayout: state.aiNativeLayout === true,
    aiNativeActivityBarVisible: state.aiNativeActivityBarVisible ?? true,
    activityBarVisible,
    panelHeight,
    panelVisible,
    panelView,
    panelAlignment,
    previewUri,
    previewViewletId,
    previewVisible,
    previewWidth,
    previewHeight,
    previewOrientation,
    secondaryPreviewPlacement,
    secondaryPreviewUri,
    secondaryPreviewViewletId,
    secondaryPreviewVisible,
    secondaryPreviewWidth,
    sideBarLocation,
    sideBarView,
    sideBarVisible,
    sideBarWidth,
    secondarySideBarView,
    secondarySideBarViewlets,
    secondarySideBarVisible,
    secondarySideBarWidth,
  }
}

const getSideBarLocationType = () => {
  const location = Preferences.get('workbench.sideBarLocation')
  switch (location) {
    case 'left':
      return SideBarLocationType.Left
    default:
      return SideBarLocationType.Right
  }
}

const isPanelAlignment = (value: unknown): value is LayoutState['panelAlignment'] => {
  return value === 'center' || value === 'justify' || value === 'left' || value === 'right'
}

const getConfiguredPanelAlignment = (savedPanelAlignment: LayoutState['panelAlignment']) => {
  const preference = Preferences.get('workbench.panel.alignment')
  if (preference === undefined) {
    return savedPanelAlignment
  }
  return isPanelAlignment(preference) ? preference : 'justify'
}

const getSavedPoints = (savedState) => {
  if (!savedState) {
    return {
      sideBarVisible: true,
      sideBarWidth: 240,
      secondarySideBarVisible: false,
      secondarySideBarWidth: 300,
      previewWidth: 0,
      previewHeight: 0,
      previewOrientation: 'horizontal' as const,
      previewVisible: false,
      secondaryPreviewWidth: 0,
      secondaryPreviewVisible: false,
      panelVisible: false,
      panelHeight: defaultPanelHeight,
      panelAlignment: getConfiguredPanelAlignment('justify'),
    }
  }
  const {
    sideBarVisible,
    sideBarWidth,
    secondarySideBarVisible,
    secondarySideBarWidth,
    previewWidth,
    previewHeight,
    previewOrientation,
    previewVisible,
    secondaryPreviewWidth,
    secondaryPreviewVisible,
    panelVisible,
    panelHeight,
    panelAlignment: savedPanelAlignment,
  } = savedState

  return {
    sideBarVisible: sideBarVisible ?? true,
    sideBarWidth: sideBarWidth ?? 240,
    secondarySideBarVisible: secondarySideBarVisible ?? false,
    secondarySideBarWidth: secondarySideBarWidth ?? 300,
    previewWidth: previewWidth ?? 0,
    previewHeight: previewHeight ?? 0,
    previewOrientation: previewOrientation === PreviewOrientation.Vertical ? ('vertical' as const) : ('horizontal' as const),
    previewVisible: previewVisible ?? false,
    secondaryPreviewWidth: secondaryPreviewWidth ?? 0,
    secondaryPreviewVisible: secondaryPreviewVisible ?? false,
    panelVisible: panelVisible ?? false,
    panelHeight: panelHeight ?? defaultPanelHeight,
    panelAlignment: getConfiguredPanelAlignment(isPanelAlignment(savedPanelAlignment) ? savedPanelAlignment : 'justify'),
  }
}

const isNativeTitleBarStyle = (platform) => {
  return platform === PlatformType.Electron && Preferences.get('window.titleBarStyle') === 'native'
}

const getSavedSideBarView = (savedState) => {
  if (savedState && savedState.sideBarView && typeof savedState.sideBarView === 'string') {
    return migrateBoardViewId(savedState.sideBarView)
  }
  return ViewletModuleId.Explorer
}

const getSavedPanelView = (savedState) => {
  if (savedState && typeof savedState.panelView === 'string' && savedState.panelView) {
    return savedState.panelView
  }
  return ViewletModuleId.Problems
}

const getSavedSecondarySideBarView = (savedState) => {
  if (savedState && savedState.secondarySideBarView && typeof savedState.secondarySideBarView === 'string') {
    return migrateLegacyViewletId(savedState.secondarySideBarView)
  }
  return defaultSecondarySideBarViewletId
}

const migrateLegacyViewletId = (viewletId: string): string => {
  return viewletId === ViewletModuleId.Chat ? defaultSecondarySideBarViewletId : migrateBoardViewId(viewletId)
}

const getSavedSecondarySideBarViewlets = (savedState): readonly string[] => {
  if (Array.isArray(savedState?.secondarySideBarViewlets)) {
    const viewlets = savedState.secondarySideBarViewlets
      .filter((viewletId) => typeof viewletId === 'string')
      .map((viewletId) => migrateLegacyViewletId(viewletId))
      .filter((viewletId, index, all) => all.indexOf(viewletId) === index)
    const savedView = savedState.secondarySideBarView
    const isSavedDefaultChatView = savedView === ViewletModuleId.Chat || savedView === defaultSecondarySideBarViewletId
    if (!viewlets.includes(defaultSecondarySideBarViewletId) && isSavedDefaultChatView) {
      return [...viewlets, defaultSecondarySideBarViewletId]
    }
    return viewlets
  }
  return [defaultSecondarySideBarViewletId]
}

const getSavedPreviewViewletId = (savedState) => {
  if (savedState?.previewViewletId === ViewletModuleId.SimpleBrowser) {
    return ViewletModuleId.SimpleBrowser
  }
  return ViewletModuleId.Preview
}

const getSavedSecondaryPreviewViewletId = (savedState) => {
  if (savedState?.secondaryPreviewViewletId === ViewletModuleId.SimpleBrowser) {
    return ViewletModuleId.SimpleBrowser
  }
  return savedState?.secondaryPreviewUri ? ViewletModuleId.ExtensionView : ViewletModuleId.Noop
}

const isPreviewModule = (module: LayoutModules.LayoutModule): boolean => {
  return module === LayoutModules.Preview || module === LayoutModules.SecondaryPreview
}

const getPreviewInstanceId = (state: LayoutState, module: LayoutModules.LayoutModule): number => {
  return module === LayoutModules.SecondaryPreview ? state.secondaryPreviewId : state.previewId
}

const getPreviewStorageId = (state: LayoutState, module: LayoutModules.LayoutModule): string => {
  return module === LayoutModules.SecondaryPreview ? state.secondaryPreviewViewletId : state.previewViewletId
}

const getPreviewUri = (state: LayoutState, module: LayoutModules.LayoutModule): string => {
  return module === LayoutModules.SecondaryPreview ? state.secondaryPreviewUri : state.previewUri
}

const getPreviewBoundsCommand = (uid: number, state: LayoutState, module: LayoutModules.LayoutModule): any[] => {
  const { kWidth, kHeight } = module
  return ['Viewlet.setBounds', uid, 0, 0, state[kWidth], state[kHeight]]
}

const addPreviewBoundsCommand = (commands: any[], uid: number, state: LayoutState, module: LayoutModules.LayoutModule): void => {
  if (!isPreviewModule(module) || commands.some((command) => command[0] === 'Viewlet.setBounds' && command[1] === uid)) {
    return
  }
  commands.push(getPreviewBoundsCommand(uid, state, module))
}

export const loadContent = (state: LayoutState, savedState: any): LayoutState => {
  const { Layout } = savedState
  const { bounds } = Layout
  const { windowWidth, windowHeight } = bounds
  const sideBarLocation = getSideBarLocationType()
  const restore = savedState?.restore !== false
  const isStandalone = bounds.isStandalone === true
  const standaloneMobile = restore && isStandalone && windowWidth <= 600
  const { initialLayoutMode } = savedState
  const chatRoute = restore && initialLayoutMode === undefined && isChatRoute(state.uid)
  const useAiNativeLayout =
    restore &&
    (initialLayoutMode === 'board' ||
      initialLayoutMode === 'chat' ||
      (initialLayoutMode !== 'ide' && (savedState.aiNativeLayout === true || standaloneMobile || chatRoute)))
  const stateToRestore = restore ? savedState : undefined
  const {
    panelHeight,
    panelAlignment,
    panelVisible,
    sideBarVisible,
    sideBarWidth,
    secondarySideBarVisible,
    secondarySideBarWidth,
    previewVisible,
    previewWidth,
    previewHeight,
    previewOrientation,
    secondaryPreviewVisible,
    secondaryPreviewWidth,
  } = getSavedPoints(stateToRestore)
  const savedSecondaryView = getSavedSecondarySideBarView(stateToRestore)
  const savedPrimaryView = getSavedSideBarView(stateToRestore)
  const replaceAiNativeView =
    initialLayoutMode === 'ide' &&
    stateToRestore?.aiNativeLayout === true &&
    (savedPrimaryView === boardViewId || savedPrimaryView === defaultSecondarySideBarViewletId)
  // Boards is custom-layout-only: a saved side bar placement outside its layout falls back to Explorer.
  const replaceCustomLayoutView = initialLayoutMode !== 'board' && stateToRestore?.aiNativeLayout !== true && savedPrimaryView === boardViewId
  const savedView =
    standaloneMobile || chatRoute
      ? defaultSecondarySideBarViewletId
      : replaceAiNativeView || replaceCustomLayoutView ||
          (savedState.aiNativeLayout !== true &&
            savedPrimaryView === defaultSecondarySideBarViewletId &&
            savedSecondaryView === defaultSecondarySideBarViewletId)
        ? ViewletModuleId.Explorer
        : savedPrimaryView
  const savedSecondaryViewlets = getSavedSecondarySideBarViewlets(stateToRestore)
  const previewUri = stateToRestore?.previewUri || ''
  const previewViewletId = getSavedPreviewViewletId(stateToRestore)
  const secondaryPreviewUri = stateToRestore?.secondaryPreviewUri || ''
  const secondaryPreviewViewletId = getSavedSecondaryPreviewViewletId(stateToRestore)
  const titleBarless = state.platform === PlatformType.Electron && Preferences.get('window.titleBarless.enabled') === true
  const intermediateState: LayoutState = {
    ...state,
    isStandalone,
    activityBarVisible: true,
    activityBarWidth: 48,
    mainVisible: true,
    panelHeight,
    panelAlignment,
    panelMaxHeight: 600,
    panelMinHeight: 150,
    sideBarMaxWidth: 9999999,
    secondarySideBarMaxWidth: 9999999,
    panelVisible,
    panelView: getSavedPanelView(stateToRestore),

    sideBarMinWidth: 170,
    secondarySideBarMinWidth: 220,
    sideBarVisible: standaloneMobile || sideBarVisible,
    sideBarWidth,
    secondarySideBarVisible,
    secondarySideBarWidth,
    // Must match the .StatusBar height in static/css/parts/ViewletStatusBar.css,
    // otherwise views next to the status bar are sized taller than their DOM box.
    statusBarHeight: 23,
    statusBarVisible: true,
    previewVisible,
    previewHeight: previewHeight || 350,
    previewOrientation,

    previewMinHeight: 200,
    previewMaxHeight: 1200,
    previewWidth,
    previewMinWidth: 100,
    previewMaxWidth: Math.max(1800, windowWidth / 2),
    secondaryPreviewVisible,
    secondaryPreviewPlacement: stateToRestore?.secondaryPreviewPlacement === 'bottomLeft' ? 'bottomLeft' : undefined,
    secondaryPreviewHeight: 350,
    secondaryPreviewMinHeight: 200,
    secondaryPreviewMaxHeight: 1200,
    secondaryPreviewWidth,
    secondaryPreviewMinWidth: 100,
    secondaryPreviewMaxWidth: Math.max(1800, windowWidth / 2),
    titleBarHeight: titleBarless || !isNativeTitleBarStyle(state.platform) ? GetDefaultTitleBarHeight.getDefaultTitleBarHeight() : 0,
    titleBarless,
    titleBarVisible: true,
    titleBarNative: !titleBarless && isNativeTitleBarStyle(state.platform),
    windowHeight,
    windowWidth,
    activityBarSashVisible: true,
    panelSashVisible: true,
    previewSashVisible: previewVisible,
    secondaryPreviewSashVisible: secondaryPreviewVisible,
    previewUri,
    previewViewletId,
    secondaryPreviewUri,
    secondaryPreviewViewletId,
    restore,
    sideBarLocation,
    sideBarSashVisible: sideBarVisible,
    sideBarFocusMode: false,
    sideBarFocusModeLayout: undefined,
    sideBarFocusModeTarget: 'primary',
    sideBarView: savedView,
    secondarySideBarView: savedSecondaryView,
    secondarySideBarViewlets: savedSecondaryViewlets,
    workbenchVisible: true,
    initial: false,
    ...RuntimeConfig.runtimeConfig.initialLayout,
  }
  // TODO get side bar min width from preferences
  if (savedState.detachedEditor === true) {
    return getPoints(
      {
        ...intermediateState,
        activityBarVisible: false,
        activityBarSashVisible: false,
        sideBarVisible: false,
        sideBarSashVisible: false,
        secondarySideBarVisible: false,
        panelVisible: false,
        panelSashVisible: false,
        previewVisible: false,
        previewSashVisible: false,
        secondaryPreviewVisible: false,
        secondaryPreviewSashVisible: false,
        statusBarVisible: false,
        restore: false,
      },
      sideBarLocation,
    )
  }
  const newState = getPoints(intermediateState, sideBarLocation)
  if (!useAiNativeLayout) {
    return newState
  }
  const aiNativeState = getPoints(
    {
      ...newState,
      aiNativeActivityBarVisible: stateToRestore?.aiNativeActivityBarVisible ?? true,
      aiNativeLayout: true,
      aiNativeLayoutExited: false,
      sideBarView:
        initialLayoutMode === 'board' ? boardViewId : initialLayoutMode === 'chat' ? defaultSecondarySideBarViewletId : newState.sideBarView,
      activityBarVisible: stateToRestore?.aiNativeActivityBarVisible ?? true,
      titleBarVisible: false,
      statusBarVisible: false,
      sideBarFocusMode: true,
      sideBarFocusModeLayout: getSideBarFocusModeLayoutSnapshot(newState),
      sideBarFocusModeTarget: 'primary',
    },
    sideBarLocation,
  )
  return aiNativeState
}

export const contentLoaded = async (state: LayoutState): Promise<any[]> => {
  if (state.aiNativeLayout) {
    await ColorTheme.setAiNativeLayout(true, false)
  }
  return []
}

const show = async (state: LayoutState, module, currentViewletId, restore?: boolean, fileReferenceUri?: string | null) => {
  if (state.browserFullWidth) {
    const restored = await BrowserFullWidth.leave(state)
    const result = await show(restored.newState, module, currentViewletId, restore, fileReferenceUri)
    return { newState: result.newState, commands: [...restored.commands, ...result.commands] }
  }
  if (
    state.sideBarFocusMode &&
    module !== LayoutModules.SideBar &&
    module !== LayoutModules.StatusBar &&
    module !== LayoutModules.TitleBar &&
    !(state.aiNativeLayout && module === LayoutModules.ActivityBar)
  ) {
    return {
      newState: state,
      commands: [],
    }
  }
  const { kVisible, kTop, kLeft, kWidth, kHeight, moduleId, kId } = module
  if (state[kVisible]) {
    return {
      newState: state,
      commands: [],
    }
  }
  const { restore: defaultRestore } = state
  const shouldRestore = restore ?? defaultRestore
  const intermediateState: LayoutState = getPoints({
    ...state,
    [kVisible]: true,
    // A hidden panel's computed height is 0, so reopening it needs the default height.
    ...(module === LayoutModules.Panel && !state.panelHeight ? { panelHeight: defaultPanelHeight } : {}),
    ...(state.aiNativeLayout && module === LayoutModules.ActivityBar ? { aiNativeActivityBarVisible: true } : {}),
    ...(module === LayoutModules.Preview ? { previewSashVisible: true } : {}),
    ...(module === LayoutModules.SecondaryPreview ? { secondaryPreviewSashVisible: true } : {}),
    ...(module === LayoutModules.SideBar ? { sideBarSashVisible: true } : {}),
  })
  const x = intermediateState[kLeft]
  const y = intermediateState[kTop]
  const width = intermediateState[kWidth]
  const height = intermediateState[kHeight]
  const uid = state.uid
  const childUid = Id.create()
  // Keep preview visibility unrendered until its root creation commands are ready.
  if (module === LayoutModules.Preview) {
    ViewletStates.setState(uid, {
      ...intermediateState,
      previewVisible: state.previewVisible,
      previewActionsEventListeners: [],
      previewActionsUid: -1,
      previewId: childUid,
    })
  } else if (module === LayoutModules.SecondaryPreview) {
    ViewletStates.setState(uid, {
      ...intermediateState,
      secondaryPreviewVisible: state.secondaryPreviewVisible,
      secondaryPreviewActionsEventListeners: [],
      secondaryPreviewActionsUid: -1,
      secondaryPreviewId: childUid,
    })
  }
  const viewletModuleId = isPreviewModule(module) ? getPreviewStorageId(state, module) : moduleId
  let uri = ''
  if (isPreviewModule(module)) {
    uri = getPreviewUri(state, module)
  }
  const viewlet = {
    disposed: false,
    getModule: ViewletModule.load,
    args:
      module === LayoutModules.SideBar && currentViewletId ? [currentViewletId, ...(fileReferenceUri === undefined ? [] : [fileReferenceUri])] : [],
    id: viewletModuleId,
    type: 0,
    // @ts-ignore
    uri,
    show: false,
    focus: false,
    x,
    y,
    width,
    height,
    parentUid: uid,
    uid: childUid,
  }
  const restoreState: any = shouldRestore ? undefined : { restore: false }
  const commands = await ViewletManager.load(viewlet, false, shouldRestore, restoreState)
  if (module === LayoutModules.ActivityBar && state.aiNativeLayout) {
    commands.push(...(await setActivityBarAiNativeLayout(childUid, true)))
  }
  addPreviewBoundsCommand(commands, childUid, intermediateState, module)
  if (commands) {
    // commands.push(['Viewlet.append', uid, childUid])
  }

  // TODO component might already be hidden again at this point
  const resizeCommands = await getResizeCommands(state, intermediateState)
  commands.push(...resizeCommands)
  const latestState = isPreviewModule(module) ? ViewletStates.getState(uid) : intermediateState
  return {
    newState: {
      ...intermediateState,
      ...latestState,
      [kVisible]: intermediateState[kVisible],
      [kId]: childUid,
    },
    commands,
  }
}

const renderActivityBarCommands = async (activityBarId: number) => {
  const diffResult = await ActivityBarWorker.invoke('ActivityBar.diff2', activityBarId)
  return ActivityBarWorker.invoke('ActivityBar.render2', activityBarId, diffResult)
}

const setActivityBarAiNativeLayout = async (activityBarId: number, enabled: boolean) => {
  if (activityBarId === -1) {
    return []
  }
  await ActivityBarWorker.invoke('ActivityBar.setAiNativeLayout', activityBarId, enabled)
  return renderActivityBarCommands(activityBarId)
}

const renderSideBarActivityBarCommands = async (activityBarId: number, sideBarView: string, sideBarVisible: boolean) => {
  if (activityBarId === -1) {
    return []
  }
  await ActivityBarWorker.invoke('ActivityBar.handleSideBarStateChange', activityBarId, sideBarView, sideBarVisible)
  return renderActivityBarCommands(activityBarId)
}

const getActivePreviewViewIds = (state: LayoutState): readonly string[] => {
  const viewIds: string[] = []
  if (state.previewVisible && state.previewViewletId === ViewletModuleId.ExtensionView) {
    viewIds.push(state.previewUri)
  }
  if (state.secondaryPreviewVisible && state.secondaryPreviewViewletId === ViewletModuleId.ExtensionView) {
    viewIds.push(state.secondaryPreviewUri)
  }
  return viewIds.filter(Boolean)
}

const renderPreviewActivityBarCommands = async (oldState: LayoutState, newState: LayoutState) => {
  const { activityBarId } = newState
  if (activityBarId === -1) {
    return []
  }
  const oldViewIds = getActivePreviewViewIds(oldState)
  const newViewIds = getActivePreviewViewIds(newState)
  const deactivated = oldViewIds.filter((viewId) => !newViewIds.includes(viewId))
  const activated = newViewIds.filter((viewId) => !oldViewIds.includes(viewId))
  if (deactivated.length === 0 && activated.length === 0) {
    return []
  }
  for (const viewId of deactivated) {
    await ActivityBarWorker.invoke('ActivityBar.handleActiveViewStateChange', activityBarId, viewId, false)
  }
  for (const viewId of activated) {
    await ActivityBarWorker.invoke('ActivityBar.handleActiveViewStateChange', activityBarId, viewId, true)
  }
  return renderActivityBarCommands(activityBarId)
}

const renderActivityBarAuthCommands = async (state: LayoutState) => {
  const { activityBarId, userState } = state
  if (activityBarId === -1) {
    return []
  }
  await ActivityBarWorker.invoke(
    'ActivityBar.setUserLoginState',
    activityBarId,
    toActivityBarUserLoginState(userState),
    toFilteredUserInfo(state),
    Product.getProductNameLong(),
  )
  const diffResult = await ActivityBarWorker.invoke('ActivityBar.diff2', activityBarId)
  return ActivityBarWorker.invoke('ActivityBar.render2', activityBarId, diffResult)
}

const getAuthFanoutCommands = async (state: LayoutState) => {
  const activityBarCommands = await renderActivityBarAuthCommands(state)
  return Array.isArray(activityBarCommands) ? activityBarCommands : []
}

const toggle = (state: LayoutState, module: LayoutModules.LayoutModule, moduleId?: any) => {
  const { kVisible } = module
  if (state[kVisible]) {
    return hide(state, module)
  }
  return show(state, module, moduleId)
}

const getSideBarFocusModeLayoutSnapshot = (state: LayoutState): SideBarFocusModeLayoutStateSnapshot => {
  return {
    sideBarLocation: state.sideBarLocation,
    titleBarVisible: state.titleBarVisible,
    statusBarVisible: state.statusBarVisible,
    activityBarSashVisible: state.activityBarSashVisible,
    activityBarVisible: state.activityBarVisible,
    mainVisible: state.mainVisible,
    panelSashVisible: state.panelSashVisible,
    panelVisible: state.panelVisible,
    previewSashVisible: state.previewSashVisible,
    previewVisible: state.previewVisible,
    secondaryPreviewSashVisible: state.secondaryPreviewSashVisible,
    secondaryPreviewVisible: state.secondaryPreviewVisible,
    secondarySideBarVisible: state.secondarySideBarVisible,
    secondarySideBarWidth: state.secondarySideBarWidth,
    sideBarSashVisible: state.sideBarSashVisible,
    sideBarVisible: state.sideBarVisible,
    sideBarWidth: state.sideBarWidth,
  }
}

// The view which fills the window, or an empty string when no view does.
export const getSideBarFocusModeView = (state: LayoutState): string => {
  if (!state.sideBarFocusMode) {
    return ''
  }
  return state.sideBarFocusModeTarget === 'secondary' ? state.secondarySideBarView : state.sideBarView
}

export const getSideBarFocusMode = (state: LayoutState): boolean => {
  return state.sideBarFocusMode
}

export const enterSideBarFocusMode = async (
  state: LayoutState,
  target: 'primary' | 'secondary' = 'primary',
  aiNativeLayout = false,
): Promise<LayoutStateResult> => {
  if (state.browserFullWidth) {
    const restored = await BrowserFullWidth.leave(state)
    const result = await enterSideBarFocusMode(restored.newState, target, aiNativeLayout)
    return { newState: result.newState, commands: [...restored.commands, ...result.commands] }
  }
  const targetVisible = target === 'secondary' ? state.secondarySideBarVisible : state.sideBarVisible
  if (state.sideBarFocusMode || !targetVisible) {
    return {
      newState: state,
      commands: [],
    }
  }
  const newState = getPoints({
    ...state,
    aiNativeLayout,
    ...(aiNativeLayout
      ? {
          aiNativeActivityBarVisible: state.aiNativeActivityBarVisible ?? true,
          activityBarVisible: state.aiNativeActivityBarVisible ?? true,
        }
      : {}),
    aiNativeLayoutExited: false,
    aiNativeLayoutExitedViewUid: undefined,
    ...(aiNativeLayout ? { titleBarVisible: false, statusBarVisible: false } : {}),
    sideBarFocusMode: true,
    sideBarFocusModeLayout: getSideBarFocusModeLayoutSnapshot(state),
    sideBarFocusModeTarget: target,
  })
  const activityBarCommands = aiNativeLayout ? await setActivityBarAiNativeLayout(newState.activityBarId, true) : []
  if (aiNativeLayout) {
    await ColorTheme.setAiNativeLayout(true)
  }
  return {
    newState,
    commands: [...activityBarCommands, ...(await getResizeCommands(state, newState))],
  }
}

export const leaveSideBarFocusMode = async (state: LayoutState): Promise<LayoutStateResult> => {
  if (!state.sideBarFocusMode || !state.sideBarFocusModeLayout) {
    return {
      newState: state,
      commands: [],
    }
  }
  const settingsResult = await AiNativeLayout.closeSettings(state)
  state = settingsResult.newState
  const exitedSideBarId = state.sideBarFocusModeTarget === 'secondary' ? state.secondarySideBarId : state.sideBarId
  const exitedViewUid = ViewletStates.getInstance(exitedSideBarId)?.state.childUid
  let newState = getPoints({
    ...state,
    ...state.sideBarFocusModeLayout,
    aiNativeLayout: false,
    aiNativeLayoutExited: state.aiNativeLayout,
    aiNativeLayoutExitedViewUid: state.aiNativeLayout ? exitedViewUid : undefined,
    sideBarFocusMode: false,
    sideBarFocusModeLayout: undefined,
    sideBarFocusModeTarget: 'primary',
  })
  const restoredCommands: any[] = [...settingsResult.commands]
  // Cold AI-native startup skips hidden parts. Create their roots before the
  // restored layout references them; resizing only handles existing instances.
  for (const module of [
    LayoutModules.Main,
    LayoutModules.ActivityBar,
    LayoutModules.SideBar,
    LayoutModules.SecondarySideBar,
    LayoutModules.TitleBar,
    LayoutModules.StatusBar,
    LayoutModules.Panel,
    LayoutModules.Preview,
    LayoutModules.SecondaryPreview,
  ]) {
    if (!newState[module.kVisible] || newState[module.kId] !== -1) continue
    const result = await show({ ...newState, [module.kVisible]: false }, module, module === LayoutModules.SideBar ? newState.sideBarView : undefined)
    newState = result.newState
    restoredCommands.push(...result.commands)
  }
  const activityBarCommands = state.aiNativeLayout ? await setActivityBarAiNativeLayout(newState.activityBarId, false) : []
  if (state.aiNativeLayout) {
    await ColorTheme.setAiNativeLayout(false)
  }
  const commands = [...restoredCommands, ...activityBarCommands, ...(await getResizeCommands(state, newState))]
  if (state.platform === PlatformType.Electron && state.aiNativeLayout) {
    const badgeResult = await refreshSourceControlBadgeCount(newState)
    newState = badgeResult.newState
    commands.push(...badgeResult.commands)
  }
  return { newState, commands }
}

export const showSideBar = async (
  state: LayoutState,
  moduleId?: string,
  restore?: boolean,
  fileReferenceUri?: string | null,
): Promise<LayoutStateResult> => {
  const { restore: defaultRestore, sideBarView: currentSideBarView } = state
  const shouldRestore = restore ?? defaultRestore
  const sideBarView = moduleId || currentSideBarView || ViewletModuleId.Explorer
  if (state.applicationId === undefined && state.sideBarView === boardViewId && sideBarView !== boardViewId) {
    await Workspace.resumeDeferredWorkspace()
  }
  if (state.sideBarVisible) {
    // The side bar receives the view change as a global event, which only reaches it once its initial load has
    // finished. Sent earlier, the change would be lost while sideBarView already names the requested view.
    await ViewletManager.waitForPendingLoad(ViewletModuleId.SideBar, state.applicationId)
    const switchResult =
      state.sideBarView === sideBarView && fileReferenceUri === undefined
        ? { newState: state, commands: [] }
        : await callGlobalEvent(
            state,
            'handleSideBarViewletChange',
            sideBarView,
            shouldRestore,
            ...(fileReferenceUri === undefined ? [] : [fileReferenceUri]),
          )
    const newState = {
      ...switchResult.newState,
      sideBarView,
      sideBarVisible: true,
    }
    const activityBarCommands = await renderSideBarActivityBarCommands(newState.activityBarId, sideBarView, true)
    return {
      newState,
      commands: [...switchResult.commands, ...activityBarCommands],
    }
  }
  const sideBarState = sideBarView === state.sideBarView ? state : { ...state, sideBarView }
  const { newState, commands } = await show(sideBarState, LayoutModules.SideBar, sideBarView, shouldRestore, fileReferenceUri)
  const activityBarCommands = await renderSideBarActivityBarCommands(newState.activityBarId, sideBarView, true)
  return {
    newState: {
      ...newState,
      sideBarView,
      sideBarVisible: true,
    },
    commands: [...commands, ...activityBarCommands],
  }
}

export const leaveBoardLayout = async (state: LayoutState): Promise<LayoutStateResult> => {
  if (!state.aiNativeLayout || state.sideBarView !== boardViewId) {
    return { newState: state, commands: [] }
  }
  const explorer = await showSideBar(state, ViewletModuleId.Explorer, true)
  const ide = await leaveSideBarFocusMode(explorer.newState)
  const url = new URL(await Location.getHref())
  if (isBoardPath(url.pathname)) {
    if (url.searchParams.get('layout') === 'board') {
      url.searchParams.delete('layout')
    }
    await Location.setPathName(getIdePath(url.pathname) + url.search)
  }
  return { newState: ide.newState, commands: [...explorer.commands, ...ide.commands] }
}

// Extensions use this to leave a layout that another extension owns.
export const showIdeLayout = async (state: LayoutState): Promise<LayoutStateResult> => {
  return state.sideBarView === boardViewId ? leaveBoardLayout(state) : leaveSideBarFocusMode(state)
}

const hide = async (state: LayoutState, module): Promise<{ newState: LayoutState; commands: any }> => {
  if (
    state.sideBarFocusMode &&
    module !== LayoutModules.SideBar &&
    module !== LayoutModules.StatusBar &&
    module !== LayoutModules.TitleBar &&
    !(state.aiNativeLayout && module === LayoutModules.ActivityBar)
  ) {
    return {
      newState: state,
      commands: [],
    }
  }
  const { kVisible, moduleId } = module
  const isPreview = isPreviewModule(module)
  const instanceId = isPreview ? getPreviewInstanceId(state, module) : moduleId
  const storageId = isPreview ? getPreviewStorageId(state, module) : moduleId
  const newState = getPoints({
    ...state,
    [kVisible]: false,
    ...(state.aiNativeLayout && module === LayoutModules.ActivityBar ? { aiNativeActivityBarVisible: false } : {}),
    ...(module === LayoutModules.Preview
      ? {
          previewActionsEventListeners: [],
          previewActionsUid: -1,
          previewId: -1,
          previewSashVisible: false,
        }
      : {}),
    ...(module === LayoutModules.SecondaryPreview
      ? {
          secondaryPreviewActionsEventListeners: [],
          secondaryPreviewActionsUid: -1,
          secondaryPreviewId: -1,
          secondaryPreviewSashVisible: false,
        }
      : {}),
    ...(module === LayoutModules.SideBar ? { sideBarSashVisible: false } : {}),
  })
  // TODO save state to local storage after rending (in background)
  if (isPreview) {
    await SaveState.saveViewletStateWithStorageId(instanceId, storageId)
  } else {
    await SaveState.saveViewletState(instanceId)
  }
  // TODO also resize other viewlets if necessary
  const commands = Viewlet.disposeFunctional(instanceId)
  const actionsUid = module === LayoutModules.SecondaryPreview ? state.secondaryPreviewActionsUid : state.previewActionsUid
  if (isPreview && actionsUid !== -1) {
    commands.push(...Viewlet.disposeFunctional(actionsUid))
  }
  const resizeCommands = await getResizeCommands(state, newState)
  commands.push(...resizeCommands)

  // TODO send change event to activity bar worker
  // but in a functional way so that there is only
  // one rendering event

  return {
    newState,
    commands,
  }
}

export const hideSideBar = async (state: LayoutState) => {
  const focusResult = await leaveSideBarFocusMode(state)
  const { newState, commands } = await hide(focusResult.newState, LayoutModules.SideBar)
  const { activityBarId } = newState
  const activityBarCommands = await renderSideBarActivityBarCommands(activityBarId, newState.sideBarView, false)
  return {
    newState: {
      ...newState,
      sideBarVisible: false,
    },
    commands: [...focusResult.commands, ...commands, ...activityBarCommands],
  }
}

export const toggleSideBar = (state: LayoutState) => {
  if (state.aiNativeLayout) {
    return Command.execute('ExtensionHost.executeCommand', 'chat2.toggleSessionsList').then(() => ({
      newState: state,
      commands: [],
    }))
  }
  if (state.sideBarFocusMode) {
    return hideSideBar(state)
  }
  // @ts-ignore
  return toggle(state, LayoutModules.SideBar)
}

const moveViewOutOfPrimarySideBar = async (state: LayoutState, viewId: string): Promise<LayoutStateResult> => {
  if (!state.sideBarVisible || state.sideBarView !== viewId) {
    return { newState: state, commands: [] }
  }
  return showSideBar(state, ViewletModuleId.Explorer)
}

const isPlacedInSecondarySideBar = (state: LayoutState, viewId: string): boolean => {
  return viewId === defaultSecondarySideBarViewletId || (state.secondarySideBarViewlets || []).includes(viewId)
}

const withSecondarySideBarPlacement = (state: LayoutState, viewId: string): LayoutState => {
  const secondarySideBarViewlets = state.secondarySideBarViewlets || []
  return secondarySideBarViewlets.includes(viewId) ? state : { ...state, secondarySideBarViewlets: [...secondarySideBarViewlets, viewId] }
}

const getSideBarViewLocation = async (state: LayoutState, viewId: string): Promise<ViewLocation> => {
  if (isPlacedInSecondarySideBar(state, viewId)) {
    return 'secondarySideBar'
  }
  return getPreferredViewLocation(viewId)
}

const toggleSecondarySideBarView = async (state: LayoutState, sideBarView: string): Promise<LayoutStateResult> => {
  const primaryResult = await moveViewOutOfPrimarySideBar(withSecondarySideBarPlacement(state, sideBarView), sideBarView)
  if (primaryResult.newState.secondarySideBarVisible && primaryResult.newState.secondarySideBarView === sideBarView) {
    const hidden = await hideSecondarySideBar(primaryResult.newState)
    return { newState: hidden.newState, commands: [...primaryResult.commands, ...hidden.commands] }
  }
  const shown = primaryResult.newState.secondarySideBarVisible
    ? { newState: primaryResult.newState, commands: [] }
    : await showSecondarySideBar(primaryResult.newState)
  const opened = await openSecondarySideBarView(shown.newState, sideBarView, false, undefined)
  const focusCommands = await Viewlet.getFocusCommands(sideBarView)
  return {
    newState: opened.newState,
    commands: [...primaryResult.commands, ...(shown.commands || []), ...opened.commands, ...focusCommands],
  }
}

const revealSecondarySideBarView = async (state: LayoutState, viewId: string, focus: boolean): Promise<LayoutStateResult> => {
  const primaryResult = await moveViewOutOfPrimarySideBar(withSecondarySideBarPlacement(state, viewId), viewId)
  const alreadyOpen = primaryResult.newState.secondarySideBarVisible && primaryResult.newState.secondarySideBarView === viewId
  const shown = primaryResult.newState.secondarySideBarVisible
    ? { newState: primaryResult.newState, commands: [] }
    : await showSecondarySideBar(primaryResult.newState)
  const opened = alreadyOpen ? { newState: shown.newState, commands: [] } : await openSecondarySideBarView(shown.newState, viewId, false, undefined)
  const commands = [...primaryResult.commands, ...(shown.commands || []), ...opened.commands]
  if (!focus) {
    return { newState: opened.newState, commands }
  }
  await ViewletManager.waitForLoadContentLater(viewId)
  const focusCommands = await Viewlet.getFocusCommands(viewId)
  return {
    newState: opened.newState,
    commands: [...commands, ...focusCommands],
  }
}

// Views with placement customLayout only appear in their custom layout, not in the side bar or activity bar.
const isCustomLayoutOnlyView = async (viewId: string): Promise<boolean> => {
  if (!viewId.includes('.')) {
    return false
  }
  const view = await GetExtensionViews.getExtensionView(viewId)
  return view?.placement === 'customLayout'
}

export const toggleSideBarView = async (state: LayoutState, moduleId): Promise<LayoutStateResult> => {
  const sideBarView = moduleId || state.sideBarView || ViewletModuleId.Explorer
  const inCustomLayout = state.aiNativeLayout === true && state.sideBarView === sideBarView
  if (!inCustomLayout && (await isCustomLayoutOnlyView(sideBarView))) {
    return toggleSideBarView(state, ViewletModuleId.Explorer)
  }
  const preferredLocation = await getSideBarViewLocation(state, sideBarView)
  if (preferredLocation === 'secondarySideBar') {
    return toggleSecondarySideBarView(state, sideBarView)
  }
  if (preferredLocation === 'secondaryPreview') {
    if (state.secondaryPreviewVisible && state.secondaryPreviewUri === sideBarView) {
      return hideSecondaryPreview(state)
    }
    const secondaryPreviewState = {
      ...state,
      previewHeight:
        state.previewOrientation === PreviewOrientation.Vertical && state.previewVisible ? getTwoPreviewAreasHeight(state) : state.previewHeight,
      previewWidth: state.previewVisible ? getTwoPreviewAreasWidth(state) : state.previewWidth,
      secondaryPreviewWidth: state.previewVisible ? getTwoPreviewAreasWidth(state) : state.windowWidth / 2,
    }
    const result = await showSecondaryPreview(secondaryPreviewState, sideBarView)
    const focusCommands = await Viewlet.getFocusCommands(sideBarView)
    return {
      newState: result.newState,
      commands: [...result.commands, ...focusCommands],
    }
  }
  if (preferredLocation === 'preview') {
    if (state.previewVisible && state.previewUri === sideBarView) {
      return hidePreview(state)
    }
    const previewState = {
      ...state,
      previewHeight:
        state.previewOrientation === PreviewOrientation.Vertical && state.secondaryPreviewVisible
          ? getTwoPreviewAreasHeight(state)
          : state.previewHeight,
      previewWidth: state.previewWidthBeforeClose || (state.secondaryPreviewVisible ? getTwoPreviewAreasWidth(state) : state.windowWidth / 2),
    }
    const previewResult = await showPreview(previewState, sideBarView, ViewletModuleId.ExtensionView)
    const focusCommands = await Viewlet.getFocusCommands(sideBarView)
    return {
      newState: previewResult.newState,
      commands: [...previewResult.commands, ...focusCommands],
    }
  }
  if (state.sideBarVisible && state.sideBarView === sideBarView) {
    return hideSideBar(state)
  }
  const result = await showSideBar(state, sideBarView)
  const focusCommands = await Viewlet.getFocusCommands(sideBarView)
  return {
    newState: result.newState,
    commands: [...result.commands, ...focusCommands],
  }
}

export const showSecondarySideBar = (state: LayoutState) => {
  // @ts-ignore
  return show(state, LayoutModules.SecondarySideBar)
}

export const hideSecondarySideBar = (state: LayoutState) => {
  return hide(state, LayoutModules.SecondarySideBar)
}

export const toggleSecondarySideBar = (state: LayoutState) => {
  // @ts-ignore
  return toggle(state, LayoutModules.SecondarySideBar)
}

export const openChat = async (state: LayoutState, focus = false): Promise<LayoutStateResult> => {
  const secondarySideBarViewlets = state.secondarySideBarViewlets || []
  const stateWithChat2InSecondarySideBar = secondarySideBarViewlets.includes(defaultSecondarySideBarViewletId)
    ? state
    : { ...state, secondarySideBarViewlets: [...secondarySideBarViewlets, defaultSecondarySideBarViewletId] }
  const primaryResult = await moveViewOutOfPrimarySideBar(stateWithChat2InSecondarySideBar, defaultSecondarySideBarViewletId)
  if (primaryResult.newState.secondarySideBarVisible && primaryResult.newState.secondarySideBarView === defaultSecondarySideBarViewletId) {
    if (focus) {
      await ViewletManager.waitForLoadContentLater(defaultSecondarySideBarViewletId)
      await Viewlet.focus(defaultSecondarySideBarViewletId)
    }
    return {
      newState: primaryResult.newState,
      commands: primaryResult.commands,
    }
  }
  // @ts-ignore
  const openResult = await openSecondarySideBarView(primaryResult.newState, defaultSecondarySideBarViewletId)
  const showResult = await showSecondarySideBar(openResult.newState)
  if (focus) {
    await ViewletManager.waitForLoadContentLater(defaultSecondarySideBarViewletId)
    await Viewlet.focus(defaultSecondarySideBarViewletId)
  }
  return {
    newState: showResult.newState,
    commands: [...primaryResult.commands, ...openResult.commands, ...showResult.commands],
  }
}

export const closeChat = (state: LayoutState) => {
  return hideSecondarySideBar(state)
}

export const openCommandPalette = async (state: LayoutState): Promise<LayoutStateResult> => {
  await Command.execute('QuickPick.showCommands')
  return {
    newState: state,
    commands: [],
  }
}

const getPanelViewChangeCommands = async (state: LayoutState, moduleId: string, uri = '') => {
  if (!moduleId) {
    return []
  }
  const instance = ViewletStates.getInstance(LayoutModules.Panel.moduleId, state.applicationId)
  if (!instance) {
    return []
  }
  const panelUid = instance.state.uid
  await PanelWorker.invoke('Panel.toggleView', panelUid, moduleId, uri)
  const diffResult = await PanelWorker.invoke('Panel.diff2', panelUid)
  if (diffResult.length === 0) {
    return []
  }
  return PanelWorker.invoke('Panel.render2', panelUid, diffResult)
}

export const showPanel = async (state: LayoutState, moduleId = state.panelView, uri = '') => {
  if (state.panelVisible) {
    const commands = await getPanelViewChangeCommands(state, moduleId, uri)
    return {
      newState: {
        ...state,
        panelView: moduleId,
      },
      commands,
    }
  }
  // @ts-ignore
  const { newState, commands } = await show(state, LayoutModules.Panel)
  const panelViewCommands = await getPanelViewChangeCommands(state, moduleId, uri)
  return {
    newState: {
      ...newState,
      panelView: moduleId,
    },
    commands: [...commands, ...panelViewCommands],
  }
}

export const openIntegratedTerminal = async (state: LayoutState, cwd: string): Promise<LayoutStateResult> => {
  const terminalsExist = Boolean(ViewletStates.getInstance(ViewletModuleId.Terminals))
  if (terminalsExist) {
    if (!state.panelVisible || state.panelView !== ViewletModuleId.Terminals) {
      await Viewlet.executeViewletCommand(state.uid, 'showPanel', ViewletModuleId.Terminals)
      await Command.execute('Terminals.addTerminal', cwd)
      return { newState: state, commands: [] }
    }
    await Command.execute('Terminals.addTerminal', cwd)
    return {
      newState: {
        ...state,
        panelView: ViewletModuleId.Terminals,
      },
      commands: [],
    }
  }
  return showPanel(state, ViewletModuleId.Terminals, cwd)
}

export const runInTerminal = async (
  state: LayoutState,
  execution: { readonly command: string; readonly args: readonly string[]; readonly cwd: string },
): Promise<LayoutStateResult> => {
  Assert.object(execution)
  Assert.string(execution.command)
  Assert.string(execution.cwd)
  Assert.array(execution.args)
  // The command is typed into the user's default shell, so the shell keeps its prompt after the command exits.
  const shell = await GetTerminalSpawnOptions.getTerminalSpawnOptions(execution.cwd)
  const options = {
    ...shell,
    initialInput: shell.spawnError ? undefined : CreateTerminalCommandLine.createCommandLine(shell.command, execution.command, execution.args),
  }
  // Await the panel DOM before creating and focusing the process terminal.
  await Viewlet.executeViewletCommand(state.uid, 'showPanel', ViewletModuleId.Terminals)
  if (state.applicationId === undefined) {
    await Command.execute('Terminals.addTerminal', execution.cwd, options)
  } else {
    await ViewletManager.executeForApplication(state.applicationId, 'Terminals.addTerminal', execution.cwd, options)
  }
  return { newState: state, commands: [] }
}

export const openProblems = async (state: LayoutState, filterValue?: string): Promise<LayoutStateResult> => {
  const result = await showPanel(state, ViewletModuleId.Problems)
  if (filterValue !== undefined) {
    await Command.execute('Problems.handleFilterInput', filterValue)
  }
  return result
}

export const openOutput = async (state: LayoutState, channelId?: string): Promise<LayoutStateResult> => {
  if (channelId === undefined) {
    return showPanel(state, ViewletModuleId.Output)
  }
  // Commit the panel's DOM before updating the channel value in its toolbar.
  await Viewlet.executeViewletCommand(state.uid, 'showPanel', ViewletModuleId.Output, channelId)
  if (state.applicationId === undefined) {
    await Command.execute('Output.selectChannel', channelId)
  } else {
    await ViewletManager.executeForApplication(state.applicationId, 'Output.selectChannel', channelId)
  }
  // Like VS Code, showing a specific output channel moves keyboard focus into its content.
  const outputInstance = ViewletStates.getInstance(ViewletModuleId.Output, state.applicationId)
  if (outputInstance) {
    await RendererProcess.invoke('Viewlet.focusSelector', outputInstance.state.uid, '.OutputContent')
  }
  return {
    newState: state,
    commands: [],
  }
}

export const openDebugConsole = async (state: LayoutState, inputValue?: string): Promise<LayoutStateResult> => {
  const result = await showPanel(state, ViewletModuleId.DebugConsole)
  if (inputValue !== undefined) {
    await Command.execute('ViewletDebugConsole.handleInput', inputValue)
  }
  return result
}

export const hidePanel = (state: LayoutState) => {
  return hide(state, LayoutModules.Panel)
}

const getCurrentPanelView = async (state: LayoutState): Promise<string> => {
  const instance = ViewletStates.getInstance(LayoutModules.Panel.moduleId, state.applicationId)
  if (!instance) {
    return state.panelView
  }
  return PanelWorker.invoke('Panel.getCurrentViewletId', instance.state.uid)
}

export const togglePanel = async (state: LayoutState, moduleId = ViewletModuleId.None): Promise<LayoutStateResult> => {
  if (!state.panelVisible) {
    return showPanel(state, moduleId || state.panelView)
  }
  const currentPanelView = await getCurrentPanelView(state)
  if (!moduleId || currentPanelView === moduleId) {
    return hidePanel(state)
  }
  return showPanel(state, moduleId)
}

const mainMinHeight = 100

export const maximizePanel = async (state: LayoutState): Promise<LayoutStateResult> => {
  if (state.panelMaximized || state.sideBarFocusMode) {
    return {
      newState: state,
      commands: [],
    }
  }
  const maxPanelHeight = state.windowHeight - state.titleBarHeight - state.statusBarHeight - mainMinHeight
  const intermediateState = {
    ...state,
    panelMaximized: true,
    panelHeightBeforeMaximize: state.panelHeight,
    panelVisible: true,
    panelHeight: Math.min(maxPanelHeight, state.panelMaxHeight || Infinity),
  }
  const newState = getPoints(intermediateState)
  const resizeCommands = await getResizeCommands(state, newState)
  const panelLayoutCommands = await getPanelLayoutChangeCommands(newState)
  return {
    newState,
    commands: [...resizeCommands, ...panelLayoutCommands],
  }
}

export const unmaximizePanel = async (state: LayoutState): Promise<LayoutStateResult> => {
  if (!state.panelMaximized || !state.panelVisible || state.sideBarFocusMode) {
    return {
      newState: state,
      commands: [],
    }
  }
  const intermediateState = {
    ...state,
    panelMaximized: false,
    panelHeight: state.panelHeightBeforeMaximize,
  }
  const newState = getPoints(intermediateState)
  const resizeCommands = await getResizeCommands(state, newState)
  const panelLayoutCommands = await getPanelLayoutChangeCommands(newState)
  return {
    newState,
    commands: [...resizeCommands, ...panelLayoutCommands],
  }
}

export const showActivityBar = (state: LayoutState) => {
  // @ts-ignore
  return show(state, LayoutModules.ActivityBar)
}

export const hideActivityBar = (state: LayoutState) => {
  return hide(state, LayoutModules.ActivityBar)
}

export const toggleActivityBar = (state: LayoutState) => {
  // @ts-ignore
  return toggle(state, LayoutModules.ActivityBar)
}

export const toggleMenuBar = async (state: LayoutState): Promise<LayoutStateResult> => {
  const titleBar = ViewletStates.getInstance(LayoutModules.TitleBar.moduleId, state.applicationId)
  if (titleBar) {
    const titleBarState = await TitleBarWorker.invoke('TitleBar.getComponentState', titleBar.state.uid)
    const command = titleBarState.titleBarMenuBarEnabled ? 'hideMenuBar' : 'showMenuBar'
    await Viewlet.executeViewletCommand(titleBar.state.uid, command)
  }
  return {
    newState: state,
    commands: [],
  }
}

type ViewLocation = 'preview' | 'secondaryPreview' | 'secondarySideBar' | 'sideBar'

const getPreferredViewLocation = async (viewId: string): Promise<ViewLocation> => {
  if (!viewId.includes('.')) {
    return 'sideBar'
  }
  const view = await GetExtensionViews.getExtensionView(viewId)
  if (view?.preferredLocation === 'preview' || view?.preferredLocation === 'secondaryPreview' || view?.preferredLocation === 'secondarySideBar') {
    return view.preferredLocation
  }
  return 'sideBar'
}

export const showStatusBar = (state: LayoutState) => {
  // @ts-ignore
  return show(state, LayoutModules.StatusBar)
}

export const hideStatusBar = (state: LayoutState) => {
  return hide(state, LayoutModules.StatusBar)
}

export const toggleStatusBar = (state: LayoutState) => {
  // @ts-ignore
  return toggle(state, LayoutModules.StatusBar)
}

const getPreviewViewletId = (uri: string) => {
  if (uri.startsWith('simple-browser://')) {
    return ViewletModuleId.SimpleBrowser
  }
  return ViewletModuleId.Preview
}

const replacePreview = async (state: LayoutState, uri: string, previewViewletId: string): Promise<LayoutStateResult> => {
  await SaveState.saveViewletStateWithStorageId(state.previewId, state.previewViewletId)
  const commands = Viewlet.disposeFunctional(state.previewId)
  if (state.previewActionsUid !== -1) {
    commands.push(...Viewlet.disposeFunctional(state.previewActionsUid))
  }
  const childUid = Id.create()
  const newState = {
    ...state,
    previewActionsEventListeners: [],
    previewActionsUid: -1,
    previewId: childUid,
    previewUri: uri,
    previewViewletId,
  }
  ViewletStates.setState(state.uid, newState)
  const viewlet = {
    disposed: false,
    getModule: ViewletModule.load,
    args: [],
    id: previewViewletId,
    type: 0,
    uri,
    show: false,
    focus: false,
    x: state.previewLeft,
    y: state.previewTop,
    width: state.previewWidth,
    height: state.previewHeight,
    parentUid: state.uid,
    uid: childUid,
  }
  const loadCommands = await ViewletManager.load(viewlet, false, true, undefined)
  commands.push(...loadCommands)
  addPreviewBoundsCommand(commands, childUid, state, LayoutModules.Preview)
  const latestState = ViewletStates.getState(state.uid)
  return {
    newState: {
      ...newState,
      ...latestState,
    },
    commands,
  }
}

const movePreviewToSecondaryPreview = async (state: LayoutState): Promise<LayoutStateResult> => {
  const newState = getPoints({
    ...state,
    previewActionsEventListeners: [],
    previewActionsUid: -1,
    previewId: -1,
    previewSashVisible: false,
    previewVisible: false,
    previewWidth: getTwoPreviewAreasWidth(state),
    secondaryPreviewActionsEventListeners: state.previewActionsEventListeners,
    secondaryPreviewActionsUid: state.previewActionsUid,
    secondaryPreviewId: state.previewId,
    secondaryPreviewSashVisible: true,
    secondaryPreviewUri: state.previewUri,
    secondaryPreviewViewletId: state.previewViewletId,
    secondaryPreviewVisible: true,
    secondaryPreviewWidth: getTwoPreviewAreasWidth(state),
  })
  ViewletStates.setState(state.uid, newState)
  const commands = await getResizeCommands(state, newState)
  return {
    newState,
    commands,
  }
}

export const showPreview = async (
  initialState: LayoutState,
  uri: string = initialState.previewUri,
  previewViewletId: string = getPreviewViewletId(uri),
) => {
  if (previewViewletId === ViewletModuleId.Preview && /\.html?(?:[?#].*)?$/i.test(uri)) {
    return showPreview(initialState, HtmlPreviewUrl.encode(uri), ViewletModuleId.SimpleBrowser)
  }
  if (HtmlPreviewUrl.isHtmlPreviewUrl(uri)) {
    previewViewletId = ViewletModuleId.SimpleBrowser
    if (initialState.previewVisible && initialState.previewViewletId === ViewletModuleId.SimpleBrowser) {
      await Viewlet.executeViewletCommand(initialState.previewId, 'openTab', uri, 'foreground-tab')
      return { newState: initialState, commands: [] }
    }
  }

  if (
    initialState.previewVisible &&
    initialState.previewId !== -1 &&
    initialState.previewViewletId === ViewletModuleId.SimpleBrowser &&
    previewViewletId === ViewletModuleId.Preview &&
    !initialState.secondaryPreviewVisible
  ) {
    const moveResult = await movePreviewToSecondaryPreview(initialState)
    const showResult = await showPreview(moveResult.newState, uri, previewViewletId)
    return {
      newState: showResult.newState,
      commands: [...moveResult.commands, ...showResult.commands],
    }
  }
  const stateWithRestoredWidth =
    !initialState.previewVisible && initialState.previewWidthBeforeClose > 0
      ? {
          ...initialState,
          previewWidth: initialState.previewWidthBeforeClose,
        }
      : initialState
  const state =
    !stateWithRestoredWidth.previewVisible && stateWithRestoredWidth.secondaryPreviewVisible
      ? {
          ...stateWithRestoredWidth,
          previewHeight:
            stateWithRestoredWidth.previewOrientation === PreviewOrientation.Vertical
              ? getTwoPreviewAreasHeight(stateWithRestoredWidth)
              : stateWithRestoredWidth.previewHeight,
          previewWidth: getTwoPreviewAreasWidth(stateWithRestoredWidth),
          secondaryPreviewWidth: getTwoPreviewAreasWidth(stateWithRestoredWidth),
        }
      : stateWithRestoredWidth
  const { previewVisible, previewId, uid } = state

  if (previewVisible && previewId !== -1) {
    if (state.previewViewletId !== previewViewletId || (previewViewletId === ViewletModuleId.ExtensionView && state.previewUri !== uri)) {
      const result = await replacePreview(state, uri, previewViewletId)
      const activityBarCommands = await renderPreviewActivityBarCommands(state, result.newState)
      return {
        newState: result.newState,
        commands: [...result.commands, ...activityBarCommands],
      }
    }
    if (previewViewletId === ViewletModuleId.Preview) {
      await Command.execute('Preview.setUri', uri)
    }
    return {
      newState: {
        ...state,
        previewUri: uri,
        previewViewletId,
      },
      commands: [],
    }
  }
  const partialNewState = {
    ...state,
    previewUri: uri,
    previewViewletId,
    ...(previewVisible ? { previewVisible: false } : {}),
  }
  ViewletStates.setState(uid, partialNewState)
  // @ts-ignore
  const result = await show(partialNewState, LayoutModules.Preview)
  const activityBarCommands = await renderPreviewActivityBarCommands(state, result.newState)
  return {
    newState: result.newState,
    commands: [...result.commands, ...activityBarCommands],
  }
}

export const hidePreview = async (state: LayoutState) => {
  if (state.browserFullWidth) {
    const restored = await BrowserFullWidth.leave(state)
    const result = await hidePreview(restored.newState)
    return { newState: result.newState, commands: [...restored.commands, ...result.commands] }
  }
  const result = await hide(state, LayoutModules.Preview)
  const newState = {
    ...result.newState,
    previewWidthBeforeClose: state.previewWidth,
  }
  const activityBarCommands = await renderPreviewActivityBarCommands(state, newState)
  return {
    newState,
    commands: [...result.commands, ...activityBarCommands],
  }
}

export const togglePreview = (state: LayoutState, uri: string = state.previewUri) => {
  if (state.previewVisible) {
    return hidePreview(state)
  }
  return showPreview(state, uri)
}

const replaceSecondaryPreview = async (state: LayoutState, uri: string): Promise<LayoutStateResult> => {
  await SaveState.saveViewletStateWithStorageId(state.secondaryPreviewId, state.secondaryPreviewViewletId)
  const commands = Viewlet.disposeFunctional(state.secondaryPreviewId)
  if (state.secondaryPreviewActionsUid !== -1) {
    commands.push(...Viewlet.disposeFunctional(state.secondaryPreviewActionsUid))
  }
  const childUid = Id.create()
  const newState = {
    ...state,
    secondaryPreviewActionsEventListeners: [],
    secondaryPreviewActionsUid: -1,
    secondaryPreviewId: childUid,
    secondaryPreviewUri: uri,
    secondaryPreviewViewletId: uri ? ViewletModuleId.ExtensionView : ViewletModuleId.Noop,
  }
  ViewletStates.setState(state.uid, newState)
  const viewlet: any = {
    disposed: false,
    getModule: ViewletModule.load,
    args: [],
    id: ViewletModuleId.ExtensionView,
    type: 0,
    uri,
    show: false,
    focus: false,
    x: state.secondaryPreviewLeft,
    y: state.secondaryPreviewTop,
    width: state.secondaryPreviewWidth,
    height: state.secondaryPreviewHeight,
    parentUid: state.uid,
    uid: childUid,
  }
  const loadCommands = await ViewletManager.load(viewlet, false, true, undefined)
  commands.push(...loadCommands)
  addPreviewBoundsCommand(commands, childUid, state, LayoutModules.SecondaryPreview)
  return {
    newState: {
      ...newState,
      ...ViewletStates.getState(state.uid),
    },
    commands,
  }
}

export const showSecondaryPreview = async (initialState: LayoutState, uri: string = initialState.secondaryPreviewUri): Promise<LayoutStateResult> => {
  const state =
    !initialState.secondaryPreviewVisible && initialState.previewVisible
      ? {
          ...initialState,
          previewHeight:
            initialState.previewOrientation === PreviewOrientation.Vertical ? getTwoPreviewAreasHeight(initialState) : initialState.previewHeight,
          previewWidth: getTwoPreviewAreasWidth(initialState),
          secondaryPreviewWidth: getTwoPreviewAreasWidth(initialState),
        }
      : initialState
  if (state.secondaryPreviewVisible && state.secondaryPreviewId !== -1) {
    if (state.secondaryPreviewUri !== uri) {
      const result = await replaceSecondaryPreview(state, uri)
      const activityBarCommands = await renderPreviewActivityBarCommands(state, result.newState)
      return {
        newState: result.newState,
        commands: [...result.commands, ...activityBarCommands],
      }
    }
    return {
      newState: state,
      commands: [],
    }
  }
  const partialNewState = {
    ...state,
    secondaryPreviewUri: uri,
    secondaryPreviewViewletId: ViewletModuleId.ExtensionView,
    ...(state.secondaryPreviewVisible ? { secondaryPreviewVisible: false } : {}),
  }
  ViewletStates.setState(state.uid, partialNewState)
  const result = await show(partialNewState, LayoutModules.SecondaryPreview, undefined)
  const activityBarCommands = await renderPreviewActivityBarCommands(state, result.newState)
  return {
    newState: result.newState,
    commands: [...result.commands, ...activityBarCommands],
  }
}

export const hideSecondaryPreview = async (state: LayoutState): Promise<LayoutStateResult> => {
  if (state.browserFullWidth) {
    const restored = await BrowserFullWidth.leave(state)
    const result = await hideSecondaryPreview(restored.newState)
    return { newState: result.newState, commands: [...restored.commands, ...result.commands] }
  }
  const result = await hide(state, LayoutModules.SecondaryPreview)
  const activityBarCommands = await renderPreviewActivityBarCommands(state, result.newState)
  return {
    newState: result.newState,
    commands: [...result.commands, ...activityBarCommands],
  }
}

export const toggleSecondaryPreview = (state: LayoutState, uri: string = state.secondaryPreviewUri) => {
  if (state.secondaryPreviewVisible) {
    return hideSecondaryPreview(state)
  }
  return showSecondaryPreview(state, uri)
}

export const togglePreviewOrientation = async (state: LayoutState): Promise<LayoutStateResult> => {
  const previewOrientation: LayoutState['previewOrientation'] =
    state.previewOrientation === PreviewOrientation.Vertical ? PreviewOrientation.Horizontal : PreviewOrientation.Vertical
  const previewTop = state.titleBarVisible ? state.titleBarHeight : 0
  const previewHeight = previewOrientation === PreviewOrientation.Vertical ? Math.max(0, state.windowHeight - previewTop) / 2 : state.previewHeight
  const newState = getPoints(
    {
      ...state,
      previewHeight,
      previewOrientation,
    },
    state.sideBarLocation,
  )
  const commands = await getResizeCommands(state, newState)
  return {
    newState,
    commands,
  }
}

export const showTitleBar = (state: LayoutState) => {
  if (state.fullScreen) {
    return {
      newState: state,
      commands: [],
    }
  }
  // @ts-ignore
  return show(state, LayoutModules.TitleBar)
}

export const hideTitleBar = (state: LayoutState) => {
  return hide(state, LayoutModules.TitleBar)
}

export const toggleTitleBar = (state: LayoutState) => {
  if (state.fullScreen) {
    return {
      newState: state,
      commands: [],
    }
  }
  // @ts-ignore
  return toggle(state, LayoutModules.TitleBar)
}

export const handleFullScreenChange = async (state: LayoutState, fullScreen: boolean): Promise<LayoutStateResult> => {
  if (state.fullScreen === fullScreen) {
    return {
      newState: state,
      commands: [],
    }
  }
  if (fullScreen) {
    const titleBarVisibleBeforeFullScreen = !state.titleBarNative && state.titleBarVisible
    const newState = {
      ...state,
      fullScreen: true,
      titleBarVisibleBeforeFullScreen,
    }
    if (!titleBarVisibleBeforeFullScreen) {
      return {
        newState,
        commands: [],
      }
    }
    return hideTitleBar(newState)
  }
  const newState = {
    ...state,
    fullScreen: false,
    titleBarVisibleBeforeFullScreen: false,
  }
  if (!state.titleBarVisibleBeforeFullScreen) {
    return {
      newState,
      commands: [],
    }
  }
  return showTitleBar(newState)
}

export const setActionsDom = (state: LayoutState, actionsDom: readonly unknown[], childUid: number, eventListeners?: readonly unknown[]) => {
  const secondary = state.secondaryPreviewId === childUid
  if (state.previewId !== childUid && !secondary) {
    return {
      commands: [],
      handled: true,
      renderParent: false,
      statePatch: {},
    }
  }
  const actionsUid = secondary ? state.secondaryPreviewActionsUid : state.previewActionsUid
  const currentEventListeners = secondary ? state.secondaryPreviewActionsEventListeners : state.previewActionsEventListeners
  const nextEventListeners = eventListeners ?? currentEventListeners
  const actionsEventListenersKey = secondary ? 'secondaryPreviewActionsEventListeners' : 'previewActionsEventListeners'
  const actionsUidKey = secondary ? 'secondaryPreviewActionsUid' : 'previewActionsUid'
  const viewletId = secondary ? state.secondaryPreviewViewletId : state.previewViewletId
  if (actionsUid !== -1) {
    // The listeners stored in state were registered when this actions root was created
    // (every root gets a fresh uid), so only re-register when they actually changed.
    const listenersChanged = !AreEventListenersEqual.areEventListenersEqual(currentEventListeners, nextEventListeners)
    const commands: any[] = []
    if (listenersChanged) {
      commands.push(EventListenerSets.getSetCommand(actionsUid, nextEventListeners))
    }
    commands.push(['Viewlet.setDom2', actionsUid, actionsDom])
    return {
      commands,
      handled: true,
      renderParent: false,
      statePatch: listenersChanged
        ? {
            [actionsEventListenersKey]: nextEventListeners,
          }
        : {},
    }
  }
  if (actionsDom.length === 0) {
    return {
      commands: [],
      handled: true,
      renderParent: false,
      statePatch: {
        [actionsEventListenersKey]: nextEventListeners,
      },
    }
  }
  const newActionsUid = Id.create()
  const commands: any[] = [['Viewlet.createFunctionalRoot', viewletId, newActionsUid, true]]
  if (nextEventListeners.length > 0) {
    commands.push(EventListenerSets.getSetCommand(newActionsUid, nextEventListeners))
  }
  commands.push(['Viewlet.setDom2', newActionsUid, actionsDom], ['Viewlet.setUid', newActionsUid, childUid])
  return {
    commands,
    handled: true,
    renderParent: true,
    statePatch: {
      [actionsEventListenersKey]: nextEventListeners,
      [actionsUidKey]: newActionsUid,
    },
  }
}

export const createViewlet = async (
  state: LayoutState,
  viewletModuleId: string,
  editorUid: number,
  tabId: number,
  bounds: any,
  uri: string,
  args: readonly any[] = [],
) => {
  // Editors with actions render them into a separate root, which the main area
  // references in the editor group header, like side bar and panel views.
  const actionsUid = (await hasEditorActions(viewletModuleId)) ? Id.create() : undefined
  const commands = await ViewletManager.load(
    {
      getModule: ViewletModule.load,
      id: viewletModuleId,
      type: 0,
      // @ts-ignore
      uri: uri,
      uid: editorUid,
      ...(actionsUid !== undefined && {
        actionsUid,
        ownsActionsRoot: true,
      }),
      deferLoadContentLater: args[0]?.deferLoadContentLater === true,
      show: false,
      focus: false,
      setBounds: false,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      parentUid: -1,
      append: false,
      args: viewletModuleId === ViewletModuleId.ExtensionView ? [{ ...args[0], editorTab: true }, ...args.slice(1)] : args,
      applicationId: state.applicationId,
    },
    false,
    true,
  )
  if (actionsUid !== undefined && Array.isArray(commands)) {
    addActionsRootCommands(commands, viewletModuleId, editorUid, actionsUid)
  }
  return {
    newState: state,
    commands: commands,
  }
}

const hasEditorActions = async (viewletModuleId: string): Promise<boolean> => {
  try {
    const module = await ViewletModule.load(viewletModuleId)
    return Boolean(module?.hasEditorActions)
  } catch {
    // ViewletManager.load reports modules that fail to load.
    return false
  }
}

export const renderMainAreaPending = async (state: LayoutState, uid: number) => {
  await RenderMainAreaPending.renderMainAreaPending(uid)
  return {
    newState: state,
    commands: [],
  }
}

const addActionsRootCommands = (commands: any[], viewletModuleId: string, childUid: number, actionsUid: number): void => {
  const actionsDomIndex = commands.findIndex(
    (command) => (command[0] === 'Viewlet.send' && command[2] === 'setActionsDom') || (command[0] === 'Viewlet.setDom2' && command[1] === actionsUid),
  )
  const actionsDomCommand = commands[actionsDomIndex]
  const reportedActionsDom = actionsDomIndex === -1 ? [] : actionsDomCommand[0] === 'Viewlet.setDom2' ? actionsDomCommand[2] : actionsDomCommand[3]
  // Views without actions may report null.
  const actionsDom = Array.isArray(reportedActionsDom) ? reportedActionsDom : []
  const renderedActionsDom = actionsDom.length === 0 ? GetActionsVirtualDom.getActionsVirtualDom([]) : actionsDom
  if (actionsDomIndex !== -1) {
    commands.splice(actionsDomIndex, 1)
  }
  const eventsCommand = commands.find((command) => command[0] === 'Viewlet.setEventListenerSet' && command[1] === childUid)
  commands.push(['Viewlet.createFunctionalRoot', viewletModuleId, actionsUid, true])
  if (eventsCommand) {
    commands.push(['Viewlet.setEventListenerSet', actionsUid, eventsCommand[2]])
  }
  commands.push(['Viewlet.setDom2', actionsUid, renderedActionsDom], ['Viewlet.setUid', actionsUid, childUid])
}

export const createPanelViewlet = async (
  state: LayoutState,
  viewletModuleId: string,
  editorUid: number,
  tabId: number,
  actionsUid: number,
  bounds: any,
  uri: string,
  focus = false,
) => {
  const commands = await ViewletManager.load(
    {
      getModule: ViewletModule.load,
      id: viewletModuleId,
      type: 0,
      // @ts-ignore
      uri,
      uid: editorUid,
      actionsUid,
      // The panel worker replaces this view by disposing the viewlet, which must also dispose its actions root.
      ownsActionsRoot: true,
      show: false,
      focus,
      setBounds: false,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      parentUid: -1,
      append: false,
      args: [],
      applicationId: state.applicationId,
    },
    focus,
    true,
  )
  addActionsRootCommands(commands, viewletModuleId, editorUid, actionsUid)
  return {
    // Clicking a panel tab switches the view inside the panel worker, so this is where the layout learns about it.
    newState: {
      ...state,
      panelView: viewletModuleId,
    },
    commands,
  }
}

const getSideBarChildModuleId = (moduleId: string): string => {
  if (moduleId in ViewletModuleMap.map || !moduleId.includes('.')) {
    return moduleId
  }
  return ViewletModuleId.ExtensionView
}

const defaultSideBarViewInfo = {
  extensionId: '',
  showHeader: true,
}

export const getSideBarViewInfo = async (state: LayoutState, moduleId: string) => {
  if (getSideBarChildModuleId(moduleId) !== ViewletModuleId.ExtensionView) {
    return defaultSideBarViewInfo
  }
  const view = await GetExtensionViews.getExtensionView(moduleId, state.applicationId)
  return {
    extensionId: view?.extensionId || '',
    showHeader: view?.showSideBarHeader !== false,
  }
}

export const getSideBarViewTitle = (state: LayoutState, childUid: number): string => {
  const title = ViewletStates.getByUid(childUid)?.state?.title
  return typeof title === 'string' ? title : ''
}

// A restored view loads in the background and must not take the focus from what the user works in meanwhile.
const restoredExtensionViewArgs: readonly unknown[] = [{ preserveFocus: true }]

const getRestoredSideBarView = (state: LayoutState, module: LayoutModules.LayoutModule): string => {
  if (module === LayoutModules.SideBar) {
    return state.sideBarView
  }
  if (module === LayoutModules.SecondarySideBar) {
    return state.secondarySideBarView
  }
  return ''
}

// Creates a view inside a side bar that is rendered by the panel worker. The side bar
// references the view and its actions root; the worker disposes views it replaces.
export const createSideBarViewlet = async (
  state: LayoutState,
  moduleId: string,
  childUid: number,
  actionsUid: number,
  bounds: any,
  focus = false,
  args: readonly unknown[] = [],
  restore = true,
  parentUid = -1,
) => {
  const childModuleId = getSideBarChildModuleId(moduleId)
  const isRestored = RestoredSideBarViews.take(parentUid, moduleId)
  const commands = await ViewletManager.load(
    {
      getModule: ViewletModule.load,
      id: childModuleId,
      type: 0,
      // @ts-ignore
      uri: moduleId,
      uid: childUid,
      actionsUid,
      // Superseded or replaced views dispose through the viewlet, which must also dispose its actions root.
      ownsActionsRoot: true,
      show: false,
      focus,
      setBounds: false,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      parentUid,
      append: false,
      args: isRestored && childModuleId === ViewletModuleId.ExtensionView ? restoredExtensionViewArgs : args,
      applicationId: state.applicationId,
    },
    focus,
    restore,
    restore ? undefined : { restore: false },
  )
  addActionsRootCommands(commands, moduleId, childUid, actionsUid)
  return {
    newState: state,
    commands,
  }
}

export const attachViewlet = async (state: LayoutState, parentUid: number, uid: number) => {
  const commands = ['Viewlet.append', parentUid, uid]
  return {
    newState: state,
    commands: commands,
  }
}

export const showMain = (state: LayoutState) => {
  // @ts-ignore
  return show(state, LayoutModules.Main)
}

export const hideMain = (state: LayoutState) => {
  return {
    newState: state,
    commands: [],
  }
}

export const toggleMain = (state: LayoutState) => {
  return {
    newState: state,
    commands: [],
  }
}

const loadIfVisible = async (
  state: LayoutState,
  module: LayoutModules.LayoutModule,
): Promise<{
  newState: LayoutState
  commands: any[]
}> => {
  try {
    const { kVisible, kTop, kLeft, kWidth, kHeight, moduleId, kId, kReady } = module
    const viewletModuleId = isPreviewModule(module) ? getPreviewStorageId(state, module) : moduleId
    const uri = isPreviewModule(module) ? getPreviewUri(state, module) : ''
    const visible = state[kVisible]
    const x = state[kLeft]
    const y = state[kTop]
    const width = state[kWidth]
    const height = state[kHeight]
    let commands: any[] = []
    let childUid = -1
    if (visible) {
      childUid = Id.create()
      const restore = state.restore !== false
      const restoreState = restore ? undefined : { restore: false }
      const restoredSideBarView = getRestoredSideBarView(state, module)
      if (restoredSideBarView) {
        RestoredSideBarViews.add(childUid, restoredSideBarView)
      }
      commands = await ViewletManager.load(
        {
          args: viewletModuleId === ViewletModuleId.ExtensionView ? restoredExtensionViewArgs : undefined,
          getModule: ViewletModule.load,
          id: viewletModuleId,
          type: 0,
          // @ts-ignore
          uri,
          show: false,
          focus: false,
          x,
          y,
          width,
          height,
          uid: childUid,
          parentUid: state.uid,
          applicationId: state.applicationId,
          // render: false,
        },
        false,
        restore,
        restoreState,
      )
    }
    const latestState = ViewletStates.getState(state.uid)
    if (visible && !isEqual(state, latestState, kTop, kLeft, kWidth, kHeight)) {
      const resizeCommands = await Viewlet.resize(childUid, {
        x: latestState[kLeft],
        y: latestState[kTop],
        width: latestState[kWidth],
        height: latestState[kHeight],
      })
      commands.push(...resizeCommands)
    }
    if (visible) {
      addPreviewBoundsCommand(commands, childUid, latestState, module)
    }
    const orderedCommands = reorderCommands(commands)
    return {
      newState: {
        ...latestState,
        [kId]: childUid,
        [kReady]: true,
        [kVisible]: visible,
        mainVisible: true,
        workbenchVisible: true,
      },
      commands: orderedCommands,
    }
  } catch (error) {
    throw new VError(error, `Failed to load ${module.moduleId}`)
  }
}

export const loadMainIfVisible = (state: LayoutState) => {
  return loadIfVisible(state, LayoutModules.Main)
}

export const loadSideBarIfVisible = async (state: LayoutState) => {
  const updated = await loadIfVisible(state, LayoutModules.SideBar)
  return {
    ...updated,
  }
}

export const loadSecondarySideBarIfVisible = async (state: LayoutState) => {
  const updated = await loadIfVisible(state, LayoutModules.SecondarySideBar)
  return {
    ...updated,
  }
}

export const loadPanelIfVisible = (state: LayoutState) => {
  return loadIfVisible(state, LayoutModules.Panel)
}

export const loadActivityBarIfVisible = async (state: LayoutState) => {
  const updated = await loadIfVisible(state, LayoutModules.ActivityBar)
  if (state.aiNativeLayout && updated.newState.activityBarId !== -1) {
    const commands = await setActivityBarAiNativeLayout(updated.newState.activityBarId, true)
    return {
      ...updated,
      commands: [...updated.commands, ...commands],
    }
  }
  return {
    ...updated,
  }
}

export const loadStatusBarIfVisible = (state: LayoutState) => {
  return loadIfVisible(state, LayoutModules.StatusBar)
}

export const loadTitleBarIfVisible = async (state: LayoutState) => {
  await BrowserFullWidth.configureGesture()
  const updated = await loadIfVisible(state, LayoutModules.TitleBar)
  return {
    ...updated,
    titleBarVisible: true,
  }
}

export const loadPreviewIfVisible = (state: LayoutState) => {
  return loadIfVisible(state, LayoutModules.Preview)
}

export const loadSecondaryPreviewIfVisible = (state: LayoutState) => {
  return loadIfVisible(state, LayoutModules.SecondaryPreview)
}

export const handleSashPointerDown = (state: LayoutState, sashId: string) => {
  const newState = {
    ...state,
    [LayoutKeys.SashId]: sashId,
  }
  const commands = []
  return {
    newState,
    commands,
  }
}

export const handleSashSideBarPointerDown = (state: LayoutState) => {
  return handleSashPointerDown(state, SashType.SideBar)
}

export const handleSashSecondarySideBarPointerDown = (state: LayoutState) => {
  return handleSashPointerDown(state, SashType.SecondarySideBar)
}

export const handleSashPanelPointerDown = (state: LayoutState) => {
  return handleSashPointerDown(state, SashType.Panel)
}

export const handleSashPreviewPointerDown = (state: LayoutState) => {
  return handleSashPointerDown(state, SashType.Preview)
}

export const handleSashSecondaryPreviewPointerDown = (state: LayoutState) => {
  return handleSashPointerDown(state, SashType.SecondaryPreview)
}

export const handleContextMenu = (state: LayoutState) => {
  return state
}

export const handleSashPointerUp = (state: LayoutState, sashId: string) => {
  const newState = {
    ...state,
    [LayoutKeys.SashId]: '',
  }
  const commands = []
  return {
    newState,
    commands,
  }
}

// handleSashPointerMove sends the activity bar commands for side bar visibility changes. Calling
// renderSideBarActivityBarCommands here would commit the activity bar render without returning its commands.
const hideSideBarForSashDrag = async (state: LayoutState) => {
  const focusResult = await leaveSideBarFocusMode(state)
  const { newState, commands } = await hide(focusResult.newState, LayoutModules.SideBar)
  return {
    commands: [...focusResult.commands, ...commands],
    newState: {
      ...newState,
      sideBarVisible: false,
    },
  }
}

const getNewStatePointerMoveSideBar = async (state: LayoutState, x: number, y: number): Promise<{ newState: LayoutState; commands: any[] }> => {
  const { activityBarWidth, previewWidth, secondaryPreviewWidth, sideBarLocation, sideBarMinWidth, windowWidth } = state
  const previewAreasWidth = previewWidth + secondaryPreviewWidth
  const newSideBarWidth = sideBarLocation === SideBarLocationType.Left ? x - activityBarWidth : windowWidth - activityBarWidth - x - previewAreasWidth
  const availableWidth = Math.max(0, windowWidth - previewAreasWidth)
  const sideBarMaxWidthForMain = Math.max(0, availableWidth - activityBarWidth - mainMinWidth)
  const constrainedSideBarWidth = Math.min(newSideBarWidth, sideBarMaxWidthForMain)
  if (constrainedSideBarWidth <= sideBarMinWidth / 2) {
    return hideSideBarForSashDrag(state)
  }
  if (constrainedSideBarWidth <= sideBarMinWidth) {
    const adjustedSideBarMinWidth = Math.min(sideBarMinWidth, sideBarMaxWidthForMain)
    return {
      commands: [],
      newState: getPoints(
        {
          ...state,
          sideBarWidth: adjustedSideBarMinWidth,
          sideBarVisible: true,
        },
        sideBarLocation,
      ),
    }
  }
  return {
    newState: getPoints(
      {
        ...state,
        sideBarVisible: true,
        sideBarWidth: constrainedSideBarWidth,
      },
      sideBarLocation,
    ),
    commands: [],
  }
}

const getNewStatePointerMoveSecondarySideBar = async (state: LayoutState, x: number): Promise<{ newState: LayoutState; commands: any[] }> => {
  const { sideBarLocation, secondarySideBarMinWidth, sideBarLeft, sideBarWidth, windowWidth, previewVisible, previewLeft } = state
  const secondarySideBarRight = previewVisible ? previewLeft : state.secondaryPreviewVisible ? state.secondaryPreviewLeft : windowWidth
  const mainLeft = sideBarLocation === SideBarLocationType.Left ? sideBarLeft + sideBarWidth : 0
  const maxSecondarySideBarWidth = Math.max(0, secondarySideBarRight - mainLeft - mainMinWidth)
  const newSecondarySideBarWidth = sideBarLocation === SideBarLocationType.Left ? secondarySideBarRight - x : x - mainLeft
  const constrainedSecondarySideBarWidth = Math.min(newSecondarySideBarWidth, maxSecondarySideBarWidth)

  if (constrainedSecondarySideBarWidth <= secondarySideBarMinWidth / 2) {
    return hideSecondarySideBar(state)
  }

  if (constrainedSecondarySideBarWidth <= secondarySideBarMinWidth) {
    const adjustedSecondarySideBarMinWidth = Math.min(secondarySideBarMinWidth, maxSecondarySideBarWidth)
    return {
      commands: [],
      newState: getPoints({
        ...state,
        secondarySideBarWidth: adjustedSecondarySideBarMinWidth,
        secondarySideBarVisible: true,
      }),
    }
  }

  return {
    newState: getPoints({
      ...state,
      secondarySideBarVisible: true,
      secondarySideBarWidth: constrainedSecondarySideBarWidth,
    }),
    commands: [],
  }
}

const getNewStatePointerMoveActivityBar = async (state: LayoutState, x: number, y: number): Promise<{ newState: LayoutState; commands: any[] }> => {
  const windowWidth = state[LayoutKeys.WindowWidth]
  const previewMinWidth = 200 // TODO: make configurable
  const newPreviewWidth = windowWidth - x

  if (newPreviewWidth < previewMinWidth / 2) {
    return {
      commands: [],

      newState: {
        ...state,
        previewVisible: false,
        previewWidth: 0,
        previewLeft: windowWidth,
        mainWidth: windowWidth - 48,
      },
    }
  } else if (newPreviewWidth < previewMinWidth) {
    return {
      commands: [],
      newState: {
        ...state,
        previewVisible: true,
        previewWidth: previewMinWidth,
        previewLeft: x,
        mainWidth: x - 48,
      },
    }
  } else {
    return {
      newState: {
        ...state,
        previewVisible: true,
        previewLeft: x,
        previewWidth: newPreviewWidth,
        mainWidth: Math.max(mainMinWidth, x - 48),
      },
      commands: [],
    }
  }
}

const getNewStatePointerMovePanel = async (state: LayoutState, x: number, y: number): Promise<{ newState: LayoutState; commands: any[] }> => {
  const windowHeight = state[LayoutKeys.WindowHeight]
  const statusBarHeight = state[LayoutKeys.StatusBarHeight]
  const panelMinHeight = state[LayoutKeys.PanelMinHeight]
  const newPanelHeight = windowHeight - statusBarHeight - y
  if (newPanelHeight < panelMinHeight / 2) {
    return {
      newState: getPoints(
        {
          ...state,
          panelVisible: false,
        },
        state.sideBarLocation,
      ),
      commands: [],
    }
  } else if (newPanelHeight <= panelMinHeight) {
    return {
      newState: getPoints(
        {
          ...state,
          panelVisible: true,
          panelHeight: panelMinHeight,
        },
        state.sideBarLocation,
      ),
      commands: [],
    }
  } else {
    return {
      newState: getPoints(
        {
          ...state,
          panelVisible: true,
          panelHeight: newPanelHeight,
        },
        state.sideBarLocation,
      ),
      commands: [],
    }
  }
}

const getNewStatePointerMovePreview = async (state: LayoutState, x: number): Promise<{ newState: LayoutState; commands: any[] }> => {
  const previewsAreVertical = state.previewOrientation === PreviewOrientation.Vertical && state.secondaryPreviewVisible
  const previewRight = previewsAreVertical ? state.windowWidth : state.secondaryPreviewVisible ? state.secondaryPreviewLeft : state.windowWidth
  const previewWidth = Math.max(state.previewMinWidth, previewRight - x)
  return {
    newState: getPoints(
      {
        ...state,
        previewWidth,
        ...(previewsAreVertical ? { secondaryPreviewWidth: previewWidth } : {}),
      },
      state.sideBarLocation,
    ),
    commands: [],
  }
}

const getNewStatePointerMoveSecondaryPreview = async (
  state: LayoutState,
  x: number,
  y: number,
): Promise<{ newState: LayoutState; commands: any[] }> => {
  if (state.secondaryPreviewPlacement === 'bottomLeft') {
    return { newState: getPoints({ ...state, secondaryPreviewHeight: state.windowHeight - y }), commands: [] }
  }
  if (state.previewOrientation === PreviewOrientation.Vertical && state.previewVisible) {
    const previewHeight = y - state.previewTop
    return {
      newState: getPoints(
        {
          ...state,
          previewHeight,
        },
        state.sideBarLocation,
      ),
      commands: [],
    }
  }
  const secondaryPreviewWidth = Math.max(state.secondaryPreviewMinWidth, state.windowWidth - x)
  return {
    newState: getPoints(
      {
        ...state,
        secondaryPreviewWidth,
      },
      state.sideBarLocation,
    ),
    commands: [],
  }
}

const getNewStatePointerMove = async (
  sashId: string,
  state: LayoutState,
  x: number,
  y: number,
): Promise<{ newState: LayoutState; commands: any[] }> => {
  switch (sashId) {
    case SashType.SideBar:
      return getNewStatePointerMoveSideBar(state, x, y)
    case SashType.SecondarySideBar:
      return getNewStatePointerMoveSecondarySideBar(state, x)
    case SashType.Panel:
      return getNewStatePointerMovePanel(state, x, y)
    case SashType.Preview:
      return getNewStatePointerMovePreview(state, x)
    case SashType.SecondaryPreview:
      return getNewStatePointerMoveSecondaryPreview(state, x, y)
    case SashType.ActivityBar:
      return getNewStatePointerMoveActivityBar(state, x, y)
    default:
      return {
        newState: state,
        commands: [],
      }
  }
}

const isEqual = (oldState: LayoutState, newState: LayoutState, kTop: string, kLeft: string, kWidth: string, kHeight: string) => {
  return (
    oldState[kTop] === newState[kTop] &&
    oldState[kLeft] === newState[kLeft] &&
    oldState[kWidth] === newState[kWidth] &&
    oldState[kHeight] === newState[kHeight]
  )
}

export const getResizeCommands = async (oldState: LayoutState, newState: LayoutState) => {
  if (newState.browserFullWidth) {
    return BrowserFullWidth.resize(newState)
  }
  const modules = [
    LayoutModules.Main,
    LayoutModules.ActivityBar,
    LayoutModules.SideBar,
    LayoutModules.SecondarySideBar,
    LayoutModules.TitleBar,
    LayoutModules.StatusBar,
    LayoutModules.Panel,
    LayoutModules.Preview,
    LayoutModules.SecondaryPreview,
  ]
  const individualCommands = await Promise.all(
    modules.map(async (module) => {
      const { kTop, kLeft, kWidth, kHeight, moduleId } = module
      const instanceId = isPreviewModule(module) ? getPreviewInstanceId(newState, module) : moduleId
      const instance = ViewletStates.getInstance(instanceId, newState.applicationId)
      if (!instance) {
        return []
      }
      const instanceUid = instance.state.uid
      const activityBarWasCreated = module === LayoutModules.ActivityBar && oldState.activityBarId !== newState.activityBarId
      const activityBarCommands = activityBarWasCreated && newState.aiNativeLayout ? await setActivityBarAiNativeLayout(instanceUid, true) : []
      const expandedBrowserUid = oldState.browserFullWidth?.browserUid
      const containsExpandedBrowser =
        expandedBrowserUid !== undefined &&
        (instanceUid === expandedBrowserUid ||
          (module === LayoutModules.Main && expandedBrowserUid !== oldState.previewId && expandedBrowserUid !== oldState.secondaryPreviewId))
      if (!containsExpandedBrowser && isEqual(oldState, newState, kTop, kLeft, kWidth, kHeight)) {
        return activityBarCommands
      }
      const newTop = newState[kTop]
      const newLeft = newState[kLeft]
      const newWidth = newState[kWidth]
      const newHeight = newState[kHeight]
      Assert.number(newTop)
      Assert.number(newLeft)
      Assert.number(newWidth)
      Assert.number(newHeight)
      let resizeCommands = await Viewlet.resize(instanceUid, {
        x: newLeft,
        y: newTop,
        width: newWidth,
        height: newHeight,
      })
      if (resizeCommands.length === 1 && resizeCommands[0][0] === 'Viewlet.setBounds' && resizeCommands[0][1] === newState.mainId) {
        return []
      }
      addPreviewBoundsCommand(resizeCommands, instanceUid, newState, module)
      return [...activityBarCommands, ...resizeCommands]
    }),
  )
  const commands = [...individualCommands.flat(1), ...(await AiNativeLayout.resizeSettings(newState))]
  return commands
}

const getPanelLayoutChangeCommands = async (newState: LayoutState) => {
  const instance = ViewletStates.getInstance(LayoutModules.Panel.moduleId, newState.applicationId)
  if (!instance) {
    return []
  }
  const panelUid = instance.state.uid
  await PanelWorker.invoke('Panel.handlePanelLayoutChanged', panelUid, {
    maximized: newState.panelMaximized,
  })
  const diffResult = await PanelWorker.invoke('Panel.diff2', panelUid)
  if (diffResult.length === 0) {
    return []
  }
  const commands = await PanelWorker.invoke('Panel.render2', panelUid, diffResult)
  return commands
}

const getFocusChangeCommands = (isFocused: boolean, excludedModules: readonly unknown[] = []) => {
  const modules = [
    LayoutModules.Main,
    LayoutModules.ActivityBar,
    LayoutModules.SideBar,
    LayoutModules.SecondarySideBar,
    LayoutModules.TitleBar,
    LayoutModules.StatusBar,
    LayoutModules.Panel,
  ].filter((module) => !excludedModules.includes(module))
  const commands = []
  for (const module of modules) {
    const { moduleId } = module
    const focusChangeCommands = Viewlet.handleFocusChange(moduleId, isFocused)
    // @ts-ignore
    commands.push(...focusChangeCommands)
  }
  return commands
}

const showAsync = async (uid, points, module, viewletUid) => {
  try {
    Assert.number(uid)
    const { moduleId: defaultModuleId, kTop, kLeft, kWidth, kHeight } = module
    const moduleId = isPreviewModule(module) ? getPreviewStorageId(points, module) : defaultModuleId
    const uri = isPreviewModule(module) ? getPreviewUri(points, module) : ''
    const commands = await ViewletManager.load(
      {
        getModule: ViewletModule.load,
        id: moduleId,
        // @ts-ignore
        uid: viewletUid,
        type: 0,
        uri,
        show: false,
        focus: false,
        x: points[kLeft],
        y: points[kTop],
        width: points[kWidth],
        height: points[kHeight],
      },
      false,
      true,
    )
    if (commands) {
      addPreviewBoundsCommand(commands, viewletUid, points, module)
      commands.push(['Viewlet.append', uid, viewletUid])
    }
    await RendererProcess.invoke('Viewlet.sendMultiple', commands)
    // TODO
    // 2. load module
    // 3. if module is still visible, replace placeholder with actual viewlet
    // 4. else do nothing
  } catch (error) {
    throw new VError(error, `Failed to show ${module.moduleId}`)
  }
}

const showPlaceholder = (uid, points, module) => {
  Assert.number(uid)
  const { moduleId: defaultModuleId, kTop, kLeft, kWidth, kHeight } = module
  const moduleId = isPreviewModule(module) ? getPreviewStorageId(points, module) : defaultModuleId
  return [
    'Viewlet.createPlaceholder',
    /* id */ moduleId,
    /* parentId */ uid,
    /* top */ points[kTop],
    /* left */ points[kLeft],
    /* width */ points[kWidth],
    /* height */ points[kHeight],
  ]
}

export const handleSashPointerMove = async (state: LayoutState, x: number, y: number) => {
  const { sashId } = state
  let newState = state
  const updated = await getNewStatePointerMove(sashId, state, x, y)
  newState = updated.newState
  // TODO resize commands, resize viewlets recursively
  const allCommands = await getResizeCommands(state, newState)
  const uid = state.uid
  const modules = [LayoutModules.Panel, LayoutModules.SideBar, LayoutModules.SecondarySideBar, LayoutModules.Preview, LayoutModules.SecondaryPreview]
  for (const module of modules) {
    const { kVisible, moduleId } = module
    if (state[kVisible] !== newState[kVisible]) {
      if (newState[kVisible]) {
        if (module === LayoutModules.Panel) {
          const shown = await show(
            {
              ...state,
              panelHeight: newState.panelHeight,
            },
            module,
            undefined,
          )
          newState = shown.newState
          allCommands.push(...shown.commands)
          continue
        }
        const viewletUid = Id.create()
        showAsync(uid, newState, module, viewletUid) // TODO avoid side effect
        const commands = showPlaceholder(uid, newState, module)
        // @ts-ignore
        allCommands.push(commands)
        if (module === LayoutModules.Preview) {
          newState = {
            ...newState,
            previewId: viewletUid,
            previewVisible: true,
            previewSashVisible: true,
          }
        } else if (module === LayoutModules.SecondaryPreview) {
          newState = {
            ...newState,
            secondaryPreviewId: viewletUid,
            secondaryPreviewVisible: true,
            secondaryPreviewSashVisible: true,
          }
        }
      } else {
        const instanceId = isPreviewModule(module) ? getPreviewInstanceId(state, module) : moduleId
        const storageId = isPreviewModule(module) ? getPreviewStorageId(state, module) : moduleId
        if (isPreviewModule(module)) {
          await SaveState.saveViewletStateWithStorageId(instanceId, storageId)
        } else {
          await SaveState.saveViewletState(instanceId)
        }
        const commands = Viewlet.disposeFunctional(instanceId)
        // @ts-ignore
        allCommands.push(...commands)
        if (module === LayoutModules.Preview) {
          newState = {
            ...newState,
            previewId: -1,
            previewVisible: false,
            previewSashVisible: false,
          }
        } else if (module === LayoutModules.SecondaryPreview) {
          newState = {
            ...newState,
            secondaryPreviewId: -1,
            secondaryPreviewVisible: false,
            secondaryPreviewSashVisible: false,
          }
        }
      }
    }
  }
  const { activityBarId, sideBarView, sideBarVisible } = newState
  if (state.sideBarVisible !== sideBarVisible) {
    allCommands.push(...(await renderSideBarActivityBarCommands(activityBarId, sideBarView, sideBarVisible)))
  }
  return {
    commands: allCommands,
    newState,
  }
}

const scaleWidth = (width: number, scale: number): number => {
  return width > 0 ? width * scale : width
}

// Visible preview areas keep their share of the window when it is resized,
// e.g. a browser using half of the window still uses half after maximizing.
const getPreviewWidthsForWindowWidth = (state: LayoutState, windowWidth: number) => {
  const oldWindowWidth = state.windowWidth
  if (state.browserFullWidth || !(oldWindowWidth > 0) || !(windowWidth > 0) || oldWindowWidth === windowWidth) {
    return {}
  }
  const scale = windowWidth / oldWindowWidth
  const scaleSecondaryPreview = state.secondaryPreviewVisible && state.secondaryPreviewPlacement !== 'bottomLeft'
  return {
    ...(state.previewVisible ? { previewWidth: scaleWidth(state.previewWidth, scale) } : {}),
    ...(scaleSecondaryPreview ? { secondaryPreviewWidth: scaleWidth(state.secondaryPreviewWidth, scale) } : {}),
  }
}

export const handleResize = async (state: LayoutState, windowWidth: number, windowHeight: number) => {
  const newState = getPoints({
    ...state,
    ...getPreviewWidthsForWindowWidth(state, windowWidth),
    windowWidth,
    windowHeight,
  })
  // TODO duplicate code with handleSashPointerMove
  const commands = await getResizeCommands(state, newState)
  return {
    newState,
    commands,
  }
}

export const setExplicitBounds = async (state: LayoutState, width: number, height: number) => {
  Assert.number(width)
  Assert.number(height)
  const newState = getPoints({
    ...state,
    explicitBounds: true,
    windowWidth: width,
    windowHeight: height,
  })
  const commands = await getResizeCommands(state, newState)
  return {
    newState,
    commands,
  }
}

// The title bar dims while the window is blurred. Its worker owns the DOM, so focus has to be sent to it.
const getTitleBarWindowFocusCommands = async (applicationId, isFocused) => {
  const titleBar = ViewletStates.getInstance(LayoutModules.TitleBar.moduleId, applicationId)
  if (!titleBar) {
    return []
  }
  const uid = titleBar.state.uid
  await TitleBarWorker.invoke('TitleBar.setWindowFocused', uid, isFocused)
  const diffResult = await TitleBarWorker.invoke('TitleBar.diff3', uid)
  if (diffResult.length === 0) {
    return []
  }
  return TitleBarWorker.invoke('TitleBar.render3', uid, diffResult)
}

const handleFocusChange = async (state, isFocused) => {
  const commands = getFocusChangeCommands(isFocused)
  const titleBarCommands = await getTitleBarWindowFocusCommands(state.applicationId, isFocused)
  return {
    newState: {
      ...state,
      focused: isFocused,
    },
    commands: [...commands, ...titleBarCommands],
  }
}

export const handleFocus = (state: LayoutState) => {
  return handleFocusChange(state, true)
}

export const showE2eTests = async (state: LayoutState) => {
  await Command.execute('SideBar.show', 'E2eTests')
  return state
}

// windowFocused is true when focus only moved into an iframe (for example a webview) of this window.
// Menus still close, but the window stays active and the title bar keeps its active colors.
export const handleBlur = async (state: LayoutState, windowFocused = false) => {
  const titleBar = ViewletStates.getInstance(LayoutModules.TitleBar.moduleId, state.applicationId)
  if (titleBar) {
    await Viewlet.executeViewletCommand(titleBar.state.uid, 'closeMenu', false)
  }
  if (windowFocused) {
    // the other modules still lose focus to the iframe; only the title bar keeps its active state
    return {
      commands: getFocusChangeCommands(false, [LayoutModules.TitleBar]),
      newState: state,
    }
  }
  return handleFocusChange(state, false)
}

const handleSashDoubleClickPanel = async (state: LayoutState) => {
  if (state.panelVisible) {
    const newState = getPoints({
      ...state,
      panelVisible: true,
      panelHeight: defaultPanelHeight,
    })
    const commands = await getResizeCommands(state, newState)
    return {
      newState,
      commands,
    }
  }
  return {
    newState: state,
    commands: [],
  }
}

// TODO return commands and newState
const handleSashDoubleClickSideBar = async (state: LayoutState) => {
  if (state.sideBarVisible) {
    const newState = getPoints({
      ...state,
      sideBarWidth: 240,
    })
    const commands = await getResizeCommands(state, newState)
    return {
      newState,
      commands,
    }
  }
  return {
    newState: state,
    commands: [],
  }
}

const handleSashDoubleClickPreview = async (state: LayoutState) => {
  if (state.previewVisible) {
    const newState = getPoints({
      ...state,
      previewWidth: state.windowWidth / 2,
    })
    const commands = await getResizeCommands(state, newState)
    return {
      newState,
      commands,
    }
  }
  return {
    newState: state,
    commands: [],
  }
}

const handleSashDoubleClickActivityBar = async (state: LayoutState) => {
  if (state.previewVisible[LayoutKeys.PreviewVisible]) {
    const newState = getPoints({ ...state, previewWidth: 600 })
    const commands = await getResizeCommands(state, newState)
    return {
      newState,
      commands,
    }
  }
  return {
    newState: state,
    commands: [],
  }
}

export const moveSideBar = async (state: LayoutState, position: any) => {
  // update layout state synchronously to avoid races when moveSideBar
  // is called multiple times — update the viewlet state first
  const immediateState: LayoutState = {
    ...getPoints(state, position),
    sideBarLocation: position,
  }
  await Viewlet.setState(state.uid, immediateState)

  // persist side bar location preference so it persists across reloads
  const location = position === SideBarLocationType.Left ? 'left' : 'right'
  // use Preferences.update to ensure a global "preferences.changed" event is emitted
  await Preferences.update({ 'workbench.sideBarLocation': location })

  // notify all viewlets about the preference change using callGlobalEvent
  const prefEventResult = await callGlobalEvent(immediateState, 'handlePreferencesChanged')
  const prefCommands = prefEventResult.commands || []

  const resizeCommands = await getResizeCommands(state, immediateState)

  const allCommands = [...resizeCommands, ...prefCommands]

  return {
    newState: {
      ...prefEventResult.newState,
      sideBarLocation: position,
    },
    commands: allCommands,
  }
}

export const getPanelAlignment = (state: LayoutState): LayoutState['panelAlignment'] => {
  return state.panelAlignment
}

export const setPanelAlignment = async (state: LayoutState, panelAlignment: LayoutState['panelAlignment']) => {
  if (!isPanelAlignment(panelAlignment)) {
    return { newState: state, commands: [] }
  }
  await Preferences.update({ 'workbench.panel.alignment': panelAlignment })
  const newState = getPoints({ ...state, panelAlignment })
  const commands = await getResizeCommands(state, newState)
  return { newState, commands }
}

export const moveSideBarLeft = (state: LayoutState) => {
  return moveSideBar(state, SideBarLocationType.Left)
}

export const moveSideBarRight = (state: LayoutState) => {
  return moveSideBar(state, SideBarLocationType.Right)
}

export const toggleSideBarPosition = (state: LayoutState) => {
  const { sideBarLocation } = state
  if (sideBarLocation === SideBarLocationType.Left) {
    return moveSideBarRight(state)
  }
  return moveSideBarLeft(state)
}

export const handleSashDoubleClick = (state: LayoutState, sashId: string) => {
  switch (sashId) {
    case SashType.Panel:
      return handleSashDoubleClickPanel(state)
    case SashType.SideBar:
      return handleSashDoubleClickSideBar(state)
    case SashType.Preview:
      return handleSashDoubleClickPreview(state)
    case SashType.ActivityBar:
      return handleSashDoubleClickActivityBar(state)
    default:
      throw new Error(`unsupported sash type ${sashId}`)
  }
}

export const isSideBarVisible = (state: LayoutState) => {
  const { sideBarVisible } = state
  return sideBarVisible
}

// The static site of the Boards extension contributes its own command.
const isBoardIdeCommand = ({ id }: { id: string }): boolean => id === 'boards.showIdeLayout'

export const getAllQuickPickMenuEntries = async (state?: LayoutState, ifNonMatch?: string | null) => {
  const entries = MenuEntriesState.getAll()
  const autoUpdateType = await GetAutoUpdateType.getAutoUpdateType()
  let commands = entries
  if (autoUpdateType === AutoUpdateType.Deb) {
    commands = entries.filter((entry) => entry.id !== 'AutoUpdater.checkForUpdates')
  }
  if (state?.aiNativeLayout && state.sideBarView === boardViewId) {
    const extensionPicks = await ExtensionHostCommands.getCommands(assetDir, state.platform, state.applicationId, null)
    if (!extensionPicks?.commands?.some(isBoardIdeCommand)) {
      commands = [...commands, { id: 'Layout.leaveBoardLayout', label: 'View: Open IDE Layout' }]
    }
  }
  if (ifNonMatch === undefined) {
    return commands
  }
  const bytes = new TextEncoder().encode(JSON.stringify(commands))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return ifNonMatch === hash ? { hash, matchesCache: true } : { commands, hash, matchesCache: false }
}

const callGlobalEvent = async (state: LayoutState, eventName, ...args): Promise<LayoutStateResult> => {
  const instances = Object.entries(ViewletStates.getAllInstances()).filter(([, value]) => {
    if (state.applicationId !== undefined && ApplicationRegistry.getOwner(value.state.uid) !== state.applicationId) {
      return false
    }
    // @ts-ignore
    return value.factory.Commands && value.factory.Commands[eventName]
  })
  const results = await Promise.all(
    instances.map(async ([, value]) => {
      if (value.moduleId === ViewletModuleId.Explorer) {
        await Viewlet.executeViewletCommand(value.state.uid, eventName, ...args)
        return { oldState: value.state, newState: value.state, value }
      }
      // @ts-ignore
      const oldState = value.state
      // @ts-ignore
      const newState = await value.factory.Commands[eventName](oldState, ...args)
      return {
        oldState,
        newState,
        value,
      }
    }),
  )
  const allCommands = []
  for (const { oldState, newState, value } of results) {
    if (oldState !== newState) {
      // @ts-ignore
      const commands = ViewletManager.render(value.factory, value.renderedState, newState)
      // @ts-ignore
      allCommands.push(...commands)
      // @ts-ignore
      value.state = newState
      // @ts-ignore
      value.renderedState = newState
    }
  }
  return {
    newState: {
      ...state,
    },
    commands: allCommands,
  }
}

export const getCommit = (state: LayoutState) => {
  return state.commit
}

export const getPlatform = (state: LayoutState) => {
  return state.platform
}

export const getAssetDir = (state: LayoutState) => {
  return state.assetDir
}

export const getBackendUrl = (state: LayoutState) => {
  return state.backendUrl
}

export const getAuthState = (state: LayoutState) => {
  return toAuthState(state)
}

export const getUserInfo = (state: LayoutState, options: { readonly includeAccessToken?: boolean; readonly includeTokenUsage?: boolean } = {}) => {
  return toFilteredUserInfo(state, options)
}

export const getAccounts = async () => {
  const [accounts, connections] = await Promise.all([AuthWorker.getAccounts(), AuthWorker.getConnectedAccounts()])
  const activeAccount = accounts.find((account) => account.active)
  return [
    ...accounts,
    ...connections.map((connection) => ({
      color: 'purple',
      connectionId: connection.id,
      displayName: connection.name,
      email: 'Connected integration',
      id: `connection:${connection.id}`,
      kind: 'integration',
      ...(activeAccount && { parentAccountId: activeAccount.id }),
      provider: connection.provider,
      signedIn: true,
    })),
  ]
}
getAccounts.returnValue = true

export const disconnectConnectedAccount = async (provider: string): Promise<void> => {
  await AuthWorker.disconnectConnectedAccount(provider)
}
disconnectConnectedAccount.returnValue = true

const mergeAuthState = (state: LayoutState, authState) => {
  const authAccessToken = typeof authState?.authAccessToken === 'string' ? authState.authAccessToken : authState?.accessToken
  if (typeof authAccessToken === 'string') {
    AuthAccessToken.set(state.uid, authAccessToken)
  }
  const userState =
    typeof authState?.userState === 'string'
      ? authState.userState
      : typeof authState?.signInState === 'string'
        ? authState.signInState
        : state.userState
  return {
    ...state,
    authErrorMessage: typeof authState?.authErrorMessage === 'string' ? authState.authErrorMessage : state.authErrorMessage,
    userName: typeof authState?.userName === 'string' ? authState.userName : state.userName,
    userState,
    userSubscriptionPlan: typeof authState?.userSubscriptionPlan === 'string' ? authState.userSubscriptionPlan : state.userSubscriptionPlan,
    userUsedTokens: typeof authState?.userUsedTokens === 'number' ? authState.userUsedTokens : state.userUsedTokens,
  }
}

export const setAuthState = async (state: LayoutState, authState): Promise<LayoutStateResult> => {
  const newState = mergeAuthState(state, authState)
  return {
    newState,
    commands: await getAuthFanoutCommands(newState),
  }
}

export const refreshAuthState = async (state: LayoutState): Promise<LayoutStateResult> => {
  const href = await Location.getHref()
  const authState = await AuthWorker.initialize(state.backendUrl, state.platform, href)
  return setAuthState(state, authState)
}

const showAuthNotification = async (type: string, message: string): Promise<string | undefined> => {
  try {
    return await Command.execute('Notification.create', type, message)
  } catch {
    // Authentication should continue when notifications are unavailable.
    return undefined
  }
}

export const signIn = async (state: LayoutState): Promise<LayoutStateResult> => {
  const { platform, backendUrl } = state
  let notificationId: string | undefined
  if (platform === PlatformType.Electron) {
    notificationId = await showAuthNotification(
      'info',
      'Continue signing in in your browser. If it did not open, check your system default browser settings.',
    )
  }
  const switchingAccount = state.userState === 'loggedIn'
  const accountChange = switchingAccount ? await Command.execute('Authentication.beginAccountChange') : undefined
  let authState
  try {
    authState = await AuthWorker.signIn(backendUrl, platform, state.isStandalone === true)
  } finally {
    if (switchingAccount) {
      await Command.execute('Authentication.endAccountChange', accountChange)
    }
    if (notificationId !== undefined) {
      try {
        await Command.execute('Notification.dispose', notificationId)
      } catch {
        // Notification cleanup must not prevent authentication from completing.
      }
    }
  }
  const newState = mergeAuthState(state, authState)
  if (newState.authErrorMessage) {
    await showAuthNotification('error', newState.authErrorMessage)
  }
  return {
    newState,
    commands: await getAuthFanoutCommands(newState),
  }
}

export const signOut = async (state: LayoutState): Promise<LayoutStateResult> => {
  const accountChange = await Command.execute('Authentication.beginAccountChange')
  let authState
  try {
    authState = await AuthWorker.signOut(state.backendUrl)
  } finally {
    await Command.execute('Authentication.endAccountChange', accountChange)
  }
  const newState = mergeAuthState(state, authState)
  return {
    newState,
    commands: await getAuthFanoutCommands(newState),
  }
}

export const useAccount = async (state: LayoutState, id: string): Promise<LayoutStateResult> => {
  const accountChange = await Command.execute('Authentication.beginAccountChange')
  let authState
  try {
    authState = await AuthWorker.useAccount(id)
  } finally {
    await Command.execute('Authentication.endAccountChange', accountChange)
  }
  const newState = mergeAuthState(state, authState)
  return {
    newState,
    commands: await getAuthFanoutCommands(newState),
  }
}

export const removeAccount = async (state: LayoutState, id: string): Promise<LayoutStateResult> => {
  const accountChange = await Command.execute('Authentication.beginAccountChange')
  let authState
  try {
    authState = await AuthWorker.removeAccount(id)
  } finally {
    await Command.execute('Authentication.endAccountChange', accountChange)
  }
  const newState = mergeAuthState(state, authState)
  return {
    newState,
    commands: await getAuthFanoutCommands(newState),
  }
}

export const setUpdateState = async (state, updateState) => {
  if (state.updateState === updateState.state && state.updateProgress === updateState.progress) {
    return {
      newState: state,
      commands: [],
    }
  }
  return callGlobalEvent(state, 'handleUpdateStateChange', updateState)
}

export const setUpdateProgress = async (state, progress) => {
  await StatusBarWorker.invoke('StatusBar.handleUpdateProgress', progress)
  return {
    newState: state,
    commands: [],
  }
}

const handleExtensionFileChanges = async (refresh: WorkspaceRefresh, applicationId?: string): Promise<void> => {
  try {
    if (applicationId === undefined) {
      await ExtensionManagementWorker.invoke('Extensions.handleFileChanges', refresh)
    } else {
      await ExtensionManagementWorker.invoke('Extensions.invokeForApplication', applicationId, 'Extensions.handleFileChanges', refresh)
    }
  } catch {
    // Older extension management workers do not support file change listeners.
  }
}

export const handleWorkspaceRefresh = async (state: LayoutState, refresh: WorkspaceRefresh = {}) => {
  // Extension handlers can write generated files and re-enter this refresh.
  // Notify them without holding the originating file operation open.
  void handleExtensionFileChanges(refresh, state.applicationId)
  return callGlobalEvent(state, 'handleWorkspaceRefresh', refresh)
}

export const handleSourceControlProgressChange = async (state: LayoutState): Promise<LayoutStateResult> => {
  return callGlobalEvent(state, 'handleSourceControlProgressChange')
}

export const refreshProblemsSummary = async (state: LayoutState, activeUri = ''): Promise<LayoutStateResult> => {
  if (!state.statusBarVisible && !state.panelVisible) {
    return { newState: state, commands: [] }
  }
  try {
    const summary = await ProblemsWorker.invoke('Problems.getProblemsSummary', activeUri, state.applicationId)
    return callGlobalEvent(state, 'handleProblemsSummaryChange', summary)
  } catch {
    return {
      newState: state,
      commands: [],
    }
  }
}

export const clearProblemsSummary = (state: LayoutState): Promise<LayoutStateResult> => {
  return callGlobalEvent(state, 'handleProblemsSummaryChange', {
    errorCount: 0,
    hasEditor: false,
    problemCount: 0,
    warningCount: 0,
  })
}

const callGlobalEventAndRefreshProblemsSummary = async (state: LayoutState, eventName: string, ...args): Promise<LayoutStateResult> => {
  const eventResult = await callGlobalEvent(state, eventName, ...args)
  const summaryResult = await refreshProblemsSummary(eventResult.newState)
  return {
    newState: summaryResult.newState,
    commands: [...eventResult.commands, ...summaryResult.commands],
  }
}

const updateEditorStatusVisibility = async (state: LayoutState, activeIsTextEditor: boolean): Promise<void> => {
  if (!state.statusBarVisible) {
    return
  }
  try {
    await StatusBarWorker.invoke('StatusBar.handleEditorStatusVisibilityChanged', activeIsTextEditor)
  } catch {
    // Older status bar workers do not support active editor visibility updates.
  }
}

export const handleActiveEditorChange = async (state: LayoutState, activeUri: string, activeIsTextEditor = true) => {
  const restored = state.browserFullWidth ? await BrowserFullWidth.leave(state) : { newState: state, commands: [] }
  // The status bar changes together with the tab, so it does not wait for views that load data for the new editor.
  const [eventResult] = await Promise.all([
    callGlobalEvent(restored.newState, 'handleActiveEditorChange', activeUri),
    updateEditorStatusVisibility(state, activeIsTextEditor),
  ])
  const summaryResult = activeUri ? await refreshProblemsSummary(eventResult.newState, activeUri) : await clearProblemsSummary(eventResult.newState)
  return {
    newState: summaryResult.newState,
    commands: [...restored.commands, ...eventResult.commands, ...summaryResult.commands],
  }
}

export const handleDiagnosticsChange = async (state: LayoutState, uri: string) => {
  return callGlobalEventAndRefreshProblemsSummary(state, 'handleDiagnosticsChange', uri)
}

export const handleSettingsChanged = async (state: LayoutState) => {
  await Preferences.hydrate()
  await ViewletManagerVisitor.reloadDynamicCss()
  await BrowserFullWidth.configureGesture()
  const preference = Preferences.get('workbench.panel.alignment')
  const configuredAlignment = preference === undefined ? state.panelAlignment : isPanelAlignment(preference) ? preference : 'justify'
  const alignedState = configuredAlignment === state.panelAlignment ? state : getPoints({ ...state, panelAlignment: configuredAlignment })
  const eventResult = await callGlobalEvent(alignedState, 'handleSettingsChanged')
  const resizeCommands = alignedState === state ? [] : await getResizeCommands(state, alignedState)
  return {
    newState: eventResult.newState,
    commands: [...resizeCommands, ...eventResult.commands],
  }
}

export const refreshSourceControlBadgeCount = async (state: LayoutState): Promise<LayoutStateResult> => {
  if (!state.activityBarVisible || (state.platform === PlatformType.Electron && state.aiNativeLayout)) {
    return { newState: state, commands: [] }
  }
  const getWorkspacePath = () =>
    state.applicationId === undefined ? Workspace.state.workspacePath : ApplicationRegistry.get(state.applicationId).workspacePath
  try {
    const workspacePath = getWorkspacePath()
    const badgeCount = await SourceControlWorker.invoke(
      'SourceControl.getWorkspaceBadgeCount',
      workspacePath,
      assetDir,
      Platform.platform,
      ...(state.applicationId === undefined ? [] : [state.applicationId]),
    )
    if (getWorkspacePath() !== workspacePath) {
      // The count belongs to a previous workspace, and the current one is counted on its own.
      return { newState: state, commands: [] }
    }
    return setBadgeCount(state, ViewletModuleId.SourceControl, badgeCount)
  } catch {
    return {
      newState: state,
      commands: [],
    }
  }
}

export const contentLoadedEffects = async (): Promise<void> => {
  await Command.execute('Layout.refreshSourceControlBadgeCount')
}

export const handleBadgeCountChange = async (state, changes) => {
  return callGlobalEvent(state, 'handleBadgeCountChange', changes)
}

export const setBadgeCount = async (state: LayoutState, moduleId: string, badgeCount: number): Promise<LayoutStateResult> => {
  if (state.badgeCounts[moduleId] === badgeCount) {
    return {
      newState: state,
      commands: [],
    }
  }
  const newState = {
    ...state,
    badgeCounts: {
      ...state.badgeCounts,
      [moduleId]: badgeCount,
    },
  }
  const result = await callGlobalEvent(newState, 'handleBadgeCountChange', {
    [moduleId]: badgeCount,
  })
  return {
    newState,
    commands: result.commands,
  }
}

const getActiveSideBarExtensionId = (state: LayoutState): string => {
  if (!state.sideBarVisible) {
    return ''
  }
  const sideBarInstance = ViewletStates.getInstance(state.sideBarId)
  return sideBarInstance?.state?.currentExtensionId || ''
}

// Code lenses are owned by the editor worker. Re-query them so lenses from an extension
// that was just disabled disappear without reopening the document. Do not block layout on it.
// If the editor worker was never started there are no open editors, so nothing to refresh.
// Do not start it here: board setup must not load the editor worker before a workspace opens.
const refreshCodeLensesInBackground = (): void => {
  if (!EditorWorker.isCreated()) {
    return
  }
  void Promise.try(() => EditorWorker.invoke('Editor.refreshCodeLensAll')).catch(() => {})
}

export const handleExtensionsChanged = async (state: LayoutState, extensionId?: string, disabled?: boolean): Promise<LayoutStateResult> => {
  refreshCodeLensesInBackground()
  const globalEventResult = await callGlobalEvent(state, 'handleExtensionsChanged', extensionId, disabled)
  // Workers have already queued these transactions. Commit them before an extension
  // provider query can delay every subsequent direct render of the same views.
  UpdateDynamicFocusContext.updateDynamicFocusContext(globalEventResult.commands)
  if (globalEventResult.commands.length > 0) {
    await RendererProcess.invoke('Viewlet.sendMultiple', globalEventResult.commands)
  }
  const sourceControlBadgeResult = await refreshSourceControlBadgeCount(globalEventResult.newState)
  const extensionChangeResult = {
    newState: sourceControlBadgeResult.newState,
    commands: sourceControlBadgeResult.commands,
  }
  if (!disabled || !extensionId || getActiveSideBarExtensionId(extensionChangeResult.newState) !== extensionId) {
    return extensionChangeResult
  }
  const fallbackResult = await showSideBar(extensionChangeResult.newState, ViewletModuleId.Explorer, false)
  return {
    newState: fallbackResult.newState,
    commands: [...extensionChangeResult.commands, ...fallbackResult.commands],
  }
}

export const handleColorThemeChanged = async (state: LayoutState, colorThemeId: string) => {
  return callGlobalEvent(state, 'handleColorThemeChanged', colorThemeId)
}

export const getActiveSideBarView = (state: LayoutState) => {
  return state.sideBarView
}

export const getActiveSecondarySideBarView = (state: LayoutState) => {
  return state.secondarySideBarView
}

export const getActivePanelView = (state: LayoutState) => {
  return state.panelView
}

export const getSideBarVisible = (state: LayoutState): boolean => {
  return state.sideBarVisible
}

export const getSecondarySideBarVisible = (state: LayoutState): boolean => {
  return state.secondarySideBarVisible
}

export const getStatusBarVisible = (state: LayoutState): boolean => {
  return state.statusBarVisible
}

export const getSideBarPosition = (state: LayoutState) => {
  return state.sideBarLocation
}

export const openSideBarView = async (state: LayoutState, moduleId, focus = false, args): Promise<LayoutStateResult> => {
  // Views that declare the secondary side bar as their default location open there, like VS Code's auxiliary bar views.
  if (typeof moduleId === 'string' && !state.aiNativeLayout && (await getPreferredViewLocation(moduleId)) === 'secondarySideBar') {
    return revealSecondarySideBarView(state, moduleId, focus)
  }
  const fileReferenceUri = moduleId === ViewletModuleId.References && focus ? (typeof args === 'string' && args ? args : null) : undefined
  const result = await showSideBar(state, moduleId, fileReferenceUri === undefined ? undefined : false, fileReferenceUri)
  if (!focus) {
    return result
  }
  await ViewletManager.waitForLoadContentLater(moduleId)
  const focusCommands = await Viewlet.getFocusCommands(moduleId)
  return {
    newState: result.newState,
    commands: [...result.commands, ...focusCommands],
  }
}

export const openTextSearch = async (state: LayoutState): Promise<LayoutStateResult> => {
  return OpenTextSearch.openTextSearch(state, {
    executeViewletCommand: Viewlet.executeViewletCommand,
    getInstance: ViewletStates.getInstance,
    getSelectionText: GetActiveEditor.getSelectionText,
    openSideBarView: (currentState, moduleId) => openSideBarView(currentState, moduleId, false, undefined),
  })
}

export const openSecondarySideBarView = async (state: LayoutState, moduleId, focus = false, args): Promise<LayoutStateResult> => {
  const { newState, commands } = await callGlobalEvent(state, 'handleSecondarySideBarViewletChange', moduleId)
  return {
    newState: { ...newState, secondarySideBarView: moduleId },
    commands,
  }
}

export const moveViewletToSecondarySideBar = async (state: LayoutState, moduleId: string): Promise<LayoutStateResult> => {
  const movedViews = state.secondarySideBarViewlets || []
  const secondarySideBarViewlets = movedViews.includes(moduleId) ? movedViews : [...movedViews, moduleId]
  const stateWithPlacement = { ...state, secondarySideBarViewlets }
  let primaryResult: LayoutStateResult = { newState: stateWithPlacement, commands: [] }
  if (stateWithPlacement.sideBarVisible && stateWithPlacement.sideBarView === moduleId) {
    const fallbackView = moduleId === ViewletModuleId.Explorer ? ViewletModuleId.Search : ViewletModuleId.Explorer
    primaryResult = await showSideBar(stateWithPlacement, fallbackView)
  }
  const shown = primaryResult.newState.secondarySideBarVisible
    ? { newState: primaryResult.newState, commands: [] }
    : await showSecondarySideBar(primaryResult.newState)
  const opened = await openSecondarySideBarView(shown.newState, moduleId, false, undefined)
  const focusCommands = await Viewlet.getFocusCommands(moduleId)
  return {
    newState: opened.newState,
    commands: [...primaryResult.commands, ...(shown.commands || []), ...opened.commands, ...focusCommands],
  }
}

export const openPanelView = async (state: LayoutState, moduleId, focus = false, args): Promise<LayoutStateResult> => {
  const { newState, commands } = await callGlobalEvent(state, 'handlePanelViewletChange', moduleId)
  return {
    newState: { ...newState, sideBarView: moduleId },
    commands,
  }
}

export const getBadgeCounts = (state: LayoutState) => {
  return state.badgeCounts
}

export const getModuleId = (state: LayoutState, uri: string, opener?: string, includeLargeFileLimit = false) => {
  return includeLargeFileLimit
    ? ViewletMap.getEditorViewlet(uri, opener, state.applicationId)
    : ViewletMap.getModuleId(uri, opener, state.applicationId)
}

export const getHref = (state: LayoutState) => {
  return Location.getHref()
}

export const focusWindow = async ({ platform }: Pick<LayoutState, 'platform'>): Promise<void> => {
  if (platform === PlatformType.Electron) {
    await ElectronWindow.show()
  }
}
focusWindow.returnValue = true

export const setHash = async (state: LayoutState, hash: string): Promise<LayoutState> => {
  await Location.setHash(hash)
  return state
}

export const setPathName = async (state: LayoutState, pathName: string): Promise<LayoutState> => {
  await Location.setPathName(pathName)
  return state
}

export const afterRender = async (oldState: LayoutState, newState: LayoutState) => {
  if (newState.platform === PlatformType.Electron) {
    const wasBoard = oldState.aiNativeLayout === true && oldState.sideBarView === boardViewId
    const isBoard = newState.aiNativeLayout === true && newState.sideBarView === boardViewId
    if (wasBoard !== isBoard) {
      await ElectronWindow.setAppearance(isBoard ? 'board' : null)
    }
  }
  await BrowserFullWidth.afterRender(oldState, newState)
  await SideBarFocusModeBrowsers.afterRender(oldState, newState)
  const oldShowSideBarThings = !oldState.titleBarless && oldState.browserFullWidth?.hideTitleBar !== true
  const showSideBarThings = !newState.titleBarless && newState.browserFullWidth?.hideTitleBar !== true
  if (oldShowSideBarThings !== showSideBarThings) {
    const titleBar = ViewletStates.getInstance(LayoutModules.TitleBar.moduleId, newState.applicationId)
    if (titleBar) {
      const titleBarState = await TitleBarWorker.invoke('TitleBar.getComponentState', titleBar.state.uid)
      if (titleBarState.showSideBarThings !== showSideBarThings) {
        await Viewlet.executeViewletCommand(titleBar.state.uid, 'setShowSideBarThings', showSideBarThings)
      }
    }
  }
  if (newState.secondaryPreviewPlacement !== 'bottomLeft' || !newState.secondaryPreviewVisible) return
  // Root reconciliation preserves named inputs. Both browser panes use the same
  // address name, so restore each retained view's own value after reconciliation.
  const commands = [newState.previewId, newState.secondaryPreviewId].flatMap((uid) => {
    const browser = ViewletStates.getInstance(uid)
    return browser?.moduleId === ViewletModuleId.SimpleBrowser
      ? [['Viewlet.setValueByName', uid, 'simple-browser-address', browser.state.hostState?.inputValue ?? '']]
      : []
  })
  if (commands.length) await RendererProcess.invoke('Viewlet.sendMultiple', commands)
}

// The simple-browser-view worker owns the browser state; tab drags read the host state it mirrors after each render.
const getBrowserHostState = (uid: number | undefined) => {
  return uid === undefined ? undefined : ViewletStates.getInstance(uid)?.state?.hostState
}

export const beginBrowserTabDrag = async (state: LayoutState, sourceUid: number): Promise<LayoutStateResult> => {
  const source = getBrowserHostState(sourceUid)
  const movingToBottomLeft = sourceUid === state.previewId && !state.secondaryPreviewVisible
  const movingToPreview =
    sourceUid === state.secondaryPreviewId &&
    state.secondaryPreviewPlacement === 'bottomLeft' &&
    state.secondaryPreviewVisible &&
    state.previewVisible &&
    state.previewViewletId === ViewletModuleId.SimpleBrowser
  const supported =
    (movingToBottomLeft || movingToPreview) &&
    !state.browserFullWidth &&
    !state.sideBarFocusMode &&
    source?.isDraggingTab &&
    source?.draggedTabBrowserViewId &&
    !source?.hasLoginChallenge
  if (supported && movingToPreview) await Viewlet.executeViewletCommand(state.previewId, 'hideForTabDrag')
  return { newState: supported ? { ...state, browserTabDragSource: sourceUid } : state, commands: [] }
}

export const endBrowserTabDrag = async (state: LayoutState, sourceUid: number): Promise<LayoutStateResult> => {
  if (state.browserTabDragSource !== sourceUid) return { newState: state, commands: [] }
  if (sourceUid === state.secondaryPreviewId && state.secondaryPreviewPlacement === 'bottomLeft') {
    await Viewlet.executeViewletCommand(state.previewId, 'showAfterTabDrag')
  }
  return { newState: { ...state, browserTabDragSource: undefined, browserTabDropTargetHovered: undefined }, commands: [] }
}

export const handleBrowserTabDragOver = (state: LayoutState): LayoutStateResult => {
  if (state.browserTabDragSource === undefined || state.browserTabDropTargetHovered) {
    return { newState: state, commands: [] }
  }
  return { newState: { ...state, browserTabDropTargetHovered: true }, commands: [] }
}

export const handleBrowserTabDragLeave = (state: LayoutState): LayoutStateResult => {
  if (!state.browserTabDropTargetHovered) {
    return { newState: state, commands: [] }
  }
  return { newState: { ...state, browserTabDropTargetHovered: undefined }, commands: [] }
}

export const handleBrowserTabDrop = async (state: LayoutState, x: number, y: number): Promise<LayoutStateResult> => {
  const sourceUid = state.browserTabDragSource
  const source = getBrowserHostState(sourceUid)
  const browserViewId = source?.draggedTabBrowserViewId
  const top = (state.windowHeight + (state.titleBarVisible ? state.titleBarHeight : 0)) / 2
  const cleanState = { ...state, browserTabDragSource: undefined, browserTabDropTargetHovered: undefined }
  if (sourceUid === state.secondaryPreviewId && state.secondaryPreviewPlacement === 'bottomLeft') {
    if (
      !browserViewId ||
      !source?.isDraggingTab ||
      !state.secondaryPreviewVisible ||
      !state.previewVisible ||
      state.previewViewletId !== ViewletModuleId.SimpleBrowser ||
      x < state.previewLeft ||
      x >= state.windowWidth ||
      y < (state.titleBarVisible ? state.titleBarHeight : 0) ||
      y >= state.windowHeight
    ) {
      await Viewlet.executeViewletCommand(state.previewId, 'showAfterTabDrag')
      return { newState: cleanState, commands: [] }
    }
    try {
      await Viewlet.executeViewletCommand(sourceUid, 'moveTabToBrowser', browserViewId, state.previewId)
    } catch (error) {
      await Viewlet.executeViewletCommand(state.previewId, 'showAfterTabDrag')
      throw error
    }
    return { newState: cleanState, commands: [] }
  }
  if (
    !browserViewId ||
    !source?.isDraggingTab ||
    state.secondaryPreviewVisible ||
    x < 0 ||
    x >= state.previewLeft ||
    y < top ||
    y >= state.windowHeight
  ) {
    return { newState: cleanState, commands: [] }
  }
  const result = await show(
    {
      ...cleanState,
      secondaryPreviewPlacement: 'bottomLeft',
      secondaryPreviewHeight: state.windowHeight - top,
      secondaryPreviewUri: 'simple-browser://transfer',
      secondaryPreviewViewletId: ViewletModuleId.SimpleBrowser,
    },
    LayoutModules.SecondaryPreview,
    undefined,
    false,
  )
  await RendererProcess.invoke('Viewlet.sendMultiple', result.commands)
  await Viewlet.executeViewletCommand(sourceUid, 'moveTabToBrowser', browserViewId, result.newState.secondaryPreviewId)
  return { commands: [], newState: { ...result.newState, browserTabDragSource: undefined, secondaryPreviewUri: 'simple-browser://' } }
}

// Read commands return values without passing them through the layout state renderer.
getSideBarFocusMode.returnValue = true
getSideBarFocusModeView.returnValue = true
getActiveSideBarView.returnValue = true
getSideBarVisible.returnValue = true

export const getOwnedViewletIds = (state: LayoutState): readonly number[] =>
  state.aiNativeSettingsId === undefined ? [] : [state.aiNativeSettingsId]
