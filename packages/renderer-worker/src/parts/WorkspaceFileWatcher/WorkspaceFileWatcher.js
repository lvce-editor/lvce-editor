import * as Command from '../Command/Command.js'
import * as FileWatcher from '../FileWatcher/FileWatcher.js'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as Preferences from '../Preferences/Preferences.js'
import * as Workspace from '../Workspace/Workspace.js'

const RefreshDelay = 100

let watcher
// The workspace uri that is watched or whose watcher is being registered.
let watchedUri
let watchGeneration = 0
let refreshTimeout
const changedUris = new Set()
const deletedUris = new Set()

const canWatch = (uri) => {
  return Boolean(uri) && (uri.startsWith('file://') || uri.startsWith('remote-server://'))
}

const shouldWatch = (uri) => {
  return canWatch(uri) && (uri.startsWith('remote-server://') || Preferences.get('files.workspaceWatcher.enabled') === true)
}

const isDeleteEvent = (eventName) => {
  return eventName === 'unlink' || eventName === 'unlinkDir'
}

const refresh = async () => {
  refreshTimeout = undefined
  const changed = [...changedUris]
  const deleted = [...deletedUris]
  changedUris.clear()
  deletedUris.clear()
  const changes = {}
  if (changed.length > 0) {
    changes.changed = changed
  }
  if (deleted.length > 0) {
    changes.deleted = deleted
  }
  await Promise.allSettled([Command.execute('Layout.handleWorkspaceRefresh', changes), Command.execute('Layout.refreshSourceControlBadgeCount')])
}

const scheduleRefresh = (event) => {
  if (isDeleteEvent(event.eventName)) {
    deletedUris.add(event.uri)
    changedUris.delete(event.uri)
  } else {
    changedUris.add(event.uri)
    deletedUris.delete(event.uri)
  }
  if (refreshTimeout !== undefined) {
    clearTimeout(refreshTimeout)
  }
  refreshTimeout = setTimeout(refresh, RefreshDelay)
}

const disposeWatcher = async () => {
  const generation = ++watchGeneration
  if (refreshTimeout !== undefined) clearTimeout(refreshTimeout)
  refreshTimeout = undefined
  changedUris.clear()
  deletedUris.clear()
  watchedUri = undefined
  if (!watcher) {
    return generation
  }
  const oldWatcher = watcher
  watcher = undefined
  oldWatcher.removeEventListener('watcher-event', handleEvent)
  await FileWatcher.dispose(oldWatcher)
  return generation
}

const handleEvent = (event) => {
  scheduleRefresh(event.detail)
}

export const watchWorkspace = async (workspaceUri) => {
  const generation = await disposeWatcher()
  if (generation !== watchGeneration) return
  if (!canWatch(workspaceUri)) {
    return
  }
  watchedUri = workspaceUri
  let nextWatcher
  try {
    nextWatcher = await FileWatcher.watch({
      exclude: ['.git', 'node_modules'],
      roots: [workspaceUri],
    })
  } catch (error) {
    if (generation === watchGeneration) {
      watchedUri = undefined
    }
    throw error
  }
  if (generation !== watchGeneration) {
    await FileWatcher.dispose(nextWatcher)
    return
  }
  watcher = nextWatcher
  watcher.addEventListener('watcher-event', handleEvent)
}

const handleWorkspaceChange = async () => {
  const uri = Workspace.getWorkspaceUri()
  if (shouldWatch(uri)) await watchWorkspace(uri)
  else await disposeWatcher()
  await Command.execute('Layout.refreshSourceControlBadgeCount')
}

const startWatchingAfterPreferenceChange = async (uri) => {
  try {
    await watchWorkspace(uri)
  } catch (error) {
    console.error(error)
    return
  }
  if (watchedUri !== uri) {
    return
  }
  // Pick up changes that happened while the workspace was not watched.
  await Promise.allSettled([Command.execute('Layout.handleWorkspaceRefresh', {}), Command.execute('Layout.refreshSourceControlBadgeCount')])
}

// Start or stop watching when files.workspaceWatcher.enabled changes at runtime,
// for example from the settings view or an edited settings.json.
const handlePreferencesChange = async () => {
  const uri = Workspace.getWorkspaceUri()
  if (!shouldWatch(uri)) {
    if (watchedUri !== undefined) {
      await disposeWatcher()
    }
    return
  }
  if (watchedUri === uri) {
    return
  }
  // Don't delay other preference listeners until the initial scan has finished.
  void startWatchingAfterPreferenceChange(uri)
}

export const hydrate = async () => {
  GlobalEventBus.addListener('workspace.change', handleWorkspaceChange)
  GlobalEventBus.addListener('preferences.changed', handlePreferencesChange)
  const uri = Workspace.getWorkspaceUri()
  if (shouldWatch(uri)) await watchWorkspace(uri)
}

export const dispose = async () => {
  GlobalEventBus.removeListener('workspace.change', handleWorkspaceChange)
  GlobalEventBus.removeListener('preferences.changed', handlePreferencesChange)
  if (refreshTimeout !== undefined) {
    clearTimeout(refreshTimeout)
    refreshTimeout = undefined
  }
  changedUris.clear()
  deletedUris.clear()
  await disposeWatcher()
}
