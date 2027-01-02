import * as Command from '../Command/Command.js'
import * as GetOrCreateWorker from '../GetOrCreateWorker/GetOrCreateWorker.js'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as LaunchExtensionManagementWorker from '../LaunchExtensionManagementWorker/LaunchExtensionManagementWorker.js'
import * as Preferences from '../Preferences/Preferences.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

const { invoke, invokeAndTransfer, isCreated, restart } = GetOrCreateWorker.getOrCreateWorker(
  LaunchExtensionManagementWorker.launchExtensionManagementWorker,
)

export { invoke, invokeAndTransfer, isCreated, restart }

const vsCodeCompatibilitySettingId = 'extensionHost.vscodeCompatibility'

// Unknown or non-string values count as "off", as in the extension management worker.
const normalizeVsCodeCompatibilitySetting = (value) => (value === 'on' ? 'on' : 'off')

const vsCodeCompatibilityState = {
  setting: 'off',
}

const handleVsCodeCompatibilitySettingChanged = async () => {
  const setting = normalizeVsCodeCompatibilitySetting(Preferences.get(vsCodeCompatibilitySettingId))
  if (setting === vsCodeCompatibilityState.setting) {
    return
  }
  vsCodeCompatibilityState.setting = setting
  // Unrelated changes and a setting change without a running worker send nothing; a worker that starts later reads the setting itself.
  if (!isCreated()) {
    return
  }
  try {
    await invoke('Extensions.handleVsCodeCompatibilitySettingChanged')
  } catch {
    // The worker recomputes on its next invalidation or query.
  }
}

// Called after preferences are loaded, so the initial value is known.
export const hydrateVsCodeCompatibilitySetting = () => {
  vsCodeCompatibilityState.setting = normalizeVsCodeCompatibilitySetting(Preferences.get(vsCodeCompatibilitySettingId))
  GlobalEventBus.addListener('preferences.changed', handleVsCodeCompatibilitySettingChanged)
}

const disposeAllRuntimes = () => {
  return invoke('Extensions.disposeAllRuntimes')
}

// Instances can be registered under several keys.
const getExtensionViewUids = () => {
  const uids = Object.values(ViewletStates.getAllInstances())
    .filter((instance) => instance?.moduleId === ViewletModuleId.ExtensionView)
    .map((instance) => instance.state.uid)
  return [...new Set(uids)]
}

const recreateExtensionView = async (uid) => {
  try {
    // Runs in the command queue of the view, after its pending events.
    await Command.execute('Viewlet.executeViewletCommand', uid, 'handleExtensionRuntimesDisposed')
  } catch (error) {
    console.warn(`[renderer-worker] Failed to recreate extension view ${uid} after the workspace changed: ${error}`)
  }
}

// The runtimes disposed before the change leave their open views without an instance.
// Create them again in the background, so that a slow view does not hold up the change.
const handleWorkspaceChange = () => {
  for (const uid of getExtensionViewUids()) {
    void recreateExtensionView(uid)
  }
}

const handleFileChanges = (changes) => invoke('Extensions.handleFileChanges', changes)

export const hydrate = () => {
  GlobalEventBus.addListener('fileSystem.changed', handleFileChanges)
  GlobalEventBus.addListener('workspace.beforeChange', disposeAllRuntimes)
  GlobalEventBus.addListener('workspace.change', handleWorkspaceChange)
}
