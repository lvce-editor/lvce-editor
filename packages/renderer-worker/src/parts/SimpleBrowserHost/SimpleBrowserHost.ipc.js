import * as SimpleBrowserHost from './SimpleBrowserHost.js'

export const name = 'SimpleBrowserHost'

export const Commands = {
  adoptWebContentsView: SimpleBrowserHost.adoptWebContentsView,
  createWebContentsView: SimpleBrowserHost.createWebContentsView,
  disposeFullWidth: SimpleBrowserHost.disposeFullWidth,
  disposePreview: SimpleBrowserHost.disposePreview,
  disposeWebContentsView: SimpleBrowserHost.disposeWebContentsView,
  emitTitleUpdated: SimpleBrowserHost.emitTitleUpdated,
  focusWindow: SimpleBrowserHost.focusWindow,
  getColorThemeCss: SimpleBrowserHost.getColorThemeCss,
  getExtensionView: SimpleBrowserHost.getExtensionView,
  getFocusKey: SimpleBrowserHost.getFocusKey,
  getKeyValue: SimpleBrowserHost.getKeyValue,
  invokeEmbedsWorker: SimpleBrowserHost.invokeEmbedsWorker,
  invokeRendererProcess: SimpleBrowserHost.invokeRendererProcess,
  invokeSharedProcess: SimpleBrowserHost.invokeSharedProcess,
  isFocusedInstance: SimpleBrowserHost.isFocusedInstance,
  materializePreview: SimpleBrowserHost.materializePreview,
  openBrowserContextMenu: SimpleBrowserHost.openBrowserContextMenu,
  openDownloads: SimpleBrowserHost.openDownloads,
  releaseWebContentsView: SimpleBrowserHost.releaseWebContentsView,
  reloadPreview: SimpleBrowserHost.reloadPreview,
  resizePreviews: SimpleBrowserHost.resizePreviews,
  setKeyValue: SimpleBrowserHost.setKeyValue,
  setTabDragging: SimpleBrowserHost.setTabDragging,
  shouldFocusAfterFullWidth: SimpleBrowserHost.shouldFocusAfterFullWidth,
  showContextMenuBelow: SimpleBrowserHost.showContextMenuBelow,
}
