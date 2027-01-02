import { assetDir } from '../AssetDir/AssetDir.js'
import * as ExtensionManagementWorker from '../ExtensionManagementWorker/ExtensionManagementWorker.js'
import { getExtensionAbsolutePath } from '../GetExtensionAbsolutePath/GetExtensionAbsolutePath.js'
import { getPlatform } from '../Platform/Platform.js'

export interface ExtensionViewIframe {
  readonly csp: string
  readonly credentialless: boolean
  readonly sandbox: readonly string[]
  readonly src: string
}

export interface DomEventListener {
  readonly capture?: boolean
  readonly name: string | number
  readonly params: readonly string[]
  readonly passive?: boolean
  readonly preventDefault?: boolean
  readonly stopPropagation?: boolean
}

export interface ExtensionView {
  readonly displayName?: string
  readonly css?: string
  readonly eventListeners?: readonly DomEventListener[]
  readonly extensionId: string
  readonly icon: string
  readonly id: string
  readonly iframe?: ExtensionViewIframe
  readonly kind?: string
  readonly name?: string
  readonly placement?: 'any' | 'customLayout'
  readonly preferredLocation?: 'preview' | 'secondaryPreview' | 'secondarySideBar' | 'sideBar'
  readonly selector?: readonly string[]
  readonly showSideBarHeader?: boolean
  readonly title: string
  readonly type?: string
}

interface ManifestView {
  readonly css?: string
  readonly id?: string
}

interface ExtensionManifest {
  readonly builtin?: boolean
  readonly id?: string
  readonly isWeb?: boolean
  readonly path?: string
  readonly uri?: string
  readonly views?: readonly ManifestView[]
}

const getOrigin = (): string => {
  return globalThis.location?.origin || 'http://localhost'
}

const getManifestView = (extension: ExtensionManifest, viewId: string): ManifestView | undefined => {
  return extension.views?.find((view) => view.id === viewId)
}

const getCss = (extension: ExtensionManifest, view: ExtensionView): string => {
  const manifestView = getManifestView(extension, view.id)
  const css = manifestView?.css
  if (typeof css !== 'string' || css.length === 0) {
    return ''
  }
  return getExtensionAbsolutePath(
    extension.id || view.extensionId,
    extension.isWeb === true,
    extension.builtin === true,
    extension.path || extension.uri || '',
    css,
    getOrigin(),
    getPlatform(),
  )
}

const mergeCss = (views: readonly ExtensionView[], extensions: readonly ExtensionManifest[]): readonly ExtensionView[] => {
  return views.map((view) => {
    if (view.css) {
      return view
    }
    const extension = extensions.find((extension) => extension.id === view.extensionId)
    if (!extension) {
      return view
    }
    const css = getCss(extension, view)
    if (!css) {
      return view
    }
    return {
      ...view,
      css,
    }
  })
}

export const getExtensionViews = async (applicationId?: string): Promise<readonly ExtensionView[]> => {
  const invoke = (command: string, ...args: readonly unknown[]): Promise<any> =>
    applicationId === undefined
      ? ExtensionManagementWorker.invoke(command, ...args)
      : ExtensionManagementWorker.invoke('Extensions.invokeForApplication', applicationId, command, ...args)
  const views: readonly ExtensionView[] = await invoke('Extensions.getViews', assetDir, getPlatform())
  if (views.every((view) => view.css)) {
    return views
  }
  const extensions: readonly ExtensionManifest[] = await invoke('Extensions.getAllExtensions', assetDir, getPlatform())
  return mergeCss(views, extensions)
}

export const findExtensionView = (views: readonly ExtensionView[], idOrUri: string): ExtensionView | undefined => {
  const exactMatch = views.find((view) => view.id === idOrUri)
  if (exactMatch) {
    return exactMatch
  }
  const normalizedUri = idOrUri.toLowerCase()
  return views.find((view) => view.type === 'preview' && view.selector?.some((selector) => normalizedUri.endsWith(selector.toLowerCase())))
}

export const getExtensionView = async (idOrUri: string, applicationId?: string): Promise<ExtensionView | undefined> => {
  const views = await getExtensionViews(applicationId)
  return findExtensionView(views, idOrUri)
}
