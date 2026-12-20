import * as Command from '../Command/Command.js'
import * as GetOrCreateWorker from '../GetOrCreateWorker/GetOrCreateWorker.js'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as LaunchExtensionManagementWorker from '../LaunchExtensionManagementWorker/LaunchExtensionManagementWorker.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

const { invoke, invokeAndTransfer, restart } = GetOrCreateWorker.getOrCreateWorker(LaunchExtensionManagementWorker.launchExtensionManagementWorker)

export { invoke, invokeAndTransfer, restart }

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
