import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import { boardViewId } from '../BoardLayout/BoardLayout.js'
import * as GetActiveEditor from '../GetActiveEditor/GetActiveEditor.js'
import * as Id from '../Id/Id.js'
import * as InputSource from '../InputSource/InputSource.js'
import * as LayoutWidgets from '../LayoutWidgets/LayoutWidgets.ts'
import * as Preferences from '../Preferences/Preferences.js'
import { preloadPendingIcons } from '../PreloadPendingIcons/PreloadPendingIcons.ts'
import * as StorageKey from '../StorageKey/StorageKey.ts'
import { syncSearchEditorTitle } from '../SyncSearchEditorTitle/SyncSearchEditorTitle.js'
import * as UpdateExtensionSearchRenderState from '../UpdateExtensionSearchRenderState/UpdateExtensionSearchRenderState.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'
import { getKeyBindings as getActivityBarKeyBindings } from '../ViewletActivityBar/ViewletActivityBarKeyBindings.js'
import { getQuickPickMenuEntries as getActivityBarQuickPickMenuEntries } from '../ViewletActivityBar/ViewletActivityBarQuickPickMenuEntries.js'
import { getKeyBindings as getDiffViewKeyBindings } from '../ViewletDiffEditor2/ViewletExplorerKeyBindings.js'
import { menus as explorerMenus } from '../ViewletExplorer/ViewletExplorerMenuEntries.js'
import { getDisplayName as getExplorerDisplayName } from '../ViewletExplorer/ViewletExplorerName.js'
import { renderActions as renderExtensionActions } from '../ViewletExtensions/ViewletExtensionsRenderActions.js'
import { getKeyBindings as getProblemsKeyBindings } from '../ViewletProblems/ViewletProblemsKeyBindings.js'
import { menus as processExplorerMenus } from '../ViewletProcessExplorer/ViewletProcessExplorerMenuEntries.js'
import { resize as resizeTitleBar } from '../ViewletTitleBar/ViewletTitleBarResize.js'
import * as TitleBarMenuOverlay from '../ViewletTitleBar/TitleBarMenuOverlay.js'
import { wrapTitleBarCommand } from '../ViewletTitleBar/WrapTitleBarCommand.js'
import { wrapActivityBarCommand } from '../WrapActivityBarCommand/WrapActivityBarCommand.ts'
import { wrapDiffViewCommand } from '../WrapDiffViewCommand/WrapDiffViewCommand.ts'
import { wrapExplorerCommand } from '../WrapExplorerCommand/WrapExplorerCommand.ts'
import { wrapExtensionSearchCommand } from '../WrapExtensionSearchCommand/WrapExtensionSearchCommand.ts'
import { wrapProblemsCommand } from '../WrapProblemsCommand/WrapProblemsCommand.ts'
import { wrapProcessExplorerCommand } from '../WrapProcessExplorerCommand/WrapProcessExplorerCommand.ts'
import * as ViewletSourceControlHandleFocus from '../ViewletSourceControl/ViewletSourceControlHandleFocus.js'

export const activityBar = {
  extendModule() {
    return {
      ActivityBar: StorageKey.ActivityBar,
      getDisplayName() {
        return 'ActivityBar'
      },
      getKeyBindings: getActivityBarKeyBindings,
      getQuickPickMenuEntries: getActivityBarQuickPickMenuEntries,
    }
  },
  async transformLoadedState(state) {
    await preloadPendingIcons(state.uid)
    return state
  },
  wrapCommand: wrapActivityBarCommand,
}

export const chatDebug = {
  wrapCommand(command, _defaultWrapCommand, { worker }) {
    return async (state, ...args) => {
      const result = await worker.invoke(`ChatDebug.${command}`, state.uid, ...args)
      if (command === 'getPayload' || command === 'getResponse') {
        return result
      }
      const diff = await worker.invoke('ChatDebug.diff2', state.uid)
      const commands = await worker.invoke('ChatDebug.render2', state.uid, diff)
      if (commands.length === 0) {
        return state
      }
      return { ...state, commands }
    }
  },
}

export const componentState = {
  extendModule(_workerViewlet, { worker }) {
    return {
      getComponentState(state) {
        const { uid } = state
        return worker.invoke('ComponentState.getViewState', uid)
      },
      async setComponentState(state, componentState) {
        const { uid } = state
        await worker.invoke('ComponentState.setViewState', uid, componentState)
        return worker.invoke('ComponentState.getViewState', uid)
      },
    }
  },
}

export const diffView = {
  async afterLoadContent({ isHotReload, state, worker }) {
    if (!isHotReload && state.uri.startsWith('inline-diff://')) {
      await worker.invoke('DiffView.setDiffMode', state.uid, 'inline')
    }
  },
  extendModule() {
    return { getKeyBindings: getDiffViewKeyBindings }
  },
  wrapCommand: wrapDiffViewCommand,
}

export const explorer = {
  extendCommands(Commands, _workerViewlet, { worker }) {
    Commands.getMouseActions = async () => {
      try {
        return await worker.invoke('Explorer.getMouseActions')
      } catch {
        return []
      }
    }
  },
  extendModule(_workerViewlet, { worker }) {
    const resizeWithDependencies = async (state, dimensions, invoke) => {
      await invoke('Explorer.handleResize', state.uid, dimensions)
      const result = await invoke('Explorer.renderWithHeader', state.uid)
      if (!result.changed) {
        return state
      }
      const { actionsDom, title } = result
      return {
        ...state,
        ...dimensions,
        ...(actionsDom === undefined ? {} : { actionsDom }),
        ...(title === undefined ? {} : { title }),
        commands: result.commands,
      }
    }
    return {
      async dispose(state) {
        const GitIgnoreWatcher = await import('../GitIgnoreWatcher/GitIgnoreWatcher.js')
        await GitIgnoreWatcher.dispose(state.uid)
      },
      getDisplayName: getExplorerDisplayName,
      async getMouseActions() {
        try {
          return await worker.invoke('Explorer.getMouseActions')
        } catch {
          return []
        }
      },
      menus: explorerMenus,
      resize(state, dimensions) {
        return resizeWithDependencies(state, dimensions, worker.invoke)
      },
      resizeWithDependencies,
      restoreState(savedState) {
        return worker.invoke('Explorer.restoreState', savedState)
      },
    }
  },
  prepareHotReloadState(state) {
    return { ...state, items: [] }
  },
  wrapCommand: wrapExplorerCommand,
}

export const extensions = {
  extendCommands(Commands, workerViewlet) {
    Commands.focus = workerViewlet.focus
  },
  extendModule() {
    return {
      dispose() {},
      focus(state) {
        return {
          ...state,
          commands: [['Viewlet.focusSelector', '[name="extensions"]']],
        }
      },
      renderActions: renderExtensionActions,
      resize(state) {
        return state
      },
    }
  },
  prepareHotReloadState(state) {
    return { ...state, items: [] }
  },
  transformRenderedState(state) {
    const renderState = UpdateExtensionSearchRenderState.updateExtensionSearchRenderState(state, state.commands)
    return {
      ...renderState,
      title: renderState.title || 'Extensions: Installed',
    }
  },
  wrapCommand: wrapExtensionSearchCommand,
}

export const preview = {
  extendModule() {
    return {
      decrement(state) {
        return { ...state, count: state.count - 1 }
      },
      increment(state) {
        return { ...state, count: state.count + 1 }
      },
    }
  },
  prepareLoadState(state, { isHotReload }) {
    if (isHotReload) {
      return state
    }
    const layoutState = ViewletStates.getState(ViewletModuleId.Layout)
    return { ...state, uri: state.uri || layoutState?.previewUri }
  },
  wrapCommand(command, defaultWrapCommand, { worker }) {
    if (command !== 'getRuntimeDiagnostics') {
      return defaultWrapCommand(command)
    }
    const getRuntimeDiagnostics = (state) => {
      const { uid } = state
      return worker.invoke('Preview.getRuntimeDiagnostics', uid)
    }
    getRuntimeDiagnostics.returnValue = true
    return getRuntimeDiagnostics
  },
}

export const problems = {
  async afterLoadContent({ context, state, worker }) {
    if (context.applicationId !== undefined) {
      const activeUri = await GetActiveEditor.getActiveUri(context.applicationId)
      await worker.invoke('Problems.handleActiveEditorChange', state.uid, activeUri)
    }
  },
  extendModule(_workerViewlet, { worker }) {
    const resizeWithDependencies = async (state, dimensions, invoke) => {
      await invoke('Problems.resize', state.uid, dimensions)
      const diff = await invoke('Problems.diff2', state.uid)
      const commands = await invoke('Problems.render2', state.uid, diff)
      return { ...state, ...dimensions, commands }
    }
    return {
      getBadgeCount() {
        return 0
      },
      getKeyBindings: getProblemsKeyBindings,
      resize(state, dimensions) {
        return resizeWithDependencies(state, dimensions, worker.invoke)
      },
      resizeWithDependencies,
    }
  },
  wrapCommand: wrapProblemsCommand,
}

export const sourceControl = {
  wrapCommand(command, defaultWrapCommand) {
    const wrappedCommand = defaultWrapCommand(command)
    if (command !== 'handleFocus') {
      return wrappedCommand
    }
    return async (state, ...args) => {
      const focusedState = await ViewletSourceControlHandleFocus.handleFocus(state)
      return wrappedCommand(focusedState, ...args)
    }
  },
}

export const processExplorer = {
  extendModule() {
    return { menus: processExplorerMenus }
  },
  wrapCommand: wrapProcessExplorerCommand,
}

export const quickPick = {
  extendCommands(Commands) {
    // Custom inputs resolve in the renderer; the worker's callback command
    // must not replace QuickPick.executeCallback with a view command.
    delete Commands.executeCallback
  },
  extendModule(_workerViewlet, { worker }) {
    return {
      dispose(state) {
        return state
      },
      async handleIconThemeChange(state) {
        await worker.invoke('QuickPick.setDeltaY', state.uid, state.deltaY, true)
        const diff = await worker.invoke('QuickPick.diff2', state.uid)
        const commands = await worker.invoke('QuickPick.render2', state.uid, diff)
        return { ...state, commands }
      },
      saveState() {
        return {}
      },
    }
  },
  transformState(state) {
    const { uid } = state
    const applicationId = ApplicationRegistry.getOwner(uid)
    const { aiNativeLayout, sideBarView } = ViewletStates.getInstance(ViewletModuleId.Layout, applicationId)?.state || {}
    const aiNativeView = sideBarView === boardViewId ? 'board' : 'chat'
    return {
      ...state,
      commandPaletteLayout: aiNativeLayout ? aiNativeView : 'ide',
      inputSource: InputSource.User,
      recentPickIds: new Map(),
    }
  },
}

export const settings = {
  wrapCommand(command, _defaultWrapCommand, { worker }) {
    return async (state, ...args) => {
      await worker.invoke(`Settings.${command}`, state.uid, ...args)
      const diff = await worker.invoke('Settings.diff2', state.uid)
      if (diff.length === 0) {
        return state
      }
      const commands = await worker.invoke('Settings.render2', state.uid, diff)
      const actionsDom = await worker.invoke('Settings.renderActions', state.uid)
      if (commands.length === 0) {
        return state
      }
      const latestState = ViewletStates.getState(ViewletModuleId.Settings)
      return { ...latestState, actionsDom, commands }
    }
  },
}

export const textSearch = {
  serializeCommands: true,
  serializeRenderPipelines: true,
  extendCommands(Commands, workerViewlet) {
    Commands.focus = workerViewlet.focus
  },
  extendModule(_workerViewlet, { wrapCommand }) {
    return {
      dispose(state) {
        return { ...state }
      },
      focus(state) {
        return {
          ...state,
          commands: [['Viewlet.focusSelector', '[name="SearchValue"]']],
        }
      },
      wrapTextSearchCommand: wrapCommand,
    }
  },
  transformState(state) {
    return {
      ...state,
      isSearchEditor: state.uri.startsWith('search-editor://'),
    }
  },
  wrapCommand(command, _defaultWrapCommand, { context, createRenderInvocation, enqueueRender, worker }) {
    return async (state, ...args) => {
      const commandArgs = command === 'handleWorkspaceChange' ? [context.workspaceUri] : args
      await worker.invoke(`TextSearch.${command}`, state.uid, ...commandArgs)
      const invocation = createRenderInvocation(state.uid)
      return enqueueRender(state.uid, async () => {
        try {
          if (!invocation.isLatest()) {
            return state
          }
          const diff = await worker.invoke('TextSearch.diff2', state.uid, ...args)
          // Titles follow the query. Sync inside the render queue so titles arrive in command order.
          syncSearchEditorTitle(state, worker).catch((error) => {
            console.error(error)
          })
          if (diff.length === 0) {
            return state
          }
          const commands = await worker.invoke('TextSearch.render2', state.uid, diff)
          const actionsDom = await worker.invoke('TextSearch.renderActions', state.uid)
          const latestState = ViewletStates.getByUid(state.uid)?.state || state
          return { ...latestState, actionsDom, commands }
        } finally {
          invocation.finish()
        }
      })
    }
  },
}

export const titleBar = {
  prepareLoadState(state) {
    const { menuUid, uid } = state
    return { ...state, menuUid: menuUid || Id.create(), menuRevision: LayoutWidgets.getNextRevision(uid) }
  },
  async afterLoadContent({ state, worker }) {
    if (Preferences.get('window.titleBarless.enabled') === true) {
      await worker.invoke('TitleBar.setShowSideBarThings', state.uid, false)
    }
  },
  extendModule() {
    return {
      afterRender: TitleBarMenuOverlay.afterRender,
      handleFocusChange(state, isFocused) {
        return { ...state, isFocused }
      },
      resize: resizeTitleBar,
    }
  },
  prepareHotReloadState(state) {
    return { ...state, items: [] }
  },
  transformLoadedState(state, { isHotReload }) {
    if (isHotReload) {
      return state
    }
    return {
      ...state,
      isFocused: true,
      titleBarTitleEnabled: Preferences.get('titleBar.titleEnabled') ?? false,
    }
  },
  transformRenderedState: TitleBarMenuOverlay.reconcile,
  transformState(state) {
    return {
      ...state,
      controlsOverlayEnabled: Preferences.get('window.controlsOverlay.enabled') === true && Preferences.get('window.titleBarless.enabled') !== true,
      showSideBarThings: Preferences.get('window.titleBarless.enabled') !== true,
      titleBarStyleCustom: Preferences.get('window.titleBarStyle') === 'custom' || Preferences.get('window.titleBarless.enabled') === true,
    }
  },
  wrapCommand: wrapTitleBarCommand,
}

const setSideBarChildTitle = async (uid, childUid, title) => {
  const Viewlet = await import('../Viewlet/Viewlet.js')
  await Viewlet.executeViewletCommand(uid, 'setChildTitle', childUid, title)
}

export const panelSideBar = {
  extendModule() {
    return {
      getOwnedViewletIds(state) {
        return state.childUid > 0 ? [state.childUid] : []
      },
      // Views report title changes synchronously while rendering; the worker updates the side bar header afterwards.
      handleChildTitleChange(state, childUid, title) {
        void setSideBarChildTitle(state.uid, childUid, title).catch((error) => {
          console.error(error)
        })
      },
    }
  },
}
