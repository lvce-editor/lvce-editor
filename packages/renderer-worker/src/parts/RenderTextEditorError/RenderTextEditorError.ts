import type { EditorErrorInfo } from '../EditorErrorInfo/EditorErrorInfo.ts'
import type { EditorErrorInfoAction } from '../EditorErrorInfoAction/EditorErrorInfoAction.ts'
import * as VirtualDomElements from '../VirtualDomElements/VirtualDomElements.js'
import { text } from '../VirtualDomHelpers/VirtualDomHelpers.js'

const getActionVirtualDom = (action: EditorErrorInfoAction) => {
  return [
    {
      childCount: 1,
      className: 'Button ButtonPrimary',
      type: VirtualDomElements.Div,
    },
    text(action.name),
  ]
}

export const renderTextEditorError = (info: EditorErrorInfo) => {
  const errorString = info.message
  return [
    {
      childCount: 2 + info.actions.length,
      className: 'Viewlet TextEditorError',
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      className: `EditorTextIcon EditorTextIconError MaskIcon MaskIconError`,
      type: VirtualDomElements.Div,
    },
    {
      childCount: 1,
      className: 'TextEditorErrorMessage',
      type: VirtualDomElements.Div,
    },
    text(errorString),
    ...info.actions.flatMap(getActionVirtualDom),
  ]
}
