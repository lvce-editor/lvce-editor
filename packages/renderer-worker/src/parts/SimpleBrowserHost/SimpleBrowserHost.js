// Services the simple-browser-view worker cannot own: native views, child viewlets, focus, menus and storage.
import * as ApplicationRegistry from '../ApplicationRegistry/ApplicationRegistry.ts'
import * as BrowserFullWidth from '../BrowserFullWidth/BrowserFullWidth.js'
import * as ColorTheme from '../ColorTheme/ColorTheme.js'
import * as ContextMenu from '../ContextMenu/ContextMenu.js'
import * as ElectronContextMenu from '../ElectronContextMenu/ElectronContextMenu.js'
import * as ElectronWebContentsView from '../ElectronWebContentsView/ElectronWebContentsView.js'
import * as ElectronWindow from '../ElectronWindow/ElectronWindow.js'
import * as EmbedsWorker from '../EmbedsWorker/EmbedsWorker.js'
import * as ExtensionViewUrl from '../ExtensionViewUrl/ExtensionViewUrl.js'
import * as FocusState from '../FocusState/FocusState.js'
import * as GetExtensionViews from '../GetExtensionViews/GetExtensionViews.ts'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as HtmlPreviewUrl from '../HtmlPreviewUrl/HtmlPreviewUrl.js'
import * as Id from '../Id/Id.js'
import * as IndexedDbKeyValueStorage from '../IndexedDbKeyValueStorage/IndexedDbKeyValueStorage.js'
import * as OpenNativeFolder from '../OpenNativeFolder/OpenNativeFolder.js'
import * as PlatformPaths from '../PlatformPaths/PlatformPaths.js'
import * as QuickPickOpening from '../QuickPickOpening/QuickPickOpening.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as SharedProcess from '../SharedProcess/SharedProcess.js'
import * as Viewlet from '../Viewlet/Viewlet.js'
import * as ViewletManager from '../ViewletManager/ViewletManager.js'
import * as ViewletModule from '../ViewletModule/ViewletModule.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'
import * as WhenExpression from '../WhenExpression/WhenExpression.js'

const httpUrlRegex = /^https?:\/\//i

export const adoptWebContentsView = () => {
  ElectronWebContentsView.adoptWebContentsView()
}

export const createWebContentsView = (restoreId, fallThroughKeyBindings) => {
  return ElectronWebContentsView.createWebContentsView(restoreId, fallThroughKeyBindings)
}

export const disposeWebContentsView = (id) => {
  return ElectronWebContentsView.disposeWebContentsView(id)
}

export const releaseWebContentsView = () => {
  return ElectronWebContentsView.releaseWebContentsView()
}

export const invokeEmbedsWorker = (method, ...params) => {
  return EmbedsWorker.invoke(method, ...params)
}

export const invokeSharedProcess = (method, ...params) => {
  return SharedProcess.invoke(method, ...params)
}

export const invokeRendererProcess = (method, ...params) => {
  return RendererProcess.invoke(method, ...params)
}

export const focusWindow = () => {
  return ElectronWindow.focus()
}

export const getFocusKey = () => {
  return FocusState.get()
}

export const isFocusedInstance = (uid) => {
  return ViewletStates.getFocusedInstanceByType(ViewletModuleId.SimpleBrowser) === uid
}

// After entering full width, the browser only takes focus when the command palette is not opening or open.
export const shouldFocusAfterFullWidth = (uid) => {
  const applicationId = ApplicationRegistry.getOwner(uid)
  const palette = ViewletStates.getInstance(ViewletModuleId.QuickPick, applicationId)
  return !QuickPickOpening.isOpening(applicationId) && !palette && FocusState.get() !== WhenExpression.FocusQuickPickInput
}

export const setTabDragging = async (uid, isDraggingTab) => {
  const layout = ViewletStates.getInstance(ViewletModuleId.Layout, ApplicationRegistry.getOwner(uid))
  if (!layout) {
    return
  }
  await Viewlet.executeViewletCommand(layout.state.uid, isDraggingTab ? 'beginBrowserTabDrag' : 'endBrowserTabDrag', uid)
}

export const emitTitleUpdated = (uid, title) => {
  return GlobalEventBus.emitEvent('titleUpdated', uid, title)
}

export const disposeFullWidth = (uid) => {
  return BrowserFullWidth.handleDispose(uid)
}

export const getColorThemeCss = () => {
  return ColorTheme.getColorThemeCss()
}

export const getExtensionView = async (viewId) => {
  const view = await GetExtensionViews.getExtensionView(viewId)
  if (!view) {
    return undefined
  }
  return { title: view.title || '' }
}

export const getKeyValue = (key) => {
  return IndexedDbKeyValueStorage.get(key)
}

export const setKeyValue = (key, value) => {
  return IndexedDbKeyValueStorage.set(key, value)
}

const getPreviewModule = (iframeSrc) => {
  if (httpUrlRegex.test(iframeSrc)) {
    return { moduleId: ViewletModuleId.ExtensionView, uri: `browser-iframe:///${encodeURIComponent(iframeSrc)}` }
  }
  if (ExtensionViewUrl.isExtensionViewUrl(iframeSrc)) {
    return { moduleId: ViewletModuleId.ExtensionView, uri: ExtensionViewUrl.decode(iframeSrc) }
  }
  return { moduleId: 'Preview', uri: HtmlPreviewUrl.decode(iframeSrc) }
}

// Loads the child viewlet that renders an html preview, extension view or (web) http page inside a tab.
export const materializePreview = async (parentUid, iframeSrc, bounds) => {
  const uid = Id.create()
  const { moduleId, uri } = getPreviewModule(iframeSrc)
  if (httpUrlRegex.test(iframeSrc)) {
    // Functional event hosts start with an empty renderer factory; the iframe command lives in this module.
    await RendererProcess.invoke('Viewlet.loadModule', ViewletModuleId.ExtensionView)
  }
  const commands = await ViewletManager.load({
    type: 0,
    id: moduleId,
    uid,
    uri,
    parentUid,
    show: false,
    getModule: ViewletModule.load,
    ...bounds,
  })
  await RendererProcess.invoke('Viewlet.sendMultiple', commands)
  const childState = ViewletStates.getInstance(uid)?.state
  return { previewUid: uid, title: childState?.title || '' }
}

export const disposePreview = (previewUid) => {
  return Viewlet.dispose(previewUid)
}

export const resizePreviews = async (previewUids, bounds) => {
  const commands = await Promise.all(previewUids.map((previewUid) => Viewlet.resize(previewUid, bounds)))
  if (commands.length > 0) {
    await RendererProcess.invoke('Viewlet.sendMultiple', commands.flat())
  }
}

export const reloadPreview = async (previewUid, iframeSrc) => {
  if (httpUrlRegex.test(iframeSrc)) {
    await Viewlet.executeViewletCommand(previewUid, 'reloadBrowserIframe')
    return
  }
  await Viewlet.executeViewletCommand(previewUid, 'setUri', HtmlPreviewUrl.decode(iframeSrc))
}

export const openBrowserContextMenu = (x, y, entries, browserViewId) => {
  return ElectronContextMenu.openBrowserContextMenu(x, y, entries, browserViewId)
}

export const showContextMenuBelow = (uid, menuId, x, y, ...args) => {
  return ContextMenu.show2Below(uid, menuId, x, y, ...args)
}

export const openDownloads = async () => {
  const downloadsFolder = await PlatformPaths.getDownloadDir()
  await OpenNativeFolder.openNativeFolder(downloadsFolder)
}
