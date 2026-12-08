import * as Browser from '../Browser/Browser.js'
import * as Command from '../Command/Command.js'
import * as IsAbortError from '../IsAbortError/IsAbortError.js'
import { VError } from '../VError/VError.js'

const isDirectoryPickerNotSupportedError = (error) => {
  return error instanceof Error && error.message === 'showDirectoryPicker not supported on this browser'
}

export const openFolder = async () => {
  try {
    const result = await Command.execute('FilePicker.showDirectoryPicker', {
      startIn: 'pictures',
      mode: 'readwrite',
    })
    const uri = `html:///${result.name}`
    await Command.execute('PersistentFileHandle.addHandle', uri, result)
    await Command.execute('Workspace.setPath', uri)
  } catch (error) {
    if (IsAbortError.isAbortError(error)) {
      return
    }
    if (isDirectoryPickerNotSupportedError(error)) {
      const browserName = Browser.getBrowserName()
      const message = browserName
        ? `${browserName} doesn't support opening local folders.`
        : "Your browser doesn't support opening local folders."
      const title = browserName
        ? `Open folders is unsupported on ${browserName}`
        : 'Open folders is unsupported on this browser'
      await Command.execute('Dialog.showWarning', {
        message,
        title,
      })
      return
    }
    throw new VError(error, 'Failed to open folder')
  }
}
