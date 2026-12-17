import type { EditorErrorInfo } from '../EditorErrorInfo/EditorErrorInfo.ts'
import * as EditorErrorType from '../EditorErrorType/EditorErrorType.ts'
import * as ErrorCodes from '../ErrorCodes/ErrorCodes.js'

const isFileNotFoundError = (error: any) => {
  return error && error.code === ErrorCodes.ENOENT
}

export const getEditorErrorInfo = (error: any, preparedMessage = ''): EditorErrorInfo => {
  if (isFileNotFoundError(error)) {
    return {
      actions: [
        {
          name: 'Create File',
        },
      ],
      message: 'The editor could not be opened because the file was not found',
      type: EditorErrorType.Error,
    }
  }
  return {
    actions: [],
    message: preparedMessage || `${error}`,
    type: EditorErrorType.Error,
  }
}
