import type { EditorErrorInfoAction } from '../EditorErrorInfoAction/EditorErrorInfoAction.ts'

export interface EditorErrorInfo {
  readonly actions: readonly EditorErrorInfoAction[]
  readonly message: string
  readonly type: number
}
