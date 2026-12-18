import * as Command from '../Command/Command.js'
import * as Viewlet from '../Viewlet/Viewlet.js'
import * as Workspace from '../Workspace/Workspace.js'

interface ViewletState {
  readonly currentViewletId?: string
  readonly parentUid?: number
  readonly uid: number
}

interface RevealInExplorerDependencies {
  readonly executeCommand: (command: string, ...args: readonly unknown[]) => Promise<unknown>
  readonly executeViewletCommand: (uid: number, command: string, ...args: readonly unknown[]) => Promise<void>
  readonly getAllStates: () => Record<string, ViewletState>
  readonly getWorkspaceUri: () => string
}

const defaultDependencies: RevealInExplorerDependencies = {
  executeCommand: Command.execute,
  executeViewletCommand: Viewlet.executeViewletCommand,
  getAllStates: Viewlet.getAllStates,
  getWorkspaceUri: Workspace.getUri,
}

const getExplorerUri = (uri: string, root: string): string => {
  if (!uri.startsWith('file://') || !root.startsWith('file://')) {
    return uri
  }
  // Explorer appends literal directory names to its workspace URI.
  const prefix = root.endsWith('/') ? root : root + '/'
  const decodedPrefix = prefix.replaceAll('%40', '@')
  const decodedUri = uri.replaceAll('%40', '@')
  return decodedUri.startsWith(decodedPrefix) ? prefix + decodedUri.slice(decodedPrefix.length) : uri
}

export const revealInExplorerWithDependencies = async (uri: string, dependencies: RevealInExplorerDependencies): Promise<void> => {
  const { executeCommand, executeViewletCommand, getAllStates, getWorkspaceUri } = dependencies
  await executeCommand('Layout.showSideBar', 'Explorer')
  const states = Object.values(getAllStates())
  const sideBar = states.find(({ currentViewletId }) => currentViewletId === 'Explorer')
  if (!sideBar) {
    throw new Error('Explorer sidebar not found')
  }
  const explorerUids = states.filter(({ parentUid }) => parentUid === sideBar.uid).map(({ uid }) => uid)
  if (explorerUids.length === 0) {
    throw new Error('Explorer view not found')
  }
  const explorerUid = Math.max(...explorerUids)
  await executeViewletCommand(explorerUid, 'revealItem', getExplorerUri(uri, getWorkspaceUri()))
}

export const revealInExplorer = async (uri: string): Promise<void> => {
  await revealInExplorerWithDependencies(uri, defaultDependencies)
}
