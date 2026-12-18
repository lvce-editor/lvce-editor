// Adds the renderer-worker lifecycle hooks of the Simple Browser viewlet on top of the generic worker viewlet.
import * as Viewlet from '../Viewlet/Viewlet.js'

const visibleUids = new Set()

// Commands that return a value to the caller instead of updating the viewlet.
const returnValueCommands = new Set(['getDomTree', 'insertCss', 'insertJavaScript'])

const events = {
  'browser-view-audio-state-changed': 'handleAudioStateChanged',
  'browser-view-context-menu': 'handleContextMenu',
  'browser-view-destroyed': 'handleBrowserViewDestroyed',
  'browser-view-did-navigate': 'handleDidNavigate',
  'browser-view-download-state-changed': 'handleDownloadStateChanged',
  'browser-view-key-binding': 'handleKeyBinding',
  'browser-view-login': 'handleLogin',
  'browser-view-page-favicon-updated': 'handlePageFaviconUpdated',
  'browser-view-title-updated': 'handleTitleUpdated',
  'browser-view-will-navigate': 'handleWillNavigate',
  'browser-view-window-open': 'handleWindowOpen',
}

const pendingChildTitles = new Set()

// The viewlet manager updates both the state and the rendered state synchronously; the worker owns the tab
// titles, so the update is forwarded once as a regular viewlet command, which renders the parent afterwards.
const forwardChildTitle = (uid, childUid, title) => {
  const key = JSON.stringify([uid, childUid, title])
  if (pendingChildTitles.has(key)) {
    return
  }
  pendingChildTitles.add(key)
  queueMicrotask(() => {
    pendingChildTitles.delete(key)
    void Viewlet.executeViewletCommand(uid, 'setChildTitle', childUid, title).catch((error) => {
      console.error('[renderer-worker] Failed to update Simple Browser tab title', error)
    })
  })
}

export const serializeCommands = true

// The worker title is mirrored into `state.title` by the viewlet outputs after each render.
const renderTitle = {
  isEqual(oldState, newState) {
    return oldState.title === newState.title
  },
  apply(_oldState, newState) {
    return newState.title
  },
}

export const isVisible = (state) => visibleUids.has(state.uid)

export const getBrowserViewIds = (state) => state.hostState?.browserViewIds || []

export const getBrowserViewId = (state) => state.hostState?.browserViewId || 0

export const extendModule = (workerViewlet, { worker, wrapCommand }) => {
  const invoke = (method, state, ...args) => worker.invoke(`SimpleBrowser.${method}`, state.uid, ...args)
  const { dispose: disposeWorkerState } = workerViewlet
  return {
    Events: Object.fromEntries(Object.entries(events).map(([event, command]) => [event, wrapCommand(command)])),
    async afterRender(_oldState, newState) {
      await invoke('afterRender', newState)
    },
    getMenus: async () => {
      try {
        const ids = await worker.invoke('SimpleBrowser.getMenuIds')
        return ids.map((id) => ({
          id,
          getMenuEntries(...args) {
            return worker.invoke('SimpleBrowser.getMenuEntries', id, ...args)
          },
        }))
      } catch {
        return []
      }
    },
    async hide(state) {
      visibleUids.delete(state.uid)
      await invoke('hide', state)
    },
    isVisible,
    renderTitle,
    async resizeEffect(state) {
      await invoke('resizeEffect', state)
    },
    setChildTitle(state, childUid, title) {
      forwardChildTitle(state.uid, childUid, title)
      return state
    },
    async show(state) {
      visibleUids.add(state.uid)
      await invoke('show', state)
    },
    async dispose(state) {
      visibleUids.delete(state.uid)
      await disposeWorkerState?.(state)
    },
  }
}

// `loadContent` renders the saved tabs; `finishLoadContent` then creates the native browser view. It is queued
// synchronously, like the worker's own `loadContentLater` getter would after an RPC round trip, so that commands
// sent right after opening the browser (e.g. `SimpleBrowser.openHistory`) run on the fully loaded state.
export const extendCommands = (Commands) => {
  Commands.loadContentLater = (state) => Viewlet.executeViewletCommand(state.uid, 'finishLoadContent')
}

export const wrapCommand = (command, defaultWrapCommand, { worker }) => {
  if (!returnValueCommands.has(command)) {
    return defaultWrapCommand(command)
  }
  const getValue = (state, ...args) => worker.invoke(`SimpleBrowser.${command}`, state.uid, ...args)
  getValue.returnValue = true
  return getValue
}
