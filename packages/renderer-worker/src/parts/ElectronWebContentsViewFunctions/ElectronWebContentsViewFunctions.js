import * as SharedProcess from '../SharedProcess/SharedProcess.js'
import * as EmbedsWorker from '../EmbedsWorker/EmbedsWorker.js'
import * as GetWindowZoomLevel from '../GetWindowZoomLevel/GetWindowZoomLevel.js'

export const resizeWebContentsView = async (id, x, y, width, height) => {
  const zoomLevel = await GetWindowZoomLevel.getWindowZoomLevel()
  const zoomValue = 1.2 ** zoomLevel
  const modifiedWidth = Math.round(width * zoomValue)
  const modifiedHeight = Math.round(height * zoomValue)
  return EmbedsWorker.invoke(
    'ElectronWebContentsView.resizeWebContentsView',
    id,
    Math.round(x * zoomValue),
    Math.round(y * zoomValue),
    modifiedWidth,
    modifiedHeight,
  )
}

export const setIframeSrc = async (id, iframeSrc) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.setIframeSrc', id, iframeSrc)
}

export const setAudioMuted = (id, muted) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.setAudioMuted', id, muted)
}

export const focus = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.focus', id)
}

export const openDevtools = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.openDevtools', id)
}

export const toggleDevTools = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.toggleDevTools', id)
}

export const setZoomLevel = (id, zoomLevel) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.setZoomLevel', id, zoomLevel)
}

export const reload = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.reload', id)
}

export const forward = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.forward', id)
}

export const backward = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.backward', id)
}

export const cancelNavigation = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.cancelNavigation', id)
}

export const capturePage = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.capturePage', id)
}

export const show = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.show', id)
}

export const hide = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.hide', id)
}

export const inspectElement = (id, x, y) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.inspectElement', id, x, y)
}

export const copyImageAt = (id, x, y) => {
  return SharedProcess.invoke('ElectronContextMenu.copyImage', id, x, y)
}

export const setFallthroughKeyBindings = (id, fallthroughKeyBindings) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.setFallthroughKeyBindings', id, fallthroughKeyBindings)
}

export const getStats = (id, includeMemory = false) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.getStats', id, includeMemory)
}

export const getDomTree = (id) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.getDomTree', id)
}

export const insertJavaScript = (id, code, userGesture = false) => {
  return EmbedsWorker.invoke('ElectronWebContentsView.insertJavaScript', id, code, userGesture)
}

export const passwords = (id, action) => EmbedsWorker.invoke('ElectronWebContentsView.passwords', id, action)

export const acceptLogin = (requestId, username, password) =>
  EmbedsWorker.invoke('ElectronWebContentsView.acceptLogin', requestId, username, password)

export const cancelLogin = (requestId) => EmbedsWorker.invoke('ElectronWebContentsView.cancelLogin', requestId)
