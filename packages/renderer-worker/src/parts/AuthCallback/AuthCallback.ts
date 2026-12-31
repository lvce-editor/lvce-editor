import * as ColorTheme from '../ColorTheme/ColorTheme.js'
import * as Css from '../Css/Css.js'
import * as GetAuthCallbackErrorVirtualDom from '../GetAuthCallbackErrorVirtualDom/GetAuthCallbackErrorVirtualDom.ts'
import * as Id from '../Id/Id.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as StartupAuth from '../StartupAuth/StartupAuth.js'

const css = ['/css/parts/Button.css', '/css/parts/AuthCallbackError.css']

const loadStyles = async (): Promise<void> => {
  try {
    await Promise.all([ColorTheme.hydrate(), Css.loadCssStyleSheets(css)])
  } catch (error) {
    // The message must be shown even when it cannot be styled.
    console.warn('Failed to load styles for the auth callback page', error)
  }
}

const showError = async (message: string, returnUrl: string): Promise<void> => {
  await loadStyles()
  const uid = Id.create()
  await RendererProcess.invoke('Viewlet.executeCommands', [
    ['Viewlet.createFunctionalRoot', 'AuthCallbackError', uid, true],
    ['Viewlet.setDom2', uid, GetAuthCallbackErrorVirtualDom.getAuthCallbackErrorVirtualDom(message, returnUrl)],
    ['Viewlet.appendToBody', uid],
  ])
}

export const handleAuthCallback = async (href: string): Promise<void> => {
  const result = await StartupAuth.handleAuthCallback(href)
  if (result.type === 'redirect') {
    await RendererProcess.invoke('Open.replaceUrl', result.url)
    return
  }
  await showError(result.message, result.returnUrl)
}
