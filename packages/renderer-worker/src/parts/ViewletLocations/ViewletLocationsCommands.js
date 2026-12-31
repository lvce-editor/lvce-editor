import * as ContextMenu from '../ContextMenu/ContextMenu.js'
import * as MenuEntryId from '../MenuEntryId/MenuEntryId.js'
import * as ViewletLocations from './ViewletLocations.js'
import * as ReferencesWorker from '../ReferencesWorker/ReferencesWorker.js'
import { wrapReferencesCommand } from '../WrapReferencesCommand/WrapReferencesCommand.ts'

export const Commands = {}

export const getCommands = async () => {
  const commands = await ReferencesWorker.invoke('References.getCommandIds')
  for (const command of commands) {
    Commands[command] = wrapReferencesCommand(command)
  }
  // the worker focuses the right clicked row; then the menu for that row opens at the pointer
  const focusRow = wrapReferencesCommand('handleContextMenu')
  Commands.handleContextMenu = async (state, dataIndex, x, y) => {
    const newState = await focusRow(state, dataIndex, x, y)
    await ContextMenu.show2(state.uid, MenuEntryId.References, x, y, dataIndex)
    return newState
  }
  Commands['hotReload'] = ViewletLocations.hotReload
  return Commands
}
