import * as Bounds from '../Bounds/Bounds.js'
import { boardLayoutCommand, boardViewId, isBoardPath, isChatPath, migrateBoardViewId } from '../BoardLayout/BoardLayout.js'
import * as Application from '../Application/Application.ts'
import * as AuthCallback from '../AuthCallback/AuthCallback.ts'
import { isAuthCallbackPath } from '../AuthCallbackPath/AuthCallbackPath.ts'
import * as ColorTheme from '../ColorTheme/ColorTheme.js'
import * as Command from '../Command/Command.js'
import * as CleanAuthCallbackUrl from '../CleanAuthCallbackUrl/CleanAuthCallbackUrl.js'
import * as CleanExpiredCacheEntries from '../CleanExpiredCacheEntries/CleanExpiredCacheEntries.js'
import * as CleanUpWorkersAfterLoad from '../CleanUpWorkersAfterLoad/CleanUpWorkersAfterLoad.js'
import * as DevelopFileWatcher from '../DevelopFileWatcher/DevelopFileWatcher.js'
import * as ExecuteCurrentTest from '../ExecuteCurrentTest/ExecuteCurrentTest.js'
import * as ExtensionManagementWorker from '../ExtensionManagementWorker/ExtensionManagementWorker.js'
import * as ExtensionManagement from '../ExtensionManagement/ExtensionManagement.js'
import * as FileSystemMap from '../FileSystemMap/FileSystemMap.js'
import * as FileSystemState from '../FileSystemState/FileSystemState.js'
import * as Focus from '../Focus/Focus.js'
import * as GetRendererOptions from '../GetRendererOptions/GetRendererOptions.js'
import * as HasCodeQueryParam from '../HasCodeQueryParam/HasCodeQueryParam.js'
import * as HeadlessLayout from '../HeadlessLayout/HeadlessLayout.js'
import * as IconTheme from '../IconTheme/IconTheme.js'
import * as Id from '../Id/Id.js'
import * as IpcState from '../IpcState/IpcState.js'
import * as IpcTrace from '../IpcTrace/IpcTrace.js'
import * as KeyBindings from '../KeyBindings/KeyBindings.js'
import * as Languages from '../Languages/Languages.js'
import * as LaunchSharedProcess from '../LaunchSharedProcess/LaunchSharedProcess.js'
import * as LaunchTestWorker from '../LaunchTestWorker/LaunchTestWorker.ts'
import * as LifeCycle from '../LifeCycle/LifeCycle.js'
import * as LifeCyclePhase from '../LifeCyclePhase/LifeCyclePhase.js'
import * as Location from '../Location/Location.js'
import * as ModernUi from '../ModernUi/ModernUi.js'
import * as StartupCpuProfile from '../StartupCpuProfile/StartupCpuProfile.js'
import * as DetachedEditor from '../DetachedEditor/DetachedEditor.js'
import * as OpenInitialUri from '../OpenInitialUri/OpenInitialUri.js'
import * as OnLoadCommands from '../OnLoadCommands/OnLoadCommands.js'
import * as Performance from '../Performance/Performance.js'
import * as PerformanceMarkerType from '../PerformanceMarkerType/PerformanceMarkerType.js'
import * as PlatformType from '../PlatformType/PlatformType.js'
import * as Preferences from '../Preferences/Preferences.js'
import * as PreferencesFileWatcher from '../PreferencesFileWatcher/PreferencesFileWatcher.js'
import * as PreferencesState from '../PreferencesState/PreferencesState.js'
import * as PromptMode from '../PromptMode/PromptMode.js'
import * as RecentlyOpened from '../RecentlyOpened/RecentlyOpened.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as RuntimeWorkerPaths from '../RuntimeWorkerPaths/RuntimeWorkerPaths.ts'
import * as SaveState from '../SaveState/SaveState.js'
import * as SessionReplay from '../SessionReplay/SessionReplay.js'
import { shouldInitializeAuth } from '../ShouldInitializeAuth/ShouldInitializeAuth.ts'
import * as StartupAuth from '../StartupAuth/StartupAuth.js'
import * as UnhandledErrorHandling from '../UnhandledErrorHandling/UnhandledErrorHandling.js'
import * as ViewletManager from '../ViewletManager/ViewletManager.js'
import * as ViewletModule from '../ViewletModule/ViewletModule.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletModuleInternal from '../ViewletModuleInternal/ViewletModuleInternal.js'
import * as ViewletModuleMap from '../ViewletModuleMap/ViewletModuleMap.js'
import * as WatchFilesForHotReload from '../WatchFilesForHotReload/WatchFilesForHotReload.js'
import * as Workspace from '../Workspace/Workspace.js'
import * as WorkspaceFileWatcher from '../WorkspaceFileWatcher/WorkspaceFileWatcher.js'

const actions = [
  async () => {
    Performance.mark(PerformanceMarkerType.WillLoadMain)
    await Command.execute('Layout.loadMainIfVisible')
    Performance.mark(PerformanceMarkerType.DidLoadMain)
  },
  async () => {
    LifeCycle.mark(LifeCyclePhase.Six)

    LifeCycle.mark(LifeCyclePhase.Seven)

    Performance.mark(PerformanceMarkerType.WillLoadSideBar)
    await Promise.all([Command.execute('Layout.loadSideBarIfVisible'), Command.execute('Layout.loadSecondarySideBarIfVisible')])
    Performance.mark(PerformanceMarkerType.DidLoadSideBar)
  },
  async () => {
    LifeCycle.mark(LifeCyclePhase.Eight)

    Performance.mark(PerformanceMarkerType.WillLoadPanel)
    await Command.execute('Layout.loadPanelIfVisible')
    Performance.mark(PerformanceMarkerType.DidLoadPanel)
  },

  async () => {
    LifeCycle.mark(LifeCyclePhase.Nine)

    Performance.mark(PerformanceMarkerType.WillLoadActivityBar)
    await Command.execute('Layout.loadActivityBarIfVisible')
    Performance.mark(PerformanceMarkerType.DidLoadActivityBar)
  },
  async () => {
    LifeCycle.mark(LifeCyclePhase.Ten)

    Performance.mark(PerformanceMarkerType.WillLoadStatusBar)
    await Command.execute('Layout.loadStatusBarIfVisible')
    Performance.mark(PerformanceMarkerType.DidLoadStatusBar)
  },

  async () => {
    await Promise.all([Command.execute('Layout.loadPreviewIfVisible'), Command.execute('Layout.loadSecondaryPreviewIfVisible')])
  },
  async (platform, assetDir) => {
    LifeCycle.mark(LifeCyclePhase.Eleven)

    Performance.mark(PerformanceMarkerType.WillLoadIconTheme)
    // TODO check preferences if icon theme is enabled
    await IconTheme.hydrate(platform, assetDir)
    Performance.mark(PerformanceMarkerType.DidLoadIconTheme)
  },
  async (platform) => {
    LifeCycle.mark(LifeCyclePhase.Twelve)

    LifeCycle.mark(LifeCyclePhase.Thirteen)

    LifeCycle.mark(LifeCyclePhase.Fourteen)

    Performance.mark(PerformanceMarkerType.WillLoadTitleBar)
    await Command.execute('Layout.loadTitleBarIfVisible')
    Performance.mark(PerformanceMarkerType.DidLoadTitleBar)
  },
]

// TODO lazyload parts one by one (Main, SideBar, ActivityBar, TitleBar, StatusBar)
export const startup = async (initData, platform, assetDir) => {
  onunhandledrejection = UnhandledErrorHandling.handleUnhandledRejection
  // @ts-ignore
  onerror = UnhandledErrorHandling.handleUnhandledError

  ViewletModuleInternal.registerAll(ViewletModuleMap.map)
  FileSystemState.registerAll(FileSystemMap.map)
  LifeCycle.mark(LifeCyclePhase.Zero)

  Performance.mark(PerformanceMarkerType.WillStartupWorkbench)
  Location.initialize(initData.Location.href)
  const { pathname: startupPath, searchParams } = new URL(initData.Location.href)
  const detachedEditor = platform === PlatformType.Electron && searchParams.has('editorTransfer')
  const cpuProfile = platform === PlatformType.Electron && StartupCpuProfile.isEnabled(initData.Location.href)
  if (platform !== PlatformType.Web) {
    await LaunchSharedProcess.launchSharedProcess()
    await IpcTrace.initialize()
  }

  LifeCycle.mark(LifeCyclePhase.One)

  IpcState.setConfig(initData.Config?.shouldLaunchMultipleWorkers)
  RuntimeWorkerPaths.initialize(initData.Config?.workerUrls)
  ExtensionManagementWorker.hydrate()

  const promptOptions = platform === PlatformType.Electron ? await PromptMode.getPromptOptions() : undefined

  Bounds.set(initData.Layout.bounds.windowWidth, initData.Layout.bounds.windowHeight)

  Performance.mark(PerformanceMarkerType.WillLoadPreferences)
  await Preferences.hydrate()
  ExtensionManagementWorker.hydrateVsCodeCompatibilitySetting()
  await ModernUi.hydrate()
  if (promptOptions?.backendUrl) {
    PreferencesState.set('layout.backendUrl', promptOptions.backendUrl)
  }
  Performance.mark(PerformanceMarkerType.DidLoadPreferences)
  await RendererProcess.invoke('VirtualDom.configure', GetRendererOptions.getRendererOptions())

  if (platform !== PlatformType.Electron && isAuthCallbackPath(startupPath)) {
    await AuthCallback.handleAuthCallback(initData.Location.href)
    return
  }

  LaunchTestWorker.preloadTestWorker(initData.Location.href, promptOptions !== undefined)

  const hasAuthCallback = HasCodeQueryParam.hasCodeQueryParam(initData.Location.href)
  if (hasAuthCallback) {
    await CleanAuthCallbackUrl.cleanAuthCallbackUrl(initData.Location.href)
  }
  // The session is restored from storage, so initialize auth on web startup even
  // when the URL is clean.
  const authState = shouldInitializeAuth(hasAuthCallback, promptOptions !== undefined, platform === PlatformType.Web)
    ? await StartupAuth.initializeAuth(platform, initData.Location.href)
    : undefined

  if (promptOptions === undefined) {
    Performance.mark(PerformanceMarkerType.WillLoadSessionReplay)
    try {
      await SessionReplay.initialize(authState)
    } catch (error) {
      console.warn('Failed to start session replay', error)
    }
    Performance.mark(PerformanceMarkerType.DidLoadSessionReplay)
  }

  LifeCycle.mark(LifeCyclePhase.Twelve)

  const isApplicationHost = platform === PlatformType.Web && searchParams.has('applicationHost')
  const restoreLayout = !cpuProfile && !detachedEditor
  const layoutArg = platform === PlatformType.Electron ? searchParams.get('layout') : null
  const initialLayoutMode =
    layoutArg === 'ide' || layoutArg === 'chat' || layoutArg === 'board'
      ? layoutArg
      : platform === PlatformType.Electron && isBoardPath(startupPath)
        ? 'board'
        : undefined
  const canDeferRemoteSsh =
    platform === PlatformType.Electron && promptOptions === undefined && restoreLayout && !initData.Location.href.includes('/tests/')
  // Layout is stored globally so it can be read before resolving the workspace.
  const startupLayout = canDeferRemoteSsh ? await SaveState.getSavedViewletState(ViewletModuleId.Layout) : undefined
  const deferRemoteSsh =
    canDeferRemoteSsh &&
    !searchParams.has('openUri') &&
    (initialLayoutMode === 'board' ||
      (initialLayoutMode === undefined &&
        startupLayout?.aiNativeLayout === true &&
        migrateBoardViewId(startupLayout.sideBarView) === boardViewId &&
        !isChatPath(startupPath)))

  Performance.mark(PerformanceMarkerType.WillOpenWorkspace)
  if (!isApplicationHost) {
    await Workspace.hydrate({
      ...initData.Location,
      workspaceUri: initData.Config?.workspaceUri,
      deferRemoteSsh,
      // The board view owns the title; the workspace name would briefly replace it.
      keepWindowTitle: initialLayoutMode === 'board' || isBoardPath(startupPath),
    })
  }
  Performance.mark(PerformanceMarkerType.DidOpenWorkspace)

  if (promptOptions !== undefined) {
    await HeadlessLayout.initialize(initData)
    await Command.execute('Layout.setAuthState', authState)
    await PromptMode.run(promptOptions, authState)
    return
  }

  const isTestRun = Workspace.isTest() || initData.Location.href.includes('/tests/')

  await Focus.hydrate()
  await KeyBindings.hydrate()

  LifeCycle.mark(LifeCyclePhase.Three)

  Performance.mark(PerformanceMarkerType.WillLoadColorTheme)
  await ColorTheme.hydrate()
  Performance.mark(PerformanceMarkerType.DidLoadColorTheme)

  LifeCycle.mark(LifeCyclePhase.Four)

  if (isApplicationHost) {
    await Languages.hydrate(platform, assetDir)
    await IconTheme.hydrate(platform, assetDir)
    Application.markHostReady()
    LifeCycle.mark(LifeCyclePhase.Fifteen)
    return
  }

  Performance.mark(PerformanceMarkerType.WillShowLayout)
  const layout = ViewletManager.create(ViewletModule.load, ViewletModuleId.Layout, 0, '', 0, 0, 0, 0)
  layout.uid = Id.create()
  const { uid } = layout
  const layoutState = canDeferRemoteSsh ? startupLayout : cpuProfile ? undefined : await SaveState.getSavedViewletState(ViewletModuleId.Layout)
  const loadCommands = await ViewletManager.load(
    {
      getModule: ViewletModule.load,
      id: ViewletModuleId.Layout,
      type: 0,
      // @ts-ignore
      uri: '',
      show: false,
      focus: false,
      uid,
    },
    false,
    false,
    { ...initData, ...layoutState, restore: restoreLayout && !isTestRun, detachedEditor, initialLayoutMode },
  )
  const commands = loadCommands.filter((command) => command[0] !== 'Viewlet.setDom2')

  // TODO add back placeholder rendering
  // const layoutModule = ViewletStates.getInstance(ViewletModuleId.Layout)
  // const placeholderCommands = layoutModule.factory.getInitialPlaceholderCommands(layoutModule.state)
  // commands.push(...placeholderCommands)
  commands.push(['Viewlet.appendToBody', uid])
  await RendererProcess.invoke('Viewlet.executeCommands', commands)
  if (authState) {
    await Command.execute('Layout.setAuthState', authState)
  }
  // await Layout.hydrate(initData)
  Performance.mark(PerformanceMarkerType.DidShowLayout)

  Performance.mark(PerformanceMarkerType.WillLoadLanguages)
  await Languages.hydrate(platform, assetDir)
  Performance.mark(PerformanceMarkerType.DidLoadLanguages)

  LifeCycle.mark(LifeCyclePhase.Five)

  await Promise.all(actions.map((action) => action(platform, assetDir)))
  if (detachedEditor) {
    await DetachedEditor.openTransferredEditor(initData.Location.href)
    return
  }
  await OpenInitialUri.openInitialUri(initData.Location.href)
  if (cpuProfile) {
    await StartupCpuProfile.complete()
    return
  }
  await OnLoadCommands.run(assetDir, platform)
  await CleanUpWorkersAfterLoad.cleanUpWorkersAfterLoad()

  const cleanupEnabled = Preferences.get('cache.cleanup.enabled') !== false
  if (CleanExpiredCacheEntries.shouldRunCleanup(initData.Location.href, isTestRun, cleanupEnabled)) {
    void CleanExpiredCacheEntries.cleanExpiredCacheEntries()
  }

  LifeCycle.mark(LifeCyclePhase.Fifteen)

  if (Workspace.isTest()) {
    await ExecuteCurrentTest.executeCurrentTest(platform, initData)
    return
  }
  Performance.mark(PerformanceMarkerType.WillLoadSaveState)
  await SaveState.hydrate()
  Performance.mark(PerformanceMarkerType.DidLoadSaveState)

  LifeCycle.mark(LifeCyclePhase.Sixteen)

  Performance.mark(PerformanceMarkerType.WillLoadRecentlyOpened)
  await RecentlyOpened.hydrate()
  Performance.mark(PerformanceMarkerType.DidLoadRecentlyOpened)

  Performance.mark(PerformanceMarkerType.WillLoadLocation)
  await Location.hydrate()
  Performance.mark(PerformanceMarkerType.DidLoadLocation)
  const { pathname } = new URL(await Location.getHref())
  const layoutToActivate = initialLayoutMode ?? (isBoardPath(pathname) ? 'board' : isChatPath(pathname) ? 'chat' : undefined)
  const initialLayoutActivationEvent =
    layoutToActivate === 'board' ? `onCommand:${boardLayoutCommand}` : layoutToActivate === 'chat' ? 'onCommand:chat2.show' : undefined
  if (initialLayoutActivationEvent) {
    await ExtensionManagement.activateByEvent(initialLayoutActivationEvent, assetDir, platform)
  }
  const watcherPromises = Promise.all([
    DevelopFileWatcher.hydrate(),
    PreferencesFileWatcher.hydrate(),
    WatchFilesForHotReload.watchFilesForHotReload(),
    WorkspaceFileWatcher.hydrate(),
  ])

  Performance.measure(PerformanceMarkerType.OpenWorkspace, PerformanceMarkerType.WillOpenWorkspace, PerformanceMarkerType.DidOpenWorkspace)
  Performance.measure(PerformanceMarkerType.LoadMain, PerformanceMarkerType.WillLoadMain, PerformanceMarkerType.DidLoadMain)
  Performance.measure(PerformanceMarkerType.LoadSideBar, PerformanceMarkerType.WillLoadSideBar, PerformanceMarkerType.DidLoadSideBar)
  Performance.measure(PerformanceMarkerType.ShowLayout, PerformanceMarkerType.WillShowLayout, PerformanceMarkerType.DidShowLayout)
  Performance.measure(PerformanceMarkerType.LoadPanel, PerformanceMarkerType.WillLoadPanel, PerformanceMarkerType.DidLoadPanel)
  Performance.measure(PerformanceMarkerType.LoadActivityBar, PerformanceMarkerType.WillLoadActivityBar, PerformanceMarkerType.DidLoadActivityBar)
  Performance.measure(PerformanceMarkerType.LoadStatusBar, PerformanceMarkerType.WillLoadStatusBar, PerformanceMarkerType.DidLoadStatusBar)
  Performance.measure(PerformanceMarkerType.LoadPreferences, PerformanceMarkerType.WillLoadPreferences, PerformanceMarkerType.DidLoadPreferences)
  Performance.measure(PerformanceMarkerType.LoadColorTheme, PerformanceMarkerType.WillLoadColorTheme, PerformanceMarkerType.DidLoadColorTheme)
  Performance.measure(PerformanceMarkerType.LoadIconTheme, PerformanceMarkerType.WillLoadIconTheme, PerformanceMarkerType.DidLoadIconTheme)

  const autoUpdate = Preferences.get('application.updateMode')
  const supportsAutoUpdate = platform === PlatformType.Electron // TODO also check if auto update is supported on this platform, e.g. windows
  if (autoUpdate && autoUpdate !== 'none' && supportsAutoUpdate) {
    try {
      await Command.execute('AutoUpdater.checkForUpdates', autoUpdate)
    } catch {
      // ignore
    }
  }

  await watcherPromises
}
