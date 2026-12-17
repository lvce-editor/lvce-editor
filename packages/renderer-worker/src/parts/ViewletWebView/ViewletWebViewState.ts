export interface ViewletWebViewState {
  readonly assetDir: string
  readonly commands: readonly any[]
  readonly credentialless: boolean
  readonly csp: string
  readonly height: number
  readonly id: number
  readonly iframeSrc: string
  readonly origin: string
  readonly platform: number
  readonly portId: number
  readonly previewServerId: number
  readonly sandbox: readonly string[]
  readonly srcDoc: string // TODO remove
  readonly uri: string
  readonly webViewScheme: string
  readonly width: number
  readonly x: number
  readonly y: number
}
