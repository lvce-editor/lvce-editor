import type { ViewletWebViewState } from './ViewletWebViewState.ts'
import { assetDir } from '../AssetDir/AssetDir.js'
import * as GetRealUri from '../GetRealUri/GetRealUri.js'
import * as IframeWorker from '../IframeWorker/IframeWorker.js'
import { getPlatform } from '../Platform/Platform.js'
import * as Scheme from '../Scheme/Scheme.ts'

export const create = (id: number, uri: string, x: number, y: number, width: number, height: number): ViewletWebViewState => {
  return {
    assetDir: assetDir,
    commands: [],
    credentialless: true,
    csp: '',
    height,
    id,
    iframeSrc: '',
    origin: '',
    platform: getPlatform(),
    portId: 0,
    previewServerId: 1,
    sandbox: [],
    srcDoc: '',
    uri,
    webViewScheme: Scheme.WebView,
    width,
    x: x - 1,
    y,
  }
}

export const loadContent = async (state: ViewletWebViewState): Promise<ViewletWebViewState> => {
  const savedState = {}
  const realUri = await GetRealUri.getRealUri(state.uri)
  await IframeWorker.invoke(
    'WebView.create4',
    state.id,
    realUri,
    state.x,
    state.y,
    state.width,
    state.height,
    state.platform,
    state.assetDir,
    state.webViewScheme,
  )
  await IframeWorker.invoke('WebView.loadContent', state.id, savedState)
  const diffResult = await IframeWorker.invoke('WebView.diff2', state.id)
  const commands = await IframeWorker.invoke('WebView.render2', state.id, diffResult)
  return {
    ...state,
    commands,
  }
}

export const hasFunctionalResize = true

export const resize = (state, dimensions) => {
  return {
    ...state,
    ...dimensions,
  }
}

export const dispose = async (state) => {
  return state
}
