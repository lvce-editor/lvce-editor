export interface ViewletExtensionViewState {
  readonly applicationId?: string
  readonly commands: readonly (readonly unknown[])[]
  readonly actionsDom: readonly unknown[]
  readonly css: string
  readonly cssId: string
  readonly csp: string
  readonly credentialless: boolean
  readonly disabled?: boolean
  readonly dom: readonly unknown[]
  readonly editorStorageKey?: string
  readonly eventListeners: readonly unknown[]
  readonly extensionId?: string
  readonly focusSelector: string
  readonly height: number
  readonly iframeSandbox: readonly string[]
  readonly iframeReloadVersion?: number
  readonly iframeSrc: string
  readonly kind: string
  readonly modified?: boolean
  readonly parentUid?: number
  readonly patches: readonly unknown[]
  readonly stateful: boolean
  readonly title: string
  readonly uid: number
  readonly uri: string
  readonly viewId: string
  readonly workbenchLayout?: 'ide' | 'ai-native'
  readonly width: number
  readonly x: number
  readonly y: number
}
