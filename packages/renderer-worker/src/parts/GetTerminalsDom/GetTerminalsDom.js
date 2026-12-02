import * as GetTerminalTabsDom from '../GetTerminalTabsDom/GetTerminalTabsDom.js'
import * as DomEventListenerFunctions from '../DomEventListenerFunctions/DomEventListenerFunctions.js'
import * as MergeClassNames from '../MergeClassNames/MergeClassNames.js'
import * as VirtualDomElements from '../VirtualDomElements/VirtualDomElements.js'

const getTabsDom = (state) => {
  const { tabsWidth, tabs, selectedIndex, terminalTabsEnabled, activeTerminalUids, renamingTabUid } = state
  if (!terminalTabsEnabled || !GetTerminalTabsDom.hasVisibleTabs(tabs)) {
    return []
  }
  return GetTerminalTabsDom.getTerminalTabsDom(tabs, tabsWidth, selectedIndex, activeTerminalUids, renamingTabUid)
}

const getTabsSashDom = (state) => {
  const { width, tabsWidth } = state
  return [
    {
      type: VirtualDomElements.Div,
      className: 'Sash SashVertical TerminalTabsSash',
      left: width - tabsWidth,
      onPointerDown: 'handleTerminalTabsSashPointerDown',
      childCount: 1,
    },
    {
      type: VirtualDomElements.Div,
      className: 'SashBorder SashBorderVertical',
    },
  ]
}

export const getTerminalsDom = (state) => {
  const { childUids, tabs, terminalTabsEnabled, uid } = state
  const terminalTabsVisible = terminalTabsEnabled && GetTerminalTabsDom.hasVisibleTabs(tabs)
  return [
    {
      type: VirtualDomElements.Div,
      'data-uid': uid,
      onDragOver: 'handleDragOver',
      onDrop: 'handleDrop',
      className: MergeClassNames.mergeClassNames('Viewlet', 'Terminals'),
      childCount: childUids.length + (terminalTabsVisible ? 2 : 0),
      onMouseDown: DomEventListenerFunctions.HandleMouseDown,
    },
    ...childUids.map((uid) => ({
      type: VirtualDomElements.Reference,
      uid,
    })),
    ...getTabsDom(state),
    ...(terminalTabsVisible ? getTabsSashDom(state) : []),
  ]
}
