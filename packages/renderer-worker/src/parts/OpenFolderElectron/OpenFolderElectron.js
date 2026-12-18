import * as Command from '../Command/Command.js'
import * as ElectronDialog from '../ElectronDialog/ElectronDialog.js'
import * as Logger from '../Logger/Logger.js'

export const openFolder = async () => {
  try {
    const uri = await ElectronDialog.showOpenDialog(
      /* title */ 'Open Folder',
      /* properties */ ['openDirectory', 'dontAddToRecent', 'showHiddenFiles'],
    )
    if (!uri) {
      return
    }
    await Command.execute(/* Workspace.setUri */ 'Workspace.setUri', /* uri */ uri)
  } catch (error) {
    const title = 'Failed to Open Folder'
    Logger.error(title, error)
    await ElectronDialog.showMessageBox({
      buttons: ['OK'],
      message: error instanceof Error ? error.message : String(error),
      title,
      type: 'error',
    }).catch((dialogError) => {
      Logger.error('Failed to show the Open Folder error dialog', dialogError)
    })
  }
}
