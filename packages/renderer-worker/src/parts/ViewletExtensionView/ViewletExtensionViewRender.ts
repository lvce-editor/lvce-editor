import type { ViewletExtensionViewState } from './ViewletExtensionViewState.ts'

export const hasFunctionalRender = true

export const hasFunctionalRootRender = true

export const hasFunctionalEvents = true

const renderIframe = {
  apply(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): readonly unknown[] {
    return ['setIframe', newState.iframeSrc, newState.iframeSandbox, '', newState.csp, newState.credentialless, newState.title]
  },
  isEqual(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): boolean {
    return (
      oldState.iframeSrc === newState.iframeSrc &&
      oldState.iframeReloadVersion === newState.iframeReloadVersion &&
      oldState.iframeSandbox === newState.iframeSandbox &&
      oldState.csp === newState.csp &&
      oldState.credentialless === newState.credentialless
    )
  },
}

const renderDom = {
  apply(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): readonly unknown[] {
    return ['Viewlet.setDom2', newState.dom]
  },
  isEqual(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): boolean {
    return newState.kind !== 'virtualDom' || oldState.dom === newState.dom
  },
}

const renderPatches = {
  apply(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): readonly unknown[] {
    return ['Viewlet.setPatches', newState.patches]
  },
  isEqual(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): boolean {
    return newState.kind !== 'virtualDom' || oldState.patches === newState.patches || newState.patches.length === 0
  },
}

const renderFocus = {
  apply(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): readonly unknown[] {
    return [['Viewlet.focusSelectorAfterRender', newState.uid, newState.focusSelector]]
  },
  isEqual(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): boolean {
    return newState.kind !== 'virtualDom' || !newState.focusSelector || oldState.focusSelector === newState.focusSelector
  },
  multiple: true,
}

const renderCss = {
  apply(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): readonly unknown[] {
    return [['Viewlet.setCss', newState.cssId, newState.css]]
  },
  isEqual(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): boolean {
    return !newState.css || (oldState.css === newState.css && oldState.cssId === newState.cssId)
  },
  multiple: true,
}

const renderCommands = {
  apply(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): readonly unknown[] {
    return newState.commands
  },
  isEqual(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): boolean {
    return newState.commands.length === 0
  },
  multiple: true,
}

export const render = [renderIframe, renderDom, renderPatches, renderFocus, renderCss, renderCommands]

export const renderActions = {
  apply(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): readonly unknown[] {
    return newState.actionsDom
  },
  isEqual(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): boolean {
    return oldState.actionsDom === newState.actionsDom
  },
}

export const renderTitle = {
  apply(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): string {
    return newState.title
  },
  isEqual(oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): boolean {
    return oldState.title === newState.title
  },
}

const defaultEventListeners = [
  {
    name: 'handleInput',
    params: ['handleInput', 'event.target.name', 'event.target.value'],
  },
  {
    name: 'handleClick',
    params: ['handleClick', 'event.target.name'],
  },
  {
    name: 'handleSubmit',
    params: ['handleSubmit', 'event.target.name'],
    preventDefault: true,
  },
  {
    name: 'handleFocus',
    params: ['handleFocus', 'event.target.name'],
  },
  {
    name: 'handleBlur',
    params: ['handleBlur', 'event.target.name'],
  },
  {
    name: 'handleContextMenu',
    params: ['handleContextMenu', 'event.target.name', 'event.clientX', 'event.clientY'],
    preventDefault: true,
  },
  {
    name: 'handleDragStart',
    params: ['handleViewEvent', 'dragstart', 'event.target.name'],
  },
  {
    name: 'handleDragEnd',
    params: ['handleViewEvent', 'dragend', 'event.target.name'],
  },
  {
    name: 'handleDragOver',
    params: ['handleViewEvent', 'dragover', 'event.target.name'],
    preventDefault: true,
  },
  {
    name: 'handleDragLeave',
    params: ['handleViewEvent', 'dragleave', 'event.target.name'],
  },
  {
    name: 'handleDrop',
    params: ['handleViewEvent', 'drop', 'event.target.name'],
    preventDefault: true,
  },
]

const rendererEventCommands = new Set([
  'handleBlur',
  'handleClick',
  'handleContextMenu',
  'handleFocus',
  'handleInput',
  'handleSubmit',
  'handleViewEvent',
])

const wrapExtensionEventListener = (listener: any): any => {
  const [handler, ...params] = listener.params
  if (!handler || rendererEventCommands.has(handler)) {
    return listener
  }
  return {
    ...listener,
    params: ['handleViewCommand', handler, ...params],
  }
}

export const renderEventListeners = (state?: ViewletExtensionViewState): readonly any[] => {
  const { eventListeners = [] } = state || {}
  return [...defaultEventListeners, ...eventListeners.map(wrapExtensionEventListener)]
}
