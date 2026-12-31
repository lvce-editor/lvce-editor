import * as ViewletExtensionViewStrings from '../ViewletExtensionViewStrings/ViewletExtensionViewStrings.ts'
import * as VirtualDomElements from '../VirtualDomElements/VirtualDomElements.js'
import * as VirtualDomHelpers from '../VirtualDomHelpers/VirtualDomHelpers.js'

const getReopenButtonDom = (): readonly unknown[] => {
  return [
    {
      childCount: 1,
      className: 'Button ButtonSecondary',
      name: 'reopenWithTextEditor',
      onClick: 'handleClickReopenWithTextEditor',
      type: VirtualDomElements.Button,
    },
    VirtualDomHelpers.text(ViewletExtensionViewStrings.reopenWithTextEditor()),
  ]
}

export const getUnavailableExtensionViewDom = (message: string, canReopenWithTextEditor: boolean): readonly unknown[] => {
  return [
    VirtualDomHelpers.div({ className: 'Viewlet ExtensionView ExtensionViewUnavailable' }, canReopenWithTextEditor ? 3 : 2),
    VirtualDomHelpers.div({ ariaHidden: true, className: 'ExtensionViewUnavailableIcon MaskIcon MaskIconWarning' }, 0),
    VirtualDomHelpers.div({ className: 'ExtensionViewUnavailableMessage' }, 1),
    VirtualDomHelpers.text(message),
    ...(canReopenWithTextEditor ? getReopenButtonDom() : []),
  ]
}
