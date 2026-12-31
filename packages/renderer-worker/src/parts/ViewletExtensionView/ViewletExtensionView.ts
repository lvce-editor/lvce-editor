import * as ActionType from '../ActionType/ActionType.js'
import { assetDir } from '../AssetDir/AssetDir.js'
import * as Command from '../Command/Command.js'
import * as ExtensionManagementWorker from '../ExtensionManagementWorker/ExtensionManagementWorker.js'
import * as ExtensionViewContext from '../ExtensionViewContext/ExtensionViewContext.js'
import * as Focus from '../Focus/Focus.js'
import type { ExtensionView } from '../GetExtensionViews/GetExtensionViews.ts'
import * as GetActionsVirtualDom from '../GetActionsVirtualDom/GetActionsVirtualDom.js'
import * as GetExtensionViews from '../GetExtensionViews/GetExtensionViews.ts'
import * as GetUnavailableExtensionViewDom from '../GetUnavailableExtensionViewDom/GetUnavailableExtensionViewDom.ts'
import { getPlatform } from '../Platform/Platform.js'
import * as ReopenWithTextEditor from '../ReopenWithTextEditor/ReopenWithTextEditor.ts'
import * as ViewletExtensionViewStrings from '../ViewletExtensionViewStrings/ViewletExtensionViewStrings.ts'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewWorkbenchLayout from '../ViewWorkbenchLayout/ViewWorkbenchLayout.ts'
import * as WhenExpression from '../WhenExpression/WhenExpression.js'
import type { ViewletExtensionViewState } from './ViewletExtensionViewState.ts'

// Keep extension state changes, DOM patches, and focus updates in event order.
export const serializeCommands = true

interface ExtensionViewOptions {
  readonly editorTab?: boolean
  readonly opener?: string
  // Set when the view loads in the background, such as when the layout is restored.
  readonly preserveFocus?: boolean
}

interface ViewRenderResult {
  readonly css?: string
  readonly dom?: readonly unknown[]
  readonly focusSelector?: string
  readonly modified?: boolean
  readonly patches?: readonly unknown[]
  readonly scrollPosition?: readonly [selector: string, scrollTop: number]
  readonly selections?: readonly ViewSelection[]
  readonly title?: string
  readonly workbenchLayout?: 'ide' | 'ai-native'
  readonly type: string
}

interface ViewSelection {
  readonly end: number
  readonly name: string
  readonly start: number
}

interface CreateViewInstanceSuccess {
  readonly eventListeners?: readonly unknown[]
  readonly ok: true
  readonly result: ViewRenderResult
  readonly stateful?: boolean
}

interface CreateViewInstanceError {
  readonly error: {
    readonly message: string
    readonly name: string
    readonly stack?: string
  }
  readonly ok: false
}

type CreateViewInstanceResult = CreateViewInstanceSuccess | CreateViewInstanceError

interface ViewAction {
  readonly command: string
  readonly icon: string
  readonly title: string
}

const disabledExtensions = new Set<string>()

const getExtensionKey = (applicationId: string | undefined, extensionId: string): string => `${applicationId || ''}\0${extensionId}`

const isExtensionDisabled = ({ applicationId, disabled, extensionId }: ViewletExtensionViewState, changedExtensionId = extensionId): boolean => {
  return disabled === true || (changedExtensionId !== undefined && disabledExtensions.has(getExtensionKey(applicationId, changedExtensionId)))
}

// Editor tabs either show a document, whose uri has a scheme or is a path, or a view that is opened by its id.
const isDocumentPreview = ({ editorStorageKey, uri }: ViewletExtensionViewState): boolean => {
  return editorStorageKey !== undefined && /^(?:[a-z][a-z\d+.-]*:\/)?\//i.test(uri)
}

const getDisabledState = (
  state: ViewletExtensionViewState,
  message = ViewletExtensionViewStrings.extensionDisabled(''),
): ViewletExtensionViewState => {
  return {
    ...state,
    actionsDom: [],
    commands: [],
    css: '',
    cssId: '',
    disabled: true,
    dom: GetUnavailableExtensionViewDom.getUnavailableExtensionViewDom(message, isDocumentPreview(state)),
    eventListeners: [],
    focusSelector: '',
    iframeSandbox: [],
    iframeSrc: '',
    kind: 'virtualDom',
    modified: undefined,
    patches: [],
    stateful: false,
  }
}

const restoreError = (serializedError: CreateViewInstanceError['error']): Error => {
  const error = new Error(serializedError.message)
  error.name = serializedError.name
  if (serializedError.stack) {
    error.stack = serializedError.stack
  }
  return error
}

const getCssId = (view: ExtensionView): string => {
  return `ExtensionView:${view.id}`
}

const loadCss = async (view: ExtensionView): Promise<string> => {
  if (!view.css) {
    return ''
  }
  try {
    const response = await fetch(view.css)
    if (!response.ok) {
      throw new Error(response.statusText)
    }
    const css = await response.text()
    const stylesheetUrl = new URL(view.css, globalThis.location?.href || 'http://localhost/')
    return css.replace(/url\(\s*(?:(['"])(.*?)\1|([^)]*?))\s*\)/gi, (match, quote, quotedUrl, unquotedUrl) => {
      const assetUrl = (quotedUrl ?? unquotedUrl ?? '').trim()
      if (!assetUrl || /^(?:[a-z][\w+.-]*:|\/|#|var\()/i.test(assetUrl)) {
        return match
      }
      return `url("${new URL(assetUrl, stylesheetUrl).href}")`
    })
  } catch (error) {
    console.warn(`[renderer-worker] Failed to load css for extension view ${view.id}: ${error}`)
    return ''
  }
}

const createContext = (state: ViewletExtensionViewState, savedState: unknown): unknown => {
  return {
    state: savedState,
    uid: state.uid,
    uri: state.uri,
    viewId: state.viewId,
  }
}

const getScrollPositionCommands = (state: ViewletExtensionViewState, result: ViewRenderResult): readonly (readonly unknown[])[] => {
  if (!result.scrollPosition) {
    return []
  }
  const [selector, scrollTop] = result.scrollPosition
  return [['Viewlet.setProperty', state.uid, selector, 'scrollTop', scrollTop]]
}

// Restore text selections after patches; assigning a textarea value moves its caret to the end.
const getSelectionCommands = (state: ViewletExtensionViewState, result: ViewRenderResult): readonly (readonly unknown[])[] => {
  if (!Array.isArray(result.selections)) {
    return []
  }
  return result.selections.flatMap(({ end, name, start }) => {
    const selector = `[name="${name.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"]`
    return [
      ['Viewlet.setProperty', state.uid, selector, 'selectionStart', start],
      ['Viewlet.setProperty', state.uid, selector, 'selectionEnd', end],
    ]
  })
}

const getCssCommands = (state: ViewletExtensionViewState, result: ViewRenderResult): readonly (readonly unknown[])[] => {
  if (typeof result.css !== 'string') {
    return []
  }
  return [['Viewlet.setCss', state.uid, result.css]]
}

const renderVirtualDomResult = (state: ViewletExtensionViewState, result: ViewRenderResult | undefined): ViewletExtensionViewState => {
  if (!result) {
    return {
      ...state,
      commands: [],
      focusSelector: '',
      patches: [],
      workbenchLayout: undefined,
    }
  }
  return {
    ...state,
    commands: [...getSelectionCommands(state, result), ...getScrollPositionCommands(state, result), ...getCssCommands(state, result)],
    dom: result.type === 'setDom' ? result.dom || [] : state.dom,
    focusSelector: typeof result.focusSelector === 'string' ? result.focusSelector : '',
    patches: result.type === 'setPatches' ? result.patches || [] : [],
    ...(typeof result.modified === 'boolean' && { modified: result.modified }),
    title: typeof result.title === 'string' ? result.title : state.title,
    workbenchLayout: result.workbenchLayout,
  }
}

// Extensions cannot tell why their view is created, and some focus themselves when it is.
// That is only wanted when the user opens the view.
const withoutFocus = (state: ViewletExtensionViewState): ViewletExtensionViewState => {
  return { ...state, focusSelector: '' }
}

const getViewTitle = (view: GetExtensionViews.ExtensionView): string => {
  return view.displayName || view.name || view.title
}

const getActionsDom = async (state: ViewletExtensionViewState): Promise<readonly unknown[]> => {
  if (isExtensionDisabled(state) || state.kind !== 'virtualDom') {
    return []
  }
  const actionsDom = (await ExtensionManagementWorker.invoke('Extensions.getViewActionsDom', state.viewId, state.uid, assetDir, getPlatform())) as
    readonly unknown[] | undefined
  if (isExtensionDisabled(state)) {
    return []
  }
  if (actionsDom !== undefined) {
    return actionsDom
  }
  const actions = (await ExtensionManagementWorker.invoke(
    'Extensions.getViewActions',
    state.viewId,
    state.uid,
    assetDir,
    getPlatform(),
  )) as readonly ViewAction[]
  if (isExtensionDisabled(state)) {
    return []
  }
  if (actions.length === 0) {
    return []
  }
  return GetActionsVirtualDom.getActionsVirtualDom(
    actions.map((action) => ({
      command: action.command,
      icon: action.icon,
      id: action.title,
      type: ActionType.Button,
    })),
  )
}

export const create = (
  id: number,
  uri: string,
  x: number,
  y: number,
  width: number,
  height: number,
  args?: readonly ExtensionViewOptions[],
  parentUid?: number,
): ViewletExtensionViewState => {
  const options = args?.[0]
  const editorStorageKey = options?.editorTab ? `${ViewletModuleId.ExtensionView}:${JSON.stringify([uri, options.opener || ''])}` : undefined
  return {
    actionsDom: [],
    commands: [],
    css: '',
    cssId: '',
    csp: '',
    credentialless: true,
    dom: [],
    editorStorageKey,
    eventListeners: [],
    focusSelector: '',
    height,
    iframeSandbox: [],
    iframeSrc: '',
    kind: '',
    parentUid,
    patches: [],
    stateful: false,
    title: '',
    uid: id,
    uri,
    viewId: uri,
    width,
    x,
    y,
  }
}

export const loadContent = async (
  state: ViewletExtensionViewState,
  savedState: unknown,
  options: ExtensionViewOptions = {},
): Promise<ViewletExtensionViewState> => {
  // A reload disposes the view and loads it again with the same uid.
  ExtensionViewContext.handleViewLoaded(state.uid)
  // Simple Browser reuses the existing sandboxed iframe host in the web editor.
  if (state.uri.startsWith('browser-iframe:///')) {
    const src = decodeURIComponent(state.uri.slice('browser-iframe:///'.length))
    const url = new URL(src)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid browser iframe URL')
    return {
      ...state,
      kind: 'iframe',
      iframeSrc: url.href,
      iframeSandbox: ['allow-scripts', 'allow-forms', ...(url.origin === globalThis.location?.origin ? [] : ['allow-same-origin'])],
      credentialless: true,
      title: url.host,
    }
  }
  const view = await GetExtensionViews.getExtensionView(options.opener || state.uri, state.applicationId)
  if (!view) {
    return getDisabledState(state, ViewletExtensionViewStrings.viewUnavailable())
  }
  const stateWithViewId = {
    ...state,
    extensionId: view.extensionId,
    viewId: view.id,
  }
  if (isExtensionDisabled(stateWithViewId)) {
    return getDisabledState(stateWithViewId)
  }
  const title = getViewTitle(view)
  const css = await loadCss(view)
  if (isExtensionDisabled(stateWithViewId)) {
    return getDisabledState(stateWithViewId)
  }
  const cssId = css ? getCssId(view) : ''
  const contributedEventListeners = view.eventListeners || []
  if (view.kind === 'virtualDom') {
    const result = await ExtensionManagementWorker.invoke(
      'Extensions.createViewInstance',
      view.id,
      state.uid,
      createContext(stateWithViewId, savedState),
      assetDir,
      getPlatform(),
      state.applicationId,
    )
    const createResult = result as CreateViewInstanceResult
    if (createResult.ok === false) {
      throw restoreError(createResult.error)
    }
    if (isExtensionDisabled(stateWithViewId)) {
      return getDisabledState(stateWithViewId)
    }
    const renderResult = createResult.ok === true ? createResult.result : (result as ViewRenderResult)
    const eventListeners = createResult.ok === true ? createResult.eventListeners || contributedEventListeners : contributedEventListeners
    const initialState = {
      ...stateWithViewId,
      title,
    }
    const renderedState = renderVirtualDomResult(initialState, renderResult)
    const newState = {
      ...(options.preserveFocus ? withoutFocus(renderedState) : renderedState),
      css,
      cssId,
      eventListeners,
      kind: view.kind,
      stateful: createResult.ok === true && createResult.stateful === true,
    }
    const loadedState = {
      ...newState,
      actionsDom: await getActionsDom(newState),
    }
    return isExtensionDisabled(loadedState) ? getDisabledState(loadedState) : loadedState
  }
  if (!view.iframe) {
    throw new Error(`view ${state.uri} is missing iframe contribution`)
  }
  const loadedState = {
    ...stateWithViewId,
    actionsDom: [],
    css,
    cssId,
    csp: view.iframe.csp,
    credentialless: view.iframe.credentialless,
    eventListeners: contributedEventListeners,
    iframeSandbox: view.iframe.sandbox,
    iframeSrc: view.iframe.src,
    kind: 'iframe',
    title,
  }
  return isExtensionDisabled(loadedState) ? getDisabledState(loadedState) : loadedState
}

export const hasFunctionalResize = true

export const resize = (state: ViewletExtensionViewState, dimensions: any): ViewletExtensionViewState => {
  return {
    ...state,
    ...dimensions,
  }
}

const dispatchEvent = async (state: ViewletExtensionViewState, event: unknown): Promise<ViewletExtensionViewState> => {
  if (isExtensionDisabled(state) || state.kind !== 'virtualDom') {
    return state
  }
  const result = await ExtensionManagementWorker.invoke('Extensions.dispatchViewEvent', state.viewId, state.uid, event, assetDir, getPlatform())
  if (isExtensionDisabled(state)) {
    return getDisabledState(state)
  }
  const newState = renderVirtualDomResult(state, result as ViewRenderResult | undefined)
  if (isExtensionDisabled(state)) {
    return getDisabledState(state)
  }
  const updatedState = {
    ...newState,
    actionsDom: await getActionsDom(newState),
  }
  return isExtensionDisabled(updatedState) ? getDisabledState(updatedState) : updatedState
}

export const handleViewEvent = (
  state: ViewletExtensionViewState,
  type: string,
  name: string,
  value?: unknown,
): Promise<ViewletExtensionViewState> => {
  if (!isExtensionDisabled(state) && state.kind === 'virtualDom' && (type === 'click' || type === 'focus')) {
    Focus.setFocus(WhenExpression.Empty, undefined, state.uid, ViewletModuleId.ExtensionView)
  }
  return dispatchEvent(state, {
    name,
    type,
    ...(value !== undefined && { value }),
  })
}

export const handleViewCommand = (
  state: ViewletExtensionViewState,
  handler: string,
  ...args: readonly unknown[]
): Promise<ViewletExtensionViewState> => {
  return dispatchEvent(state, {
    args,
    handler,
    type: 'command',
  })
}

const rerenderWithResult = async (state: ViewletExtensionViewState, result: ViewRenderResult | undefined): Promise<ViewletExtensionViewState> => {
  if (isExtensionDisabled(state)) {
    return getDisabledState(state)
  }
  const newState = renderVirtualDomResult(state, result)
  if (isExtensionDisabled(state)) {
    return getDisabledState(state)
  }
  const updatedState = {
    ...newState,
    actionsDom: await getActionsDom(newState),
  }
  return isExtensionDisabled(updatedState) ? getDisabledState(updatedState) : updatedState
}

export const rerender = async (state: ViewletExtensionViewState): Promise<ViewletExtensionViewState> => {
  if (isExtensionDisabled(state) || state.kind !== 'virtualDom') {
    return state
  }
  const result = await ExtensionManagementWorker.invoke('Extensions.renderViewInstance', state.viewId, state.uid, assetDir, getPlatform())
  return rerenderWithResult(state, result as ViewRenderResult | undefined)
}

/**
Extension runtimes are retired before the workspace changes (see Extensions.disposeAllRuntimes).
Their open views keep showing the old workspace, but every event and rerender is dropped because
the view instance is gone. Create those views again in a new runtime, so that they show and handle
the new workspace. Views of runtimes that were kept only rerender. The user did not open these
views, so they do not take the focus.
*/
export const handleExtensionRuntimesDisposed = async (state: ViewletExtensionViewState): Promise<ViewletExtensionViewState> => {
  if (isExtensionDisabled(state) || state.kind !== 'virtualDom') {
    return state
  }
  const rendered = await ExtensionManagementWorker.invoke('Extensions.renderViewInstance', state.viewId, state.uid, assetDir, getPlatform())
  if (rendered) {
    return rerenderWithResult(state, rendered as ViewRenderResult)
  }
  // Remove the retired instance before a new runtime creates the view with the same uid.
  await ExtensionManagementWorker.invoke('Extensions.disposeViewInstance', state.viewId, state.uid, assetDir, getPlatform())
  // The retired runtime cannot clear the keybinding context of the view anymore.
  ExtensionViewContext.handleViewContextChange(state.uid, state.viewId, {})
  if (isExtensionDisabled(state)) {
    return getDisabledState(state)
  }
  const result = (await ExtensionManagementWorker.invoke(
    'Extensions.createViewInstance',
    state.viewId,
    state.uid,
    createContext(state, undefined),
    assetDir,
    getPlatform(),
    state.applicationId,
  )) as CreateViewInstanceResult
  if (isExtensionDisabled(state)) {
    return getDisabledState(state)
  }
  if (result.ok === false) {
    return getDisabledState(state, ViewletExtensionViewStrings.viewNotRestored(result.error.message))
  }
  const newState = {
    ...withoutFocus(renderVirtualDomResult(state, result.result)),
    eventListeners: result.eventListeners || state.eventListeners,
    stateful: result.stateful === true,
  }
  const updatedState = {
    ...newState,
    actionsDom: await getActionsDom(newState),
  }
  return isExtensionDisabled(updatedState) ? getDisabledState(updatedState) : updatedState
}

export const isComponentStateAvailable = (state: ViewletExtensionViewState): boolean =>
  !isExtensionDisabled(state) && state.kind === 'virtualDom' && state.stateful

export const isComponentDomAvailable = (state: ViewletExtensionViewState): boolean => state.kind === 'virtualDom'

export const getComponentDom = (state: ViewletExtensionViewState): readonly unknown[] => state.dom

export const getComponentState = async (state: ViewletExtensionViewState): Promise<unknown> => {
  if (isExtensionDisabled(state)) {
    return undefined
  }
  const componentState = await ExtensionManagementWorker.invoke('Extensions.getViewInstanceState', state.viewId, state.uid, assetDir, getPlatform())
  return isExtensionDisabled(state) ? undefined : componentState
}

export const setComponentState = async (state: ViewletExtensionViewState, componentState: unknown): Promise<ViewletExtensionViewState> => {
  if (isExtensionDisabled(state)) {
    return state
  }
  const result = await ExtensionManagementWorker.invoke(
    'Extensions.setViewInstanceState',
    state.viewId,
    state.uid,
    componentState,
    assetDir,
    getPlatform(),
  )
  if (isExtensionDisabled(state)) {
    return getDisabledState(state)
  }
  const newState = renderVirtualDomResult(state, result as ViewRenderResult | undefined)
  const updatedState = {
    ...newState,
    actionsDom: await getActionsDom(newState),
  }
  return isExtensionDisabled(updatedState) ? getDisabledState(updatedState) : updatedState
}

export const handleClickAction = async (state: ViewletExtensionViewState, index: number, command: string): Promise<ViewletExtensionViewState> => {
  void index
  if (isExtensionDisabled(state)) {
    return state
  }
  await Command.execute('ExtensionHost.executeCommand', command)
  return isExtensionDisabled(state) ? getDisabledState(state) : state
}

export const handleClickReopenWithTextEditor = async (state: ViewletExtensionViewState): Promise<ViewletExtensionViewState> => {
  if (isExtensionDisabled(state)) {
    await ReopenWithTextEditor.reopenWithTextEditor(state.uid, state.applicationId)
  }
  return state
}

export const handleInput = (state: ViewletExtensionViewState, name: string, value: string): Promise<ViewletExtensionViewState> => {
  return handleViewEvent(state, 'input', name, value)
}

export const handleClick = (state: ViewletExtensionViewState, name: string): Promise<ViewletExtensionViewState> => {
  return handleViewEvent(state, 'click', name)
}

export const handleSubmit = (state: ViewletExtensionViewState, name: string): Promise<ViewletExtensionViewState> => {
  return handleViewEvent(state, 'submit', name)
}

export const handleFocus = (state: ViewletExtensionViewState, name: string): Promise<ViewletExtensionViewState> => {
  return handleViewEvent(state, 'focus', name)
}

export const handleBlur = (state: ViewletExtensionViewState, name: string): Promise<ViewletExtensionViewState> => {
  return handleViewEvent(state, 'blur', name)
}

export const handleContextMenu = (state: ViewletExtensionViewState, name: string, x: number, y: number): Promise<ViewletExtensionViewState> => {
  return dispatchEvent(state, {
    name,
    type: 'contextmenu',
    x,
    y,
  })
}

export const handleActiveEditorChange = async (state: ViewletExtensionViewState, activeUri: string): Promise<ViewletExtensionViewState> => {
  const { kind, uid, uri, viewId } = state
  if (isExtensionDisabled(state) || kind !== 'virtualDom') {
    return state
  }
  await ExtensionManagementWorker.invoke('Extensions.setViewInstanceActive', viewId, uid, uri === activeUri, assetDir, getPlatform())
  return isExtensionDisabled(state) ? getDisabledState(state) : state
}

export const save = async (state: ViewletExtensionViewState): Promise<ViewletExtensionViewState> => {
  if (isExtensionDisabled(state) || state.modified !== true) {
    return state
  }
  return handleViewCommand(state, 'save')
}

export const afterRender = async (oldState: ViewletExtensionViewState, newState: ViewletExtensionViewState): Promise<void> => {
  if (!newState.uri || newState.modified === undefined || oldState.modified === newState.modified) {
    return
  }
  if (newState.applicationId !== undefined) {
    await Command.execute('Application.execute', newState.applicationId, 'Main.handleModifiedStatusChange', newState.uri, newState.modified)
  } else {
    await Command.execute('Main.handleModifiedStatusChange', newState.uri, newState.modified)
  }
}

export const Commands = {
  save,
  handleExtensionsChanged,
  handleActiveEditorChange,
  handleBlur,
  handleContextMenu,
  handleClick,
  handleClickAction,
  handleClickReopenWithTextEditor,
  handleExtensionRuntimesDisposed,
  handleFocus,
  handleInput,
  handleSubmit,
  handleViewCommand,
  handleViewEvent,
  loadContent,
  reloadBrowserIframe: (state: ViewletExtensionViewState): ViewletExtensionViewState =>
    state.uri.startsWith('browser-iframe:///') ? { ...state, iframeReloadVersion: (state.iframeReloadVersion || 0) + 1 } : state,
  rerender,
}

const getExtensionName = async (extensionId: string): Promise<string> => {
  try {
    const extension = await ExtensionManagementWorker.invoke('Extensions.getExtension', extensionId, assetDir, getPlatform())
    return extension?.name || ''
  } catch {
    return ''
  }
}

export async function handleExtensionsChanged(
  state: ViewletExtensionViewState,
  extensionId?: string,
  disabled?: boolean,
): Promise<ViewletExtensionViewState> {
  if (!extensionId) {
    return state
  }
  const key = getExtensionKey(state.applicationId, extensionId)
  if (disabled) {
    disabledExtensions.add(key)
  } else {
    disabledExtensions.delete(key)
  }
  if (state.extensionId !== extensionId || !disabled || state.disabled) {
    return state
  }
  return getDisabledState(state, ViewletExtensionViewStrings.extensionDisabled(await getExtensionName(extensionId)))
}

export const dispose = async (state: ViewletExtensionViewState): Promise<void> => {
  // Clear the keybinding context right away: the extension might not clear it,
  // and dispose is not always awaited.
  ExtensionViewContext.handleViewDisposed(state.uid)
  if (isExtensionDisabled(state) || state.kind !== 'virtualDom') {
    return
  }
  await ExtensionManagementWorker.invoke('Extensions.disposeViewInstance', state.viewId, state.uid, assetDir, getPlatform())
}

export const getStorageKey = ({ editorStorageKey }: ViewletExtensionViewState): string | undefined => editorStorageKey

export const getLegacyStorageKey = ({ editorStorageKey }: ViewletExtensionViewState): string | undefined =>
  editorStorageKey ? ViewletModuleId.ExtensionView : undefined

export const saveState = async (state: ViewletExtensionViewState): Promise<unknown> => {
  if (isExtensionDisabled(state) || state.kind !== 'virtualDom') {
    return undefined
  }
  const savedState = await ExtensionManagementWorker.invoke('Extensions.saveViewInstanceState', state.viewId, state.uid, assetDir, getPlatform())
  return isExtensionDisabled(state) ? undefined : savedState
}

export const prepareRender = ViewWorkbenchLayout.prepare
