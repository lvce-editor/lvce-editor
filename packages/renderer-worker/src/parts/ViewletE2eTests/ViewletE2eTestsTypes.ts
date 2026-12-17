export interface E2eState {
  readonly height: number
  readonly iframeOrigin: string
  readonly iframeSrc: string
  readonly index: number
  readonly portId: number
  readonly sandbox: readonly string[]
  readonly tests: readonly string[]
  readonly width: number
  readonly x: number
  readonly y: number
}
