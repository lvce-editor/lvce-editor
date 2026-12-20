import * as Command from '../Command/Command.js'
import * as GetOrCreateWorker from '../GetOrCreateWorker/GetOrCreateWorker.js'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as LaunchExtensionManagementWorker from '../LaunchExtensionManagementWorker/LaunchExtensionManagementWorker.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

const { invoke, invokeAndTransfer, restart } = GetOrCreateWorker.getOrCreateWorker(LaunchExtensionManagementWorker.launchExtensionManagementWorker)

export { invoke, invokeAndTransfer, restart }

const disposeAllRuntimes = () => {
  return invoke('Extensions.disposeAllRuntimes')
}

const recreateExtensionViews = async () => {
  if (!ViewletStates.getInstance('Layout')) {
    return
  }
  try {
    await Command.execute('Layout.handleExtensionRuntimesDisposed')
  } catch (error) {
    console.warn(`[renderer-worker] Failed to recreate extension views after the workspace changed: ${error}`)
  }
}

// The runtimes disposed before the change leave their open views without an instance.
// Create them again in the background, so that a slow view does not hold up the change.
const handleWorkspaceChange = () => {
  void recreateExtensionViews()
}

const handleFileChanges = (changes) => invoke('Extensions.handleFileChanges', changes)

export const hydrate = () => {
  GlobalEventBus.addListener('fileSystem.changed', handleFileChanges)
  GlobalEventBus.addListener('workspace.beforeChange', disposeAllRuntimes)
  GlobalEventBus.addListener('workspace.change', handleWorkspaceChange)
}
