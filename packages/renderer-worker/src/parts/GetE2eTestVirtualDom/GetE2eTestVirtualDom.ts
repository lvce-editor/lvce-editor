import * as VirtualDomElements from '../VirtualDomElements/VirtualDomElements.js'

export const getE2eTestVirtualDom = (content: any) => {
  return [
    {
      childCount: 2,
      className: 'Viewlet E2eTest',
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      className: 'SashCorner',
      onPointerDown: 'handleSashCornerPointerDown',
      role: 'none',
      type: VirtualDomElements.Div,
    },
    {
      childCount: 1,
      className: 'E2eTestPreview',
      type: VirtualDomElements.Div,
    },
    {
      childCount: 0,
      className: 'E2eTestIframeWrapper',
      type: VirtualDomElements.Div,
    },
  ]
}
