export interface EditorGroup {
  readonly activeIndex: number
  readonly editors: readonly any[]
  readonly focusedIndex?: number
  readonly height: number
  readonly tabsUid: number
  readonly width: number
  readonly x: number
  readonly y: number
}
