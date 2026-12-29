import * as AriaRoles from '../AriaRoles/AriaRoles.js'
import * as VirtualDomElements from '../VirtualDomElements/VirtualDomElements.js'
import { text } from '../VirtualDomHelpers/VirtualDomHelpers.js'

export const getAuthCallbackErrorVirtualDom = (message: string, returnUrl: string) => {
  return [
    {
      childCount: 3,
      className: 'Viewlet AuthCallbackError',
      type: VirtualDomElements.Main,
    },
    {
      childCount: 1,
      className: 'AuthCallbackErrorTitle',
      type: VirtualDomElements.H1,
    },
    text('Sign in failed'),
    {
      childCount: 1,
      className: 'AuthCallbackErrorMessage',
      role: AriaRoles.Alert,
      type: VirtualDomElements.P,
    },
    text(message),
    {
      childCount: 1,
      className: 'Button ButtonPrimary AuthCallbackErrorLink',
      href: returnUrl,
      type: VirtualDomElements.A,
    },
    text('Back to the editor'),
  ]
}
