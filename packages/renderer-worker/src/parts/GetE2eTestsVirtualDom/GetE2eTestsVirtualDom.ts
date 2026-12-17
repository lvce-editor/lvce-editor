import * as ClassNames from '../ClassNames/ClassNames.js'
import * as DomEventListenerFunctions from '../DomEventListenerFunctions/DomEventListenerFunctions.js'
import * as MergeClassNames from '../MergeClassNames/MergeClassNames.js'
import * as VirtualDomElements from '../VirtualDomElements/VirtualDomElements.js'
import { text } from '../VirtualDomHelpers/VirtualDomHelpers.js'

const getTreeItemClassName = (isActive: boolean) => {
  if (isActive) {
    return MergeClassNames.mergeClassNames(ClassNames.TreeItem, ClassNames.TestActive)
  }
  return ClassNames.TreeItem
}

const getIconClass = (isActive) => {
  if (isActive) {
    return ClassNames.MaskIconDebugPause
  }
  return ClassNames.MaskIconPlay
}

const getTestDom = (test: any) => {
  const { isActive, name } = test
  const dom: any[] = []
  const iconClass = getIconClass(isActive)
  dom.push(
    {
      childCount: 2,
      className: getTreeItemClassName(isActive),
      type: VirtualDomElements.Div,
    },
    {
      ariaLabel: 'Pause',
      childCount: 1,
      className: 'InlineButton',
      type: VirtualDomElements.Button,
    },
    {
      childCount: 0,
      className: MergeClassNames.mergeClassNames(ClassNames.MaskIcon, iconClass),
      type: VirtualDomElements.I,
    },
    {
      childCount: 1,
      className: ClassNames.Label,
      type: VirtualDomElements.Span,
    },
    text(name),
  )
  return dom
}

export const getE2eTestsVirtualDom = (tests: any[]) => {
  return [
    {
      childCount: tests.length,
      className: 'Viewlet E2eTests Tree',
      onClick: DomEventListenerFunctions.HandleClickAt,
      onContextMenu: DomEventListenerFunctions.HandleContextMenu,
      type: VirtualDomElements.Div,
    },
    ...tests.flatMap(getTestDom),
  ]
}
