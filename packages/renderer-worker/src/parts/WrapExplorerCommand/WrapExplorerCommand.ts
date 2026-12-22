import * as ExplorerViewWorker from '../ExplorerViewWorker/ExplorerViewWorker.js'

interface ExplorerCommandDependencies {
  readonly invoke: (command: string, ...args: readonly unknown[]) => Promise<unknown>
}

interface ExplorerViewState {
  readonly actionsDom: readonly unknown[]
  readonly [key: string]: unknown
  readonly title: string
  readonly uid: number
}

// The title and actions are only present when they changed since the explorer last sent them.
interface ExplorerRenderWithHeaderResult {
  readonly actionsDom?: readonly unknown[]
  readonly changed: boolean
  readonly commands: readonly unknown[]
  readonly title?: string
}

type ExplorerCommand = (state: ExplorerViewState, ...args: readonly unknown[]) => Promise<ExplorerViewState>

const defaultDependencies: ExplorerCommandDependencies = {
  invoke: ExplorerViewWorker.invoke,
}

const applyHeader = (state: ExplorerViewState, result: ExplorerRenderWithHeaderResult): ExplorerViewState => {
  const { actionsDom, title } = result
  if (actionsDom === undefined && title === undefined) {
    return state
  }
  return {
    ...state,
    actionsDom: actionsDom ?? state.actionsDom,
    title: title ?? state.title,
  }
}

export const wrapExplorerCommandWithDependencies = (key: string, dependencies: ExplorerCommandDependencies): ExplorerCommand => {
  const { invoke } = dependencies
  const fn: ExplorerCommand = async (state, ...args) => {
    const { uid } = state
    await invoke(`Explorer.${key}`, uid, ...args)
    const result = (await invoke('Explorer.renderWithHeader', uid)) as ExplorerRenderWithHeaderResult
    const updatedState = applyHeader(state, result)
    if (result.commands.length === 0) {
      return updatedState
    }
    return {
      ...updatedState,
      commands: result.commands,
    }
  }
  return fn
}

export const wrapExplorerCommand = (key: string): ExplorerCommand => {
  return wrapExplorerCommandWithDependencies(key, defaultDependencies)
}
