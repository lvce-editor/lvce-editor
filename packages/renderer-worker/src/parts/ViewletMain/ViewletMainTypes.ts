import type { EditorGroup } from '../EditorGroup/EditorGroup.ts'

export interface MainState {
  readonly activeGroupIndex: number
  readonly focusedIndex: number
  readonly groups: readonly EditorGroup[]
}

export interface MainStateResult {
  readonly commands: any[]
  readonly newState: MainState
}
