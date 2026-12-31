import { beforeEach, expect, jest, test } from '@jest/globals'
import * as VirtualDomElements from '../src/parts/VirtualDomElements/VirtualDomElements.js'

beforeEach(() => {
  jest.resetAllMocks()
  ViewletExtensionView.handleExtensionsChanged(createState(), 'sample.extension', false)
})

jest.unstable_mockModule('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js', () => {
  return {
    invoke: jest.fn(),
  }
})

jest.unstable_mockModule('../src/parts/Focus/Focus.js', () => ({ setFocus: jest.fn() }))

jest.unstable_mockModule('../src/parts/Command/Command.js', () => ({ execute: jest.fn() }))

jest.unstable_mockModule('../src/parts/ReopenWithTextEditor/ReopenWithTextEditor.ts', () => ({ reopenWithTextEditor: jest.fn() }))
const ReopenWithTextEditor = await import('../src/parts/ReopenWithTextEditor/ReopenWithTextEditor.ts')
const Command = await import('../src/parts/Command/Command.js')

const Focus = await import('../src/parts/Focus/Focus.js')
const ExtensionManagementWorker = await import('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js')
const ViewletExtensionView = await import('../src/parts/ViewletExtensionView/ViewletExtensionView.ts')
const ViewletExtensionViewRender = await import('../src/parts/ViewletExtensionView/ViewletExtensionViewRender.ts')
const Context = await import('../src/parts/Context/Context.js')
const ExtensionViewContext = await import('../src/parts/ExtensionViewContext/ExtensionViewContext.js')

const getUnavailableDom = (text: string) => [
  { childCount: 2, className: 'Viewlet ExtensionView ExtensionViewUnavailable', type: VirtualDomElements.Div },
  { ariaHidden: true, childCount: 0, className: 'ExtensionViewUnavailableIcon MaskIcon MaskIconWarning', type: VirtualDomElements.Div },
  { childCount: 1, className: 'ExtensionViewUnavailableMessage', type: VirtualDomElements.Div },
  { childCount: 0, text, type: 12 },
]

const createState = () => {
  return {
    actionsDom: [],
    commands: [],
    css: '',
    cssId: '',
    csp: '',
    credentialless: true,
    dom: [],
    eventListeners: [],
    extensionId: 'sample.extension',
    focusSelector: '',
    height: 100,
    iframeSandbox: [],
    iframeSrc: '',
    kind: 'virtualDom',
    patches: [],
    stateful: false,
    title: 'Testing',
    uid: 1,
    uri: 'sample.views.testing',
    viewId: 'sample.views.testing',
    width: 100,
    x: 0,
    y: 0,
  }
}

test('create stores parent uid for sidebar title updates', () => {
  const state = ViewletExtensionView.create(1, 'sample.views.testing', 0, 0, 100, 100, undefined, 2)

  expect(state.parentUid).toBe(2)
})

test('keys extension editor state by document and opener', () => {
  const first = ViewletExtensionView.create(1, 'file:///one.mp4', 0, 0, 100, 100, [{ editorTab: true }])
  const second = ViewletExtensionView.create(2, 'file:///two.mp4', 0, 0, 100, 100, [{ editorTab: true }])
  const alternate = ViewletExtensionView.create(3, 'file:///one.mp4', 0, 0, 100, 100, [{ editorTab: true, opener: 'sample.views.testing' }])

  expect(ViewletExtensionView.getStorageKey(first)).toBe('ExtensionView:["file:///one.mp4",""]')
  expect(ViewletExtensionView.getStorageKey(second)).not.toBe(ViewletExtensionView.getStorageKey(first))
  expect(ViewletExtensionView.getStorageKey(alternate)).not.toBe(ViewletExtensionView.getStorageKey(first))
  expect(ViewletExtensionView.getLegacyStorageKey(first)).toBe('ExtensionView')
  expect(ViewletExtensionView.getStorageKey(createState())).toBeUndefined()
  expect(ViewletExtensionView.getLegacyStorageKey(createState())).toBeUndefined()
})

test('disabling the contributing extension replaces virtual dom contents and clears extension actions', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockResolvedValue({ id: 'sample.extension', name: 'Sample' })
  const state = {
    ...createState(),
    actionsDom: [{ type: 1 }],
    css: '.view { color: red }',
    dom: [{ type: VirtualDomElements.Button }],
    eventListeners: [{ name: 'custom' }],
  }

  const newState = await ViewletExtensionView.handleExtensionsChanged(state, 'sample.extension', true)

  expect(newState).toMatchObject({
    actionsDom: [],
    css: '',
    disabled: true,
    dom: getUnavailableDom('Sample extension has been disabled'),
    eventListeners: [],
    kind: 'virtualDom',
  })
})

test('a preview of a disabled extension can be reopened with the text editor', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockResolvedValue({ id: 'sample.extension', name: 'Sample' })
  const state = {
    ...createState(),
    editorStorageKey: 'ExtensionView:["file:///one.mp4",""]',
    uri: 'file:///one.mp4',
  }

  const newState = await ViewletExtensionView.handleExtensionsChanged(state, 'sample.extension', true)

  expect(newState.dom).toHaveLength(6)
  expect(newState.dom[0]).toMatchObject({ childCount: 3 })
  expect(newState.dom.slice(4)).toEqual([
    {
      childCount: 1,
      className: 'Button ButtonSecondary',
      name: 'reopenWithTextEditor',
      onClick: 'handleClickReopenWithTextEditor',
      type: VirtualDomElements.Button,
    },
    { childCount: 0, text: 'Reopen with Text Editor', type: 12 },
  ])
  expect(ViewletExtensionViewRender.renderEventListeners(newState)).toContainEqual({
    name: 'handleClickReopenWithTextEditor',
    params: ['handleClickReopenWithTextEditor'],
  })
  await expect(ViewletExtensionView.Commands.handleClickReopenWithTextEditor(newState)).resolves.toBe(newState)
  expect(ReopenWithTextEditor.reopenWithTextEditor).toHaveBeenCalledTimes(1)
  expect(ReopenWithTextEditor.reopenWithTextEditor).toHaveBeenCalledWith(1, undefined)
})

test('an editor tab that shows a view instead of a document has no text editor button', async () => {
  const state = { ...createState(), editorStorageKey: 'ExtensionView:["sample.views.testing",""]' }

  const newState = await ViewletExtensionView.handleExtensionsChanged(state, 'sample.extension', true)

  expect(newState.dom).toEqual(getUnavailableDom('Extension contributing this view has been disabled'))
})

test('an enabled extension view is not reopened with the text editor', async () => {
  const state = createState()

  await expect(ViewletExtensionView.handleClickReopenWithTextEditor(state)).resolves.toBe(state)
  expect(ReopenWithTextEditor.reopenWithTextEditor).not.toHaveBeenCalled()
})

test('disabling an unrelated extension leaves the view unchanged', async () => {
  const state = createState()

  expect(await ViewletExtensionView.handleExtensionsChanged(state, 'sample.other-extension', true)).toBe(state)
})

test('disabling an iframe view clears its iframe and prevents later extension calls', async () => {
  const state = {
    ...createState(),
    iframeSrc: 'https://extension.test/view.html',
    kind: 'iframe',
  }
  const disabled = await ViewletExtensionView.handleExtensionsChanged(state, 'sample.extension', true)

  expect(disabled).toMatchObject({
    disabled: true,
    iframeSrc: '',
    kind: 'virtualDom',
  })
  await expect(ViewletExtensionView.handleViewEvent(disabled, 'click', 'button')).resolves.toBe(disabled)
  await expect(ViewletExtensionView.dispose(disabled)).resolves.toBeUndefined()
  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledTimes(1)
  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith('Extensions.getExtension', 'sample.extension', '', expect.anything())
})

test('a delayed extension event cannot restore content after the extension is disabled', async () => {
  let resolveEvent: (value: unknown) => void = () => undefined
  const eventResult = new Promise((resolve) => {
    resolveEvent = resolve
  })
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => (method === 'Extensions.dispatchViewEvent' ? eventResult : undefined))
  const state = createState()
  const event = ViewletExtensionView.handleViewEvent(state, 'click', 'button')

  const disabled = await ViewletExtensionView.handleExtensionsChanged(state, 'sample.extension', true)
  resolveEvent({ dom: [{ type: 1 }], type: 'setDom' })

  await expect(event).resolves.toMatchObject({
    disabled: true,
    dom: getUnavailableDom('Extension contributing this view has been disabled'),
  })
  expect(disabled.disabled).toBe(true)
})

test('loadContent uses displayName as title for virtual dom views', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    if (method === 'Extensions.getViews') {
      return [
        {
          displayName: 'Testing Display',
          id: 'sample.views.testing',
          kind: 'virtualDom',
          title: 'Testing Title',
        },
      ]
    }
    if (method === 'Extensions.getAllExtensions') {
      return []
    }
    if (method === 'Extensions.createViewInstance') {
      return {
        dom: [],
        type: 'setDom',
      }
    }
    if (method === 'Extensions.getViewActionsDom') {
      return undefined
    }
    if (method === 'Extensions.getViewActions') {
      return []
    }
    throw new Error(`unexpected method ${method}`)
  })

  await expect(ViewletExtensionView.loadContent(createState(), undefined)).resolves.toMatchObject({
    title: 'Testing Display',
  })
})

test('loadContent uses rendered title for virtual dom views', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    if (method === 'Extensions.getViews') {
      return [
        {
          displayName: 'Testing Display',
          id: 'sample.views.testing',
          kind: 'virtualDom',
        },
      ]
    }
    if (method === 'Extensions.getAllExtensions') {
      return []
    }
    if (method === 'Extensions.createViewInstance') {
      return {
        dom: [],
        title: 'Testing: Dynamic',
        type: 'setDom',
      }
    }
    if (method === 'Extensions.getViewActionsDom') {
      return undefined
    }
    if (method === 'Extensions.getViewActions') {
      return []
    }
    throw new Error(`unexpected method ${method}`)
  })

  await expect(ViewletExtensionView.loadContent(createState(), undefined)).resolves.toMatchObject({
    title: 'Testing: Dynamic',
  })
})

test('loadContent exposes managed extension view state', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    if (method === 'Extensions.getViews') {
      return [{ id: 'sample.views.testing', kind: 'virtualDom', title: 'Testing' }]
    }
    if (method === 'Extensions.getAllExtensions') {
      return []
    }
    if (method === 'Extensions.createViewInstance') {
      return {
        ok: true,
        result: { dom: [], type: 'setDom' },
        stateful: true,
      }
    }
    if (method === 'Extensions.getViewActionsDom') {
      return undefined
    }
    if (method === 'Extensions.getViewActions') {
      return []
    }
    throw new Error(`unexpected method ${method}`)
  })

  const state = await ViewletExtensionView.loadContent(createState(), undefined)

  expect(ViewletExtensionView.isComponentStateAvailable(state)).toBe(true)
})

test('loadContent shows a graceful fallback when the extension view is unavailable', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    if (method === 'Extensions.getViews') {
      return []
    }
    if (method === 'Extensions.getAllExtensions') {
      return []
    }
    throw new Error(`unexpected method ${method}`)
  })
  const state = {
    ...createState(),
    actionsDom: [{ type: 1 }],
    css: '.view { color: red }',
    dom: [{ type: VirtualDomElements.Button }],
    eventListeners: [{ name: 'custom' }],
    iframeSrc: 'https://extension.test/view.html',
    kind: 'iframe',
  }

  await expect(ViewletExtensionView.loadContent(state, undefined)).resolves.toMatchObject({
    actionsDom: [],
    css: '',
    disabled: true,
    dom: getUnavailableDom('This view is unavailable. Its extension may have been disabled or uninstalled.'),
    eventListeners: [],
    iframeSrc: '',
    kind: 'virtualDom',
  })
  expect(invoke).toHaveBeenCalledTimes(1)
})

test('exposes DOM for virtual DOM views but not iframe views', () => {
  const state = { ...createState(), dom: [{ childCount: 0, type: 4 }] }
  const iframeState = { ...state, kind: 'iframe' }

  expect(ViewletExtensionView.isComponentDomAvailable(state)).toBe(true)
  expect(ViewletExtensionView.getComponentDom(state)).toEqual(state.dom)
  expect(ViewletExtensionView.isComponentDomAvailable(iframeState)).toBe(false)
})

test('rerender requests virtual dom patches from extension management worker', async () => {
  const patches = [['setText', 0, 'updated']]
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    if (method === 'Extensions.renderViewInstance') {
      return {
        patches,
        type: 'setPatches',
      }
    }
    if (method === 'Extensions.getViewActionsDom') {
      return undefined
    }
    if (method === 'Extensions.getViewActions') {
      return []
    }
    throw new Error(`unexpected method ${method}`)
  })
  const state = createState()

  await expect(ViewletExtensionView.rerender(state)).resolves.toMatchObject({
    patches,
  })

  expect(invoke).toHaveBeenCalledWith('Extensions.renderViewInstance', 'sample.views.testing', 1, expect.any(String), expect.any(Number))
})

test('gets managed extension view state', async () => {
  const componentState = { count: 1 }
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockResolvedValue(componentState)

  await expect(ViewletExtensionView.getComponentState(createState())).resolves.toBe(componentState)

  expect(invoke).toHaveBeenCalledWith('Extensions.getViewInstanceState', 'sample.views.testing', 1, expect.any(String), expect.any(Number))
})

test('sets managed extension view state and returns the renderer state', async () => {
  const componentState = { count: 2 }
  const patches = [['setText', 0, '2']]
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    if (method === 'Extensions.setViewInstanceState') {
      return { patches, type: 'setPatches' }
    }
    if (method === 'Extensions.getViewActionsDom') {
      return undefined
    }
    if (method === 'Extensions.getViewActions') {
      return []
    }
    throw new Error(`unexpected method ${method}`)
  })

  await expect(ViewletExtensionView.setComponentState(createState(), componentState)).resolves.toMatchObject({ patches })

  expect(invoke).toHaveBeenCalledWith(
    'Extensions.setViewInstanceState',
    'sample.views.testing',
    1,
    componentState,
    expect.any(String),
    expect.any(Number),
  )
})

test('rerender updates the title rendered by the parent sidebar', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    if (method === 'Extensions.renderViewInstance') {
      return {
        patches: [],
        title: 'Testing: Updated',
        type: 'setPatches',
      }
    }
    if (method === 'Extensions.getViewActionsDom') {
      return undefined
    }
    if (method === 'Extensions.getViewActions') {
      return []
    }
    throw new Error(`unexpected method ${method}`)
  })
  const state = createState()

  const newState = await ViewletExtensionView.rerender(state)

  expect(newState.title).toBe('Testing: Updated')
  expect(ViewletExtensionViewRender.renderTitle.isEqual(state, newState)).toBe(false)
  expect(ViewletExtensionViewRender.renderTitle.apply(state, newState)).toBe('Testing: Updated')
})

test('commands exports rerender', () => {
  expect(ViewletExtensionView.Commands.rerender).toBe(ViewletExtensionView.rerender)
})

test('commands exports handleActiveEditorChange', () => {
  expect(ViewletExtensionView.Commands.handleActiveEditorChange).toBe(ViewletExtensionView.handleActiveEditorChange)
})

test('handleActiveEditorChange marks the matching virtual dom view active', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  const state = {
    ...createState(),
    uri: 'file:///workspace/image.png',
    viewId: 'media-preview',
  }

  const newState = await ViewletExtensionView.handleActiveEditorChange(state, 'file:///workspace/image.png')

  expect(newState).toBe(state)
  expect(invoke).toHaveBeenCalledWith('Extensions.setViewInstanceActive', 'media-preview', 1, true, expect.any(String), expect.any(Number))
})

test('handleActiveEditorChange marks a non-matching virtual dom view inactive', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  const state = {
    ...createState(),
    uri: 'file:///workspace/image.png',
    viewId: 'media-preview',
  }

  await ViewletExtensionView.handleActiveEditorChange(state, 'file:///workspace/other.png')

  expect(invoke).toHaveBeenCalledWith('Extensions.setViewInstanceActive', 'media-preview', 1, false, expect.any(String), expect.any(Number))
})

test('handleActiveEditorChange ignores iframe views', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  const state = {
    ...createState(),
    kind: 'iframe',
  }

  const newState = await ViewletExtensionView.handleActiveEditorChange(state, 'sample.views.testing')

  expect(newState).toBe(state)
  expect(invoke).not.toHaveBeenCalled()
})

test.each(['click', 'focus'])('native extension %s takes keyboard focus before dispatch', async (type) => {
  const state = createState()
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    if (method === 'Extensions.dispatchViewEvent') {
      expect(Focus.setFocus).toHaveBeenCalledWith(0, undefined, state.uid, 'ExtensionView')
    }
    return []
  })
  await ViewletExtensionView.handleViewEvent(state, type, 'cell:0:1')
  expect(Focus.setFocus).toHaveBeenCalledTimes(1)
})

test('native extension blur does not take focus back from another view', async () => {
  ;(ExtensionManagementWorker.invoke as any).mockResolvedValue([])
  await ViewletExtensionView.handleBlur(createState(), 'cell:0:1')
  expect(Focus.setFocus).not.toHaveBeenCalled()
})

test('iframe events do not change native keyboard focus', async () => {
  await ViewletExtensionView.handleClick({ ...createState(), kind: 'iframe' }, '')
  expect(Focus.setFocus).not.toHaveBeenCalled()
})

test('committed document edits notify the owning main area of dirty state', async () => {
  const state = { ...createState(), parentUid: 7, uri: 'file:///save.csv', modified: false }
  const dirty = { ...state, modified: true }
  await ViewletExtensionView.afterRender(state, dirty)
  expect(Command.execute).toHaveBeenCalledWith('Main.handleModifiedStatusChange', 'file:///save.csv', true)
})

test('document save dispatches the save callback and retains its dirty result', async () => {
  const state = { ...createState(), modified: true }
  jest.mocked(ExtensionManagementWorker.invoke).mockImplementation(async (method) => {
    if (method === 'Extensions.dispatchViewEvent') return { type: 'setPatches', patches: [], modified: false }
    return []
  })
  const saved = await ViewletExtensionView.save(state)
  expect(saved.modified).toBe(false)
  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith(
    'Extensions.dispatchViewEvent',
    state.viewId,
    state.uid,
    { type: 'command', handler: 'save', args: [] },
    expect.anything(),
    expect.anything(),
  )
})

test('failed document saves reject without clearing dirty state', async () => {
  const state = { ...createState(), modified: true }
  jest.mocked(ExtensionManagementWorker.invoke).mockRejectedValue(new Error('disk full'))
  await expect(ViewletExtensionView.save(state)).rejects.toThrow('disk full')
  expect(state.modified).toBe(true)
})

test('clean and non-document views do not dispatch save callbacks', async () => {
  const state = createState()
  expect(await ViewletExtensionView.save(state)).toBe(state)
  const clean = { ...state, modified: false }
  expect(await ViewletExtensionView.save(clean)).toBe(clean)
  expect(ExtensionManagementWorker.invoke).not.toHaveBeenCalled()
})

test('dirty changes are scoped to the owning application', async () => {
  const state = { ...createState(), applicationId: 'app-2', modified: false }
  await ViewletExtensionView.afterRender(state, { ...state, modified: true })
  expect(Command.execute).toHaveBeenCalledWith('Application.execute', 'app-2', 'Main.handleModifiedStatusChange', state.uri, true)
})

test('browser iframe host preserves HTTP URL and renders a sandboxed frame', async () => {
  const url = 'https://remote.example.com/preview/grant/nested?q=1#part'
  const state = { ...createState(), kind: '', uri: `browser-iframe:///${encodeURIComponent(url)}` }
  const loaded = await ViewletExtensionView.loadContent(state, undefined)
  expect(loaded).toMatchObject({
    kind: 'iframe',
    iframeSrc: url,
    credentialless: true,
    iframeSandbox: ['allow-scripts', 'allow-forms', 'allow-same-origin'],
  })
  const command = ViewletExtensionViewRender.render[0].apply(state, loaded)
  expect(command).toEqual(['setIframe', url, loaded.iframeSandbox, '', '', true, 'remote.example.com'])
  expect(ExtensionManagementWorker.invoke).not.toHaveBeenCalled()
})

test('browser iframe rejects executable URLs', async () => {
  await expect(ViewletExtensionView.loadContent({ ...createState(), uri: 'browser-iframe:///javascript%3Aalert(1)' }, undefined)).rejects.toThrow(
    'Invalid browser iframe URL',
  )
})

test('rerender restores text selections after applying patches', async () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    if (method === 'Extensions.renderViewInstance') {
      return {
        patches: [['setAttribute', 'value', 'Hello world']],
        selections: [{ end: 5, name: 'description', start: 3 }],
        type: 'setPatches',
      }
    }
    if (method === 'Extensions.getViewActionsDom') {
      return undefined
    }
    if (method === 'Extensions.getViewActions') {
      return []
    }
    throw new Error(`unexpected method ${method}`)
  })
  const oldState = createState()
  const newState = await ViewletExtensionView.rerender(oldState)

  expect(newState.commands).toEqual([
    ['Viewlet.setProperty', 1, '[name="description"]', 'selectionStart', 3],
    ['Viewlet.setProperty', 1, '[name="description"]', 'selectionEnd', 5],
  ])
  const renderers = ViewletExtensionViewRender.render.filter((renderer) => !renderer.isEqual(oldState, newState))
  expect(renderers.map((renderer) => renderer.apply(oldState, newState))).toEqual([['Viewlet.setPatches', newState.patches], newState.commands])
})

const mockRecreation = (createResult: unknown, renderResult?: unknown) => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation((method) => {
    switch (method) {
      case 'Extensions.renderViewInstance':
        return renderResult
      case 'Extensions.disposeViewInstance':
        return undefined
      case 'Extensions.createViewInstance':
        return createResult
      case 'Extensions.getViewActionsDom':
        return undefined
      case 'Extensions.getViewActions':
        return []
      default:
        throw new Error(`unexpected method ${method}`)
    }
  })
  return invoke
}

test('commands exports handleExtensionRuntimesDisposed', () => {
  expect(ViewletExtensionView.Commands.handleExtensionRuntimesDisposed).toBe(ViewletExtensionView.handleExtensionRuntimesDisposed)
})

test('handleExtensionRuntimesDisposed creates a retired view again with its full dom', async () => {
  const dom = [{ childCount: 0, className: 'Fresh', type: VirtualDomElements.Div }]
  const eventListeners = [{ name: 'handleScroll' }]
  const invoke = mockRecreation({ eventListeners, ok: true, result: { dom, type: 'setDom' }, stateful: true })
  const state = {
    ...createState(),
    applicationId: 'app-1',
    dom: [{ childCount: 0, className: 'Stale', type: VirtualDomElements.Div }],
  }

  const newState = await ViewletExtensionView.handleExtensionRuntimesDisposed(state)

  expect(newState).toMatchObject({ dom, eventListeners, patches: [], stateful: true })
  expect(invoke.mock.calls.map(([method]) => method)).toEqual([
    'Extensions.renderViewInstance',
    'Extensions.disposeViewInstance',
    'Extensions.createViewInstance',
    'Extensions.getViewActionsDom',
    'Extensions.getViewActions',
  ])
  expect(invoke).toHaveBeenCalledWith(
    'Extensions.createViewInstance',
    'sample.views.testing',
    1,
    { state: undefined, uid: 1, uri: 'sample.views.testing', viewId: 'sample.views.testing' },
    expect.any(String),
    expect.any(Number),
    'app-1',
  )
})

test('handleExtensionRuntimesDisposed only rerenders a view whose runtime was kept', async () => {
  const patches = [['setText', 0, 'updated']]
  const invoke = mockRecreation(undefined, { patches, type: 'setPatches' })
  const state = createState()

  await expect(ViewletExtensionView.handleExtensionRuntimesDisposed(state)).resolves.toMatchObject({ dom: state.dom, patches })

  expect(invoke).not.toHaveBeenCalledWith(
    'Extensions.disposeViewInstance',
    expect.anything(),
    expect.anything(),
    expect.anything(),
    expect.anything(),
  )
  expect(invoke).not.toHaveBeenCalledWith(
    'Extensions.createViewInstance',
    expect.anything(),
    expect.anything(),
    expect.anything(),
    expect.anything(),
    expect.anything(),
    expect.anything(),
  )
})

test('handleExtensionRuntimesDisposed explains when the view cannot be created again', async () => {
  mockRecreation({ error: { message: 'view sample.views.testing not found', name: 'Error' }, ok: false })

  await expect(ViewletExtensionView.handleExtensionRuntimesDisposed(createState())).resolves.toMatchObject({
    disabled: true,
    dom: getUnavailableDom('This view could not be restored after the workspace changed: view sample.views.testing not found'),
  })
})

test('handleExtensionRuntimesDisposed ignores iframe, loading and disabled views', async () => {
  const iframe = { ...createState(), kind: 'iframe' }
  const loading = { ...createState(), kind: '' }
  const disabled = await ViewletExtensionView.handleExtensionsChanged(createState(), 'sample.extension', true)
  jest.mocked(ExtensionManagementWorker.invoke).mockClear()

  await expect(ViewletExtensionView.handleExtensionRuntimesDisposed(iframe)).resolves.toBe(iframe)
  await expect(ViewletExtensionView.handleExtensionRuntimesDisposed(loading)).resolves.toBe(loading)
  await expect(ViewletExtensionView.handleExtensionRuntimesDisposed(disabled)).resolves.toBe(disabled)
  expect(ExtensionManagementWorker.invoke).not.toHaveBeenCalled()
})

test('dispose clears the keybinding context of the view even when the extension does not answer', () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockReturnValue(new Promise(() => {}))
  const state = { ...createState(), uid: 41 }
  ExtensionViewContext.handleViewLoaded(41)
  ExtensionViewContext.handleViewContextChange(41, 'sample.views.testing', { 'sample.composerFocus': true })

  void ViewletExtensionView.dispose(state)

  expect(Context.get('sample.composerFocus')).toBeUndefined()
  ExtensionViewContext.handleViewContextChange(41, 'sample.views.testing', { 'sample.composerFocus': true })
  expect(Context.get('sample.composerFocus')).toBeUndefined()
})

test('handleExtensionRuntimesDisposed clears the keybinding context of the retired view', async () => {
  mockRecreation({ ok: true, result: { dom: [], type: 'setDom' } })
  const state = { ...createState(), uid: 42 }
  ExtensionViewContext.handleViewLoaded(42)
  ExtensionViewContext.handleViewContextChange(42, 'sample.views.testing', { 'sample.composerFocus': true })

  await ViewletExtensionView.handleExtensionRuntimesDisposed(state)

  expect(Context.get('sample.composerFocus')).toBeUndefined()
})

const mockFocusingView = () => {
  const invoke = ExtensionManagementWorker.invoke as any
  invoke.mockImplementation(async (method: string) => {
    switch (method) {
      case 'Extensions.createViewInstance':
        return { ok: true, result: { dom: [], focusSelector: '.Input', type: 'setDom' } }
      case 'Extensions.getViews':
        return [{ css: '', extensionId: 'sample.extension', id: 'sample.views.testing', kind: 'virtualDom', title: 'Testing' }]
      case 'Extensions.getAllExtensions':
      case 'Extensions.getViewActions':
        return []
      default:
        return undefined
    }
  })
}

test('loadContent focuses the element that the extension requests', async () => {
  mockFocusingView()

  const newState = await ViewletExtensionView.loadContent(createState(), undefined)

  expect(newState.focusSelector).toBe('.Input')
})

test('loadContent does not take the focus when it is preserved', async () => {
  mockFocusingView()

  const newState = await ViewletExtensionView.loadContent(createState(), undefined, { preserveFocus: true })

  expect(newState).toMatchObject({ focusSelector: '', kind: 'virtualDom' })
})

test('handleExtensionRuntimesDisposed does not take the focus', async () => {
  mockFocusingView()

  const newState = await ViewletExtensionView.handleExtensionRuntimesDisposed(createState())

  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith(
    'Extensions.createViewInstance',
    'sample.views.testing',
    1,
    expect.anything(),
    expect.anything(),
    expect.anything(),
    undefined,
  )
  expect(newState.focusSelector).toBe('')
})
