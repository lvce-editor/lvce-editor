import * as WebView from '../WebView/WebView.ts'

export const name = 'WebView'

export const Commands = {
  compatExtensionHostWorkerInvoke: WebView.compat.extensionHostWorkerInvoke,
  compatExtensionHostWorkerInvokeAndTransfer: WebView.compat.extensionHostWorkerInvokeAndTransfer,
  compatRendererProcessInvoke: WebView.compat.rendererProcessInvoke,
  compatRendererProcessInvokeAndTransfer: WebView.compat.rendererProcessInvokeAndTransfer,
  compatSharedProcessInvoke: WebView.compat.sharedProcessInvoke,
  createWebViewWorkerRpc2: WebView.createWebViewWorkerRpc2,
  getEditorProviders: WebView.getEditorProviders,
  getRpcInfo: WebView.getRpcInfo,
  getSavedState: WebView.compat.getSavedState,
  getSecret: WebView.getSecret,
  getWebViewInfo: WebView.getWebViewInfo,
  getWebViewInfo2: WebView.getWebViewInfo2,
  getWebViews: WebView.compat.getWebViews,
  registerInterceptor: WebView.registerInterceptor,
  setPort: WebView.setPort,
  unregisterInterceptor: WebView.unregisterInterceptor,
}
