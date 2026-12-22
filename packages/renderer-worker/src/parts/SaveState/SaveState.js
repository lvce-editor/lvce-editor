import * as GetViewletStorageKey from '../GetViewletStorageKey/GetViewletStorageKey.js'
import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as InstanceStorage from '../InstanceStorage/InstanceStorage.js'
import * as Preferences from '../Preferences/Preferences.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as SavedStateSnapshot from '../SavedStateSnapshot/SavedStateSnapshot.js'
import * as SaveWorkspaceViewletStates from '../SaveWorkspaceViewletStates/SaveWorkspaceViewletStates.js'
import * as SerializeViewlet from '../SerializeViewlet/SerializeViewlet.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'
import * as Workspace from '../Workspace/Workspace.js'

const getStorageKey = (viewletId) => {
  return GetViewletStorageKey.getViewletStorageKey(viewletId, Workspace.getWorkspaceUri())
}

const getStorageId = (id) => {
  const instance = ViewletStates.getInstance(id)
  return instance?.factory.getStorageKey?.(instance.state) ?? id
}

/**
 * Collects the state of an instance and its children, so that it can be saved with one message
 */
const collectStates = async (states, instanceId, storageId) => {
  const instance = ViewletStates.getInstance(instanceId)
  const applicationId = ApplicationRegistry.getOwner(instance?.state.uid)
  const savedState = await SerializeViewlet.serializeInstance(instance)
  if (savedState === undefined) {
    return
  }
  if (applicationId !== undefined && ApplicationRegistry.getOwner(instance.state.uid) !== applicationId) {
    return
  }
  states.push({ applicationId, storageId, storageKey: getStorageKey(storageId), savedState })
  if (instance && instance.factory.saveChildState) {
    const childIds = instance.factory.saveChildState(instance.state)
    const results = await Promise.allSettled(childIds.map((childId) => collectStates(states, childId, getStorageId(childId))))
    for (const result of results) {
      if (result.status === 'rejected') {
        throw result.reason
      }
    }
  }
}

const writeStates = async (states) => {
  const instances = Object.create(null)
  const promises = []
  for (const { applicationId, savedState, storageId, storageKey } of states) {
    if (applicationId === undefined) {
      instances[storageKey] = savedState
    } else {
      promises.push(ApplicationRegistry.setSavedState(applicationId, storageId, savedState))
    }
  }
  if (Object.keys(instances).length > 0) {
    promises.push(InstanceStorage.setJsonObjects(instances))
  }
  await Promise.all(promises)
}

const saveViewletStateAs = async (instanceId, storageId) => {
  const states = []
  try {
    await collectStates(states, instanceId, storageId)
  } finally {
    // a view that cannot be serialized must not prevent the other states from being saved
    await writeStates(states)
  }
}

export const saveViewletState = async (id) => {
  return saveViewletStateAs(id, getStorageId(id))
}

export const saveViewletStateWithStorageId = async (instanceId, storageId) => {
  return saveViewletStateAs(instanceId, storageId)
}

export const hydrate = async () => {
  GlobalEventBus.addListener('workspace.beforeChange', SaveWorkspaceViewletStates.saveWorkspaceViewletStates)
  // TODO should set up listener in renderer process
  if (!Preferences.get('workbench.saveStateOnVisibilityChange')) {
    console.info('[info] not saving state on visibility change - disabled by settings')
    return
  }
  await RendererProcess.invoke('Window.onVisibilityChange')
}

/**
 * @param {string | number} viewletId
 * @param {string=} applicationId
 * @returns {Promise<any>}
 */
export const getSavedViewletState = async (viewletId, applicationId = undefined) => {
  if (applicationId !== undefined) {
    return ApplicationRegistry.getSavedState(applicationId, viewletId)
  }
  return InstanceStorage.getJson(getStorageKey(viewletId))
}

/**
 * Like getSavedViewletState, but reads the state of all given views with one message
 * the first time it is called for a workspace change.
 * @param {string} viewletId
 * @param {readonly string[]} viewletIds
 * @returns {Promise<any>}
 */
export const getSavedViewletStateAfterWorkspaceChange = async (viewletId, viewletIds) => {
  return SavedStateSnapshot.getJson(Workspace.getChangeEventId(), getStorageKey(viewletId), viewletIds.map(getStorageKey))
}

export * from '../HandleVisibilityChange/HandleVisibilityChange.js'
