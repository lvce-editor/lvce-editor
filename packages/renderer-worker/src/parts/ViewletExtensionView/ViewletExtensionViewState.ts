export interface ViewletExtensionViewState {
  readonly actionsDom: readonly unknown[]
  readonly applicationId?: string
  readonly commands: readonly (readonly unknown[])[]
  readonly credentialless: boolean
  readonly csp: string
  readonly css: string
  readonly cssId: string
  readonly disabled?: boolean
  readonly dom: readonly unknown[]
  readonly editorStorageKey?: string
  readonly eventListeners: readonly unknown[]
  readonly extensionId?: string
  readonly focusSelector: string
  readonly height: number
  readonly iframeReloadVersion?: number
  readonly iframeSandbox: readonly string[]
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
  readonly width: number
  readonly workbenchLayout?: 'ide' | 'ai-native'
  readonly x: number
  readonly y: number
}
