import { beforeEach, expect, jest, test } from '@jest/globals'
import * as ApplicationRegistry from '../src/parts/ApplicationRegistry/ApplicationRegistry.ts'
import { CancelationError } from '../src/parts/Errors/CancelationError.js'
import * as PreferencesState from '../src/parts/PreferencesState/PreferencesState.js'
import * as VirtualDomElements from '../src/parts/VirtualDomElements/VirtualDomElements.js'
import * as ViewletStates from '../src/parts/ViewletStates/ViewletStates.js'

let browser = 'chromium'

beforeEach(() => {
  jest.resetAllMocks()
  browser = 'chromium'
  PreferencesState.setAll({})
  ViewletStates.reset()
  ViewletManager.state.pendingModules = Object.create(null)
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})
jest.unstable_mockModule('../src/parts/Id/Id.js', () => {
  return {
    create() {
      return 1
    },
  }
})
jest.unstable_mockModule('../src/parts/Browser/Browser.js', () => ({ getBrowser: () => browser }))

jest.unstable_mockModule('../src/parts/ErrorHandling/ErrorHandling.js', () => {
  return {
    handleError() {},
  }
})

jest.unstable_mockModule('../src/parts/PrettyError/PrettyError.js', () => {
  return {
    prepare: async (error: any) => ({
      codeFrame: error.codeFrame || '',
      message: error.message,
      stack: '    at treeToArray (editorWorkerMain.js:10:8)',
      syntaxHighlightedCodeFrame: error.syntaxHighlightedCodeFrame,
      type: error.name,
    }),
    getMessage: (error: any) => `${error.type}: ${error.message}`,
    print: async () => {},
  }
})

const referencesStates = new Map<number, { newState: { focusedIndex: number } }>()
const invokeReferences = async (command: string, uid: number) => {
  switch (command) {
    case 'References.create':
      referencesStates.set(uid, { newState: { focusedIndex: 2 } })
      return
    case 'References.dispose':
      referencesStates.delete(uid)
      return
    case 'References.saveState': {
      const { newState } = referencesStates.get(uid)!
      return newState
    }
    default:
      return []
  }
}

jest.unstable_mockModule('../src/parts/ReferencesWorker/ReferencesWorker.js', () => ({ invoke: invokeReferences }))

const RendererProcess = await import('../src/parts/RendererProcess/RendererProcess.js')

const Command = await import('../src/parts/Command/Command.js')
const ViewletManager = await import('../src/parts/ViewletManager/ViewletManager.js')
const Viewlet = await import('../src/parts/Viewlet/Viewlet.js')
const ViewletExtensionViewRender = await import('../src/parts/ViewletExtensionView/ViewletExtensionViewRender.ts')
const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ipc.js')

test('workspace serialization saves live references and skips the view after disposal', async () => {
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)
  const References = await import('../src/parts/ViewletReferences/ViewletReferences.js')
  const SerializeViewlet = await import('../src/parts/SerializeViewlet/SerializeViewlet.js')
  const uid = 71
  await ViewletManager.load({ getModule: async () => References, id: 'References', uid, type: 0 })
  const live = await SerializeViewlet.serializeInstances(ViewletStates.getAllInstances())

  Viewlet.disposeFunctional(uid)

  await expect(SerializeViewlet.serializeInstances(ViewletStates.getAllInstances())).resolves.toEqual({})
  expect(live).toEqual({ References: { focusedIndex: 2 } })
})

test('focus rerenders its commands when load already requested the same focus', async () => {
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)
  const selector = '[name="SearchValue"]'
  const state = { uid: 7, commands: [['Viewlet.focusSelector', selector]] }
  const factory = {
    focus(currentState) {
      return { ...currentState, commands: [['Viewlet.focusSelector', selector]] }
    },
    render: [
      {
        isEqual(oldState, newState) {
          return JSON.stringify(oldState.commands) === JSON.stringify(newState.commands)
        },
        apply(_oldState, newState) {
          return [['Viewlet.focusSelector', newState.uid, selector]]
        },
        multiple: true,
      },
    ],
  }
  ViewletStates.set(7, { factory, moduleId: 'TextSearchView', renderedState: state, state })

  await Viewlet.focus(7)

  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.focusSelector', 7, selector]])
})

test('UID-targeted async rendering ignores focus and never falls back after disposal', async () => {
  const renderPending = Object.assign(
    jest.fn((state) => state),
    { targetUid: true },
  )
  const factory = {
    Commands: { renderPending },
    create: () => ({ uid: 91 }),
    loadContent: (state) => state,
    render: [],
  }
  await ViewletManager.load({ getModule: async () => factory, id: 'TargetedRender', uid: 91, type: 0 })
  const other = { uid: 92 }
  ViewletStates.set(92, { factory, moduleId: 'TargetedRender', renderedState: other, state: other })
  ViewletStates.state.focusedInstanceByType.TargetedRender = 92
  await Command.execute('TargetedRender.renderPending', 91)
  expect(renderPending).toHaveBeenLastCalledWith(expect.objectContaining({ uid: 91 }))
  ViewletStates.remove(91)
  renderPending.mockClear()
  await Command.execute('TargetedRender.renderPending', 91)
  expect(renderPending).not.toHaveBeenCalled()
})

test('save accepts an explicit editor UID without treating it as a formatting option', async () => {
  const save = Object.assign(
    jest.fn((state, _skipFormatting?: boolean) => state),
    { acceptsTargetUid: true },
  )
  const factory = {
    Commands: { save },
    create: () => ({ uid: 91 }),
    loadContent: (state) => state,
    render: [],
  }
  await ViewletManager.load({ getModule: async () => factory, id: 'SaveTarget', uid: 91, type: 0 })
  const other = { uid: 92 }
  ViewletStates.set(92, { factory, moduleId: 'SaveTarget', renderedState: other, state: other })
  ViewletStates.state.focusedInstanceByType.SaveTarget = 92
  await Command.execute('SaveTarget.save', 91)
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ uid: 91 }))
  await Command.execute('SaveTarget.save', 91, true)
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ uid: 91 }), true)
  await Command.execute('SaveTarget.save')
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ uid: 92 }))
  await Command.execute('SaveTarget.save', false)
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ uid: 92 }), false)
  ViewletStates.remove(91)
  save.mockClear()
  await Command.execute('SaveTarget.save', 91)
  expect(save).not.toHaveBeenCalled()
})

test('runLoadContentLater starts deferred loading once', async () => {
  const loadContentLater = jest.fn(async (_state: unknown) => {})
  const viewletState = { uid: 42 }
  ViewletStates.set(42, {
    factory: {
      Commands: {
        loadContentLater,
      },
    },
    renderedState: viewletState,
    state: viewletState,
  })

  ViewletManager.runLoadContentLater(42)
  ViewletManager.runLoadContentLater(42)
  await Promise.resolve()

  expect(loadContentLater).toHaveBeenCalledTimes(1)
  expect(loadContentLater).toHaveBeenCalledWith(viewletState)
})

test('waitForLoadContentLater waits for deferred loading to finish', async () => {
  let finishLoading: () => void = () => {}
  const loading = new Promise<void>((resolve) => {
    finishLoading = resolve
  })
  const loadContentLater = jest.fn(() => loading)
  const viewletState = { uid: 42 }
  ViewletStates.set(42, {
    factory: {
      Commands: {
        loadContentLater,
      },
    },
    renderedState: viewletState,
    state: viewletState,
  })

  ViewletManager.runLoadContentLater(42)
  let finished = false
  const waiting = ViewletManager.waitForLoadContentLater(42).then(() => {
    finished = true
  })
  await Promise.resolve()
  expect(finished).toBe(false)

  finishLoading()
  await waiting

  expect(finished).toBe(true)
})

test('runLoadContentLaterForCreatedViewlets starts deferred loading for newly rendered viewlets', async () => {
  const loadContentLater = jest.fn(async (_state: unknown) => {})
  const viewletState = { uid: 42 }
  ViewletStates.set(42, {
    factory: {
      Commands: {
        loadContentLater,
      },
    },
    renderedState: viewletState,
    state: viewletState,
  })

  ViewletManager.runLoadContentLaterForCreatedViewlets([['Viewlet.createFunctionalRoot', 'EditorText', 42, true]])
  await Promise.resolve()

  expect(loadContentLater).toHaveBeenCalledTimes(1)
  expect(loadContentLater).toHaveBeenCalledWith(viewletState)
})

test('render adds uid to setPatches command', () => {
  const patches = [{ type: 1 }]
  const mockModule = {
    render: [
      {
        apply() {
          return ['Viewlet.setPatches', patches]
        },
        isEqual() {
          return false
        },
      },
    ],
  }

  const commands = ViewletManager.render(mockModule, {}, {}, 42)

  expect(commands).toEqual([['Viewlet.setPatches', 42, patches]])
})

test('render inserts the uid into tree patch commands', () => {
  const patches = [{ type: 1 }]
  const mockModule = {
    render: [
      {
        apply() {
          return ['Viewlet.setTreePatches', patches]
        },
        isEqual() {
          return false
        },
      },
    ],
  }

  const commands = ViewletManager.render(mockModule, {}, {}, 42)

  expect(commands).toEqual([['Viewlet.setTreePatches', 42, patches]])
})

test('render sends action updates to a linked actions root', () => {
  const oldState = {
    uid: 42,
    viewMode: 1,
  }
  const newState = {
    ...oldState,
    viewMode: 2,
  }
  const mockModule = {
    render: [],
    renderActions: {
      apply() {
        return ['updated-actions']
      },
      isEqual() {
        return false
      },
    },
  }
  ViewletStates.set(42, {
    actionsUid: 99,
    factory: mockModule,
    renderedState: oldState,
    state: newState,
  })

  const commands = ViewletManager.render(mockModule, oldState, newState, 42, -1)

  expect(commands).toEqual([['Viewlet.setDom2', 99, ['updated-actions']]])
})

test('load omits empty event listener registration for a new root', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)
  const mockModule = {
    create: jest.fn(() => ({ uid: 9 })),
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state) => state),
    render: [],
    renderEventListeners: jest.fn(() => []),
  }

  const viewlet = {
    disposed: false,
    getModule: async () => mockModule,
    id: 'EmptyListenerTest',
    show: false,
    type: 0,
    uid: 9,
    uri: '',
  }
  const commands = await ViewletManager.load(viewlet)

  expect(commands).toEqual([['Viewlet.createFunctionalRoot', 'EmptyListenerTest', 9, true]])
})

test('load associates a direct-render root with its worker rpc', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)
  const Commands = {}
  Object.defineProperty(Commands, '__directEventRpcId', {
    value: 'TestWorker',
  })
  const mockModule = {
    Commands,
    create: jest.fn(() => ({ uid: 9 })),
    hasDirectRender: true,
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state) => state),
    render: [],
    renderEventListeners: jest.fn(() => []),
  }
  const viewlet = {
    disposed: false,
    getModule: async () => mockModule,
    id: 'DirectEventTest',
    show: false,
    type: 0,
    uid: 9,
    uri: '',
  }

  const commands = await ViewletManager.load(viewlet)

  expect(commands).toEqual([['Viewlet.createFunctionalRoot', 'DirectEventTest', 9, true, 'TestWorker']])
})

test('load does not invoke the renderer for empty event listeners on a new root', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)
  const mockModule = {
    create: jest.fn(() => ({ uid: 10 })),
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state) => state),
    render: [],
    renderEventListeners: jest.fn(() => []),
  }

  const viewlet = {
    disposed: false,
    getModule: async () => mockModule,
    id: 'DirectEmptyListenerTest',
    show: false,
    type: 0,
    uid: 10,
    uri: '',
  }
  await ViewletManager.load(viewlet)

  expect(RendererProcess.invoke).not.toHaveBeenCalledWith('Viewlet.registerEventListenerSet', expect.anything(), expect.anything())
})

test.each([1, 1.5, 3, 10])('load registers the current scroll speed %s for a new root', async (scrollSpeed) => {
  PreferencesState.set('application.scrollspeed', scrollSpeed)
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)
  const eventListeners = [{ name: 'click', params: ['handleClick'] }]
  const mockModule = {
    create: jest.fn(() => ({ uid: 11 })),
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state) => state),
    render: [],
    renderEventListeners: jest.fn(() => eventListeners),
  }

  const viewlet = {
    disposed: false,
    getModule: async () => mockModule,
    id: 'NonEmptyListenerTest',
    show: false,
    type: 0,
    uid: 11,
    uri: '',
  }
  const commands = await ViewletManager.load(viewlet)

  expect(commands).toEqual([
    ['Viewlet.setEventListenerSet', 11, expect.any(Number), scrollSpeed],
    ['Viewlet.createFunctionalRoot', 'NonEmptyListenerTest', 11, true],
  ])
})

test('load registers the Firefox-specific default speed for a new root', async () => {
  browser = 'firefox'
  PreferencesState.set('application.scrollspeed', 2)
  PreferencesState.set('application.scrollspeed.firefox', 5)
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)
  const eventListeners = [{ name: 'wheel', params: ['handleWheel', 'event.deltaY'] }]
  const mockModule = {
    create: jest.fn(() => ({ uid: 12 })),
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state) => state),
    render: [],
    renderEventListeners: jest.fn(() => eventListeners),
  }
  const viewlet = {
    disposed: false,
    getModule: async () => mockModule,
    id: 'FirefoxScrollSpeedTest',
    show: false,
    type: 0,
    uid: 12,
    uri: '',
  }

  const commands = await ViewletManager.load(viewlet)

  expect(commands).toEqual([
    ['Viewlet.setEventListenerSet', 12, expect.any(Number), 5],
    ['Viewlet.createFunctionalRoot', 'FirefoxScrollSpeedTest', 12, true],
  ])
})

const createListenerModule = (renderEventListeners: (state: any) => readonly any[]) => ({
  create: jest.fn((uid) => ({ uid })),
  hasFunctionalEvents: true,
  hasFunctionalRender: true,
  hasFunctionalRootRender: true,
  loadContent: jest.fn((state) => state),
  render: [],
  renderEventListeners,
})

const loadListenerViewlet = (id: string, uid: number, mockModule: any, extra: any = {}): Promise<any> => {
  return ViewletManager.load({ disposed: false, getModule: async () => mockModule, id, show: false, type: 0, uid, uri: '', ...extra })
}

const getRegisteredSets = () => {
  return jest.mocked(RendererProcess.invoke).mock.calls.filter(([command]) => command === 'Viewlet.registerEventListenerSet')
}

test('load sends the event listeners of a view type once, also for concurrent first loads', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  jest.mocked(RendererProcess.invoke).mockImplementation((command) => (command === 'Viewlet.registerEventListenerSet' ? promise : Promise.resolve()))
  const mockModule = createListenerModule(() => [{ name: 'handleClick', params: ['handleClickShared'] }])

  const first = loadListenerViewlet('SharedListenerTest', 21, mockModule)
  let secondLoaded = false
  const second = loadListenerViewlet('SharedListenerTest', 22, mockModule).then((commands) => {
    secondLoaded = true
    return commands
  })
  await new Promise((r) => setTimeout(r, 0))
  expect(getRegisteredSets()).toHaveLength(1)
  expect(secondLoaded).toBe(false)
  resolve()
  const [firstCommands, secondCommands] = await Promise.all([first, second])
  const laterCommands = await loadListenerViewlet('SharedListenerTest', 23, mockModule)

  const [[, key, eventListeners]] = getRegisteredSets()
  expect(getRegisteredSets()).toHaveLength(1)
  expect(eventListeners).toEqual([{ name: 'handleClick', params: ['handleClickShared'] }])
  expect(firstCommands[0]).toEqual(['Viewlet.setEventListenerSet', 21, key, 1])
  expect(secondCommands[0]).toEqual(['Viewlet.setEventListenerSet', 22, key, 1])
  expect(laterCommands[0]).toEqual(['Viewlet.setEventListenerSet', 23, key, 1])
})

test('a view that is disposed while its event listeners are registered does not affect later views', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  jest.mocked(RendererProcess.invoke).mockImplementation((command) => (command === 'Viewlet.registerEventListenerSet' ? promise : Promise.resolve()))
  const mockModule = createListenerModule(() => [{ name: 'handleClick', params: ['handleClickDisposed'] }])
  const viewlet = { disposed: false, getModule: async () => mockModule, id: 'DisposedListenerTest', show: false, type: 0, uid: 24, uri: '' }

  const disposed = ViewletManager.load(viewlet)
  await new Promise((r) => setTimeout(r, 0))
  viewlet.disposed = true
  resolve()

  expect(await disposed).toBeUndefined()
  const commands = await loadListenerViewlet('DisposedListenerTest', 25, mockModule)
  expect(getRegisteredSets()).toHaveLength(1)
  expect(commands[0]).toEqual(['Viewlet.setEventListenerSet', 25, getRegisteredSets()[0][1], 1])
})

test('event listeners that depend on the instance get their own set', async () => {
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)
  const mockModule = createListenerModule((state) => [{ name: 'handleClick', params: ['handleClickInstance', state.uid] }])

  const firstCommands = await loadListenerViewlet('InstanceListenerTest', 26, mockModule)
  const secondCommands = await loadListenerViewlet('InstanceListenerTest', 27, mockModule)

  const [first, second] = getRegisteredSets()
  expect(first[2]).toEqual([{ name: 'handleClick', params: ['handleClickInstance', 26] }])
  expect(second[2]).toEqual([{ name: 'handleClick', params: ['handleClickInstance', 27] }])
  expect(first[1]).not.toBe(second[1])
  expect(firstCommands[0][2]).toBe(first[1])
  expect(secondCommands[0][2]).toBe(second[1])
})

test('load restores state from a viewlet instance storage key', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation((command, _storageType, key) => {
    if (command === 'WebStorage.getItem') {
      expect(key).toBe('viewlet::search-editor://1/Search')
      return JSON.stringify({ value: 'needle' })
    }
    return undefined
  })
  const mockModule = {
    create: jest.fn(() => ({ uid: 12, uri: 'search-editor://1/Search' })),
    getStorageKey: (state) => state.uri,
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state, _savedState) => state),
    render: [],
    renderEventListeners: jest.fn(() => []),
  }
  const viewlet = {
    disposed: false,
    getModule: async () => mockModule,
    id: 'Search',
    show: false,
    type: 0,
    uid: 12,
    uri: 'search-editor://1/Search',
  }

  await ViewletManager.load(viewlet, false, true)

  expect(mockModule.loadContent).toHaveBeenCalledWith(expect.objectContaining({ uri: 'search-editor://1/Search' }), { value: 'needle' })
})

test.each([
  ['document', { uri: 'file:///one.mp4', currentTime: 3 }],
  ['legacy', { uri: 'file:///one.mp4' }],
])('load restores %s extension editor state', async (source, savedState) => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation((command, _storageType, key) => {
    if (command === 'WebStorage.getItem') {
      const expectedKey = source === 'document' ? 'viewlet::ExtensionView:["file:///one.mp4",""]' : 'viewlet::ExtensionView'
      if (key === expectedKey) {
        return JSON.stringify(savedState)
      }
    }
    return undefined
  })
  const mockModule = {
    create: jest.fn(() => ({ uid: 12, uri: 'file:///one.mp4' })),
    getLegacyStorageKey: () => 'ExtensionView',
    getStorageKey: () => 'ExtensionView:["file:///one.mp4",""]',
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state, _savedState) => state),
    render: [],
    renderEventListeners: jest.fn(() => []),
  }
  const viewlet = {
    disposed: false,
    getModule: async () => mockModule,
    id: 'ExtensionView',
    show: false,
    type: 0,
    uid: 12,
    uri: 'file:///one.mp4',
  }

  await ViewletManager.load(viewlet, false, true)

  expect(mockModule.loadContent).toHaveBeenCalledWith(expect.objectContaining({ uri: 'file:///one.mp4' }), savedState)
})

test('load reconciles widget declarations before returning initial render commands', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)
  const layoutState = ViewletLayout.create(1)
  ViewletStates.set(1, {
    factory: {},
    moduleId: 'Layout',
    renderedState: layoutState,
    state: layoutState,
  })
  ViewletStates.set('Layout', ViewletStates.getInstance(1))
  const mockModule = {
    create: jest.fn(() => ({ uid: 9 })),
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state) => state),
    render: [
      {
        apply: jest.fn(() => [['Viewlet.setWidgets', 9, 1, [20]]]),
        isEqual: jest.fn(() => false),
        multiple: true,
      },
    ],
    renderEventListeners: jest.fn(() => []),
  }
  const viewlet = {
    disposed: false,
    getModule: async () => mockModule,
    id: 'WidgetOwnerTest',
    show: false,
    type: 0,
    uid: 9,
    uri: '',
  }

  const commands = await ViewletManager.load(viewlet)

  expect(commands.some((command) => command[0] === 'Viewlet.setWidgets')).toBe(false)
  expect(ViewletStates.getState('Layout').widgetReferences).toEqual([{ parentUid: 9, uid: 20 }])
})

test('extension view render supports functional events', () => {
  expect(ViewletExtensionViewRender.hasFunctionalEvents).toBe(true)
})

test('extension view applies scroll position after patches', () => {
  const actionsDom: readonly unknown[] = []
  const dom: readonly unknown[] = []
  const oldState = {
    actionsDom,
    commands: [],
    css: '',
    cssId: '',
    dom,
    focusSelector: '',
    kind: 'virtualDom',
    patches: [],
    title: 'Testing',
    uid: 1,
  }
  const patches = [{ type: 1 }]
  const newState = {
    ...oldState,
    commands: [['Viewlet.setProperty', 1, '.Messages', 'scrollTop', 9_999_999]],
    patches,
  }

  const commands = ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 1)

  expect(commands).toEqual([
    ['Viewlet.setPatches', 1, patches],
    ['Viewlet.setProperty', 1, '.Messages', 'scrollTop', 9_999_999],
  ])
})

test('concurrent side effect commands preserve completed state changes', async () => {
  const createDeferred = () => {
    let resolve: () => void = () => {}
    const promise = new Promise<void>((resolvePromise) => {
      resolve = resolvePromise
    })
    return { promise, resolve }
  }
  const mainDeferred = createDeferred()
  const titleBarDeferred = createDeferred()
  const activityBarDeferred = createDeferred()
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)
  const mockModule = {
    CommandsWithSideEffects: {
      loadActivityBar: async (state) => {
        await activityBarDeferred.promise
        return {
          commands: [],
          newState: {
            ...state,
            activityBarId: 3,
          },
        }
      },
      loadMain: async (state) => {
        await mainDeferred.promise
        return {
          commands: [],
          newState: {
            ...state,
            mainId: 1,
          },
        }
      },
      loadTitleBar: async (state) => {
        await titleBarDeferred.promise
        return {
          commands: [],
          newState: {
            ...state,
            titleBarId: 2,
          },
        }
      },
    },
    create: jest.fn(() => ({
      activityBarId: -1,
      mainId: -1,
      titleBarId: -1,
      uid: 7,
    })),
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state) => state),
    render: [
      {
        apply: jest.fn(() => []),
        isEqual: jest.fn(() => false),
      },
    ],
  }
  const getModule = async () => mockModule

  const viewlet = {
    disposed: false,
    focus: false,
    getModule,
    id: 'ConcurrentLayout',
    show: false,
    type: 0,
    uid: 7,
    uri: '',
  }
  await ViewletManager.load(viewlet)

  const mainPromise = Command.execute('ConcurrentLayout.loadMain')
  const titleBarPromise = Command.execute('ConcurrentLayout.loadTitleBar')
  const activityBarPromise = Command.execute('ConcurrentLayout.loadActivityBar')
  await Promise.resolve()
  mainDeferred.resolve()
  await mainPromise
  titleBarDeferred.resolve()
  await titleBarPromise
  activityBarDeferred.resolve()
  await activityBarPromise

  expect(ViewletStates.getState('ConcurrentLayout')).toMatchObject({
    activityBarId: 3,
    mainId: 1,
    titleBarId: 2,
  })
})

test('functional getStatusBarVisible command returns its boolean value', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)
  const mockModule = {
    Commands: {
      getStatusBarVisible: (state) => state.statusBarVisible,
    },
    create: jest.fn(() => ({
      statusBarVisible: false,
      uid: 8,
    })),
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state) => state),
    render: [],
  }
  const getModule = async () => mockModule
  const viewlet = {
    disposed: false,
    focus: false,
    getModule,
    id: 'StatusBarQueryTest',
    show: false,
    type: 0,
    uid: 8,
    uri: '',
  }

  await ViewletManager.load(viewlet)

  await expect(Command.execute('StatusBarQueryTest.getStatusBarVisible')).resolves.toBe(false)
})

test('functional commands run afterRender after updating the renderer', async () => {
  const callOrder: string[] = []
  const oldState = { content: 'old', uid: 15 }
  const newState = { content: 'new', uid: 15 }
  const afterRender = jest.fn(async (_oldState: Readonly<typeof oldState>, _newState: Readonly<typeof newState>): Promise<void> => {
    callOrder.push('afterRender')
  })
  const mockModule = {
    Commands: {
      update: jest.fn(async (): Promise<typeof newState> => newState),
    },
    afterRender,
    create: jest.fn((): typeof oldState => oldState),
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state: Readonly<typeof oldState>): Readonly<typeof oldState> => state),
    render: [
      {
        apply: jest.fn((): string[][] => [['Viewlet.setText', 'new']]),
        isEqual: jest.fn((): boolean => false),
        multiple: true,
      },
    ],
  }
  const viewlet = {
    disposed: false,
    focus: false,
    getModule: async (): Promise<typeof mockModule> => mockModule,
    id: 'AfterRenderTest',
    show: false,
    type: 0,
    uid: 15,
    uri: '',
  }
  await ViewletManager.load(viewlet)
  jest.mocked(RendererProcess.invoke).mockImplementation(async (): Promise<void> => {
    callOrder.push('render')
  })

  await Command.execute('AfterRenderTest.update')

  expect(callOrder).toEqual(['render', 'afterRender'])
  expect(afterRender).toHaveBeenCalledWith(oldState, newState)
})

test('extension view render sends a dynamic title to its parent', () => {
  const dom = []
  const oldState = {
    commands: [],
    dom,
    kind: 'virtualDom',
    patches: [],
    title: 'Testing',
  }
  const newState = {
    ...oldState,
    title: 'Testing: Updated',
  }

  const commands = ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 1, 2)

  expect(commands).toEqual([['Viewlet.send', 2, 'setTitle', 'Testing: Updated']])
})

test('extension view render does not send a dynamic title to the root parent sentinel', () => {
  const oldState = {
    commands: [],
    dom: [],
    kind: 'virtualDom',
    patches: [],
    title: 'Testing',
  }
  const newState = {
    ...oldState,
    title: 'Testing: Updated',
  }

  const commands = ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 1, -1)

  expect(commands).toEqual([])
})

test('extension view render keeps the parent actions state in sync', () => {
  const parentState = {
    actionsUid: 3,
    childUid: 1,
    pending: true,
    uid: 2,
  }
  const parentRenderedState = {
    ...parentState,
    pending: false,
  }
  ViewletStates.set(2, {
    factory: {
      setActionsDom(state, actionsDom) {
        return {
          commands: [['Viewlet.setDom2', state.actionsUid, actionsDom]],
          handled: true,
          renderParent: false,
          statePatch: {},
        }
      },
    },
    renderedState: parentRenderedState,
    state: parentState,
  })
  const dom = []
  const oldState = {
    actionsDom: ['old-actions'],
    commands: [],
    dom,
    kind: 'virtualDom',
    patches: [],
    title: 'Testing',
  }
  const newState = {
    ...oldState,
    actionsDom: ['new-actions'],
  }

  const commands = ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 1, 2)

  expect(commands).toEqual([['Viewlet.setDom2', 3, ['new-actions']]])
  expect(ViewletStates.getState(2)).toEqual(parentState)
  expect(ViewletStates.getInstance(2).renderedState).toEqual(parentRenderedState)
})

test('repeated stale extension action renders do not send unsupported commands to the renderer process', () => {
  const parentState = {
    ...ViewletLayout.create(3),
    previewId: 8,
  }
  ViewletStates.set(3, {
    factory: ViewletLayout,
    renderedState: parentState,
    state: parentState,
  })

  const commands = Array.from({ length: 100 }, (_, index) => {
    const oldState = {
      actionsDom: [`old-actions-${index}`],
      commands: [],
      dom: [],
      kind: 'virtualDom',
      patches: [],
      title: 'Testing',
    }
    const newState = {
      ...oldState,
      actionsDom: [`new-actions-${index}`],
    }
    return ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 7, 3)
  }).flat()

  expect(commands).toEqual([])
})

test('extension view render creates preview actions and adds them to the layout', () => {
  const parentState = {
    ...ViewletLayout.create(2),
    previewActionsEventListeners: ['click'],
    previewId: 7,
    previewViewletId: 'ExtensionView',
    previewVisible: true,
  }
  ViewletStates.set(2, {
    factory: ViewletLayout,
    renderedState: parentState,
    state: parentState,
  })
  const dom = []
  const oldState = {
    actionsDom: [],
    commands: [],
    dom,
    kind: 'virtualDom',
    parentUid: 2,
    patches: [],
    title: 'Testing',
  }
  const newState = {
    ...oldState,
    actionsDom: ['new-actions'],
  }

  const commands = ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 7, 2)

  expect(commands.slice(0, 4)).toEqual([
    ['Viewlet.createFunctionalRoot', 'ExtensionView', 1, true],
    ['Viewlet.registerEventListeners', 1, ['click']],
    ['Viewlet.setDom2', 1, ['new-actions']],
    ['Viewlet.setUid', 1, 7],
  ])
  expect(commands[4][0]).toBe('Viewlet.setDom2')
  expect(ViewletStates.getState(2).previewActionsUid).toBe(1)
})

test('repeated extension view action renders register preview action listeners only once', () => {
  const eventListeners = [{ name: 'handleClick', params: ['handleClick', 'event.target.name'] }]
  const parentState = {
    ...ViewletLayout.create(2),
    previewActionsEventListeners: eventListeners,
    previewId: 7,
    previewViewletId: 'ExtensionView',
    previewVisible: true,
  }
  ViewletStates.set(2, {
    factory: ViewletLayout,
    renderedState: parentState,
    state: parentState,
  })

  const commands = Array.from({ length: 20 }, (_, index) => {
    const oldState = {
      actionsDom: index === 0 ? [] : [`actions-${index - 1}`],
      commands: [],
      dom: [],
      kind: 'virtualDom',
      parentUid: 2,
      patches: [],
      title: 'Testing',
    }
    const newState = {
      ...oldState,
      actionsDom: [`actions-${index}`],
    }
    return ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 7, 2)
  }).flat()

  const registerCommands = commands.filter((command) => command[0] === 'Viewlet.registerEventListeners')
  expect(registerCommands).toEqual([['Viewlet.registerEventListeners', ViewletStates.getState(2).previewActionsUid, eventListeners]])
  const actionsUid = ViewletStates.getState(2).previewActionsUid
  expect(commands.filter((command) => command[0] === 'Viewlet.setDom2' && command[1] === actionsUid)).toHaveLength(20)
})

test('extension view render keeps the parent title state in sync', () => {
  const parentRenderedState = {
    childUid: 1,
    pending: false,
    title: 'Testing',
    uid: 2,
  }
  const parentState = {
    ...parentRenderedState,
    pending: true,
  }
  ViewletStates.set(2, {
    factory: {
      render: [
        {
          apply(_oldState, newState) {
            return ['Viewlet.setDom2', [newState.title]]
          },
          isEqual(oldState, newState) {
            return oldState.title === newState.title
          },
        },
      ],
      setTitle(state, title) {
        return {
          ...state,
          title,
        }
      },
    },
    renderedState: parentRenderedState,
    state: parentState,
  })
  const dom = []
  const oldState = {
    commands: [],
    dom,
    kind: 'virtualDom',
    patches: [],
    title: 'Testing',
  }
  const newState = {
    ...oldState,
    title: 'Testing: Updated',
  }

  const commands = ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 1, 2)

  expect(commands).toEqual([['Viewlet.setDom2', 2, ['Testing: Updated']]])
  expect(ViewletStates.getState(2)).toEqual({
    childUid: 1,
    pending: true,
    title: 'Testing: Updated',
    uid: 2,
  })
  expect(ViewletStates.getInstance(2).renderedState).toEqual({
    childUid: 1,
    pending: false,
    title: 'Testing: Updated',
    uid: 2,
  })
})

test('preview title render updates the owning browser tab by child uid', () => {
  const tab = { previewUid: 1, title: 'HTML Preview' }
  const parentState = { selectedTabIndex: 0, tabs: [tab], title: 'HTML Preview', uid: 2 }
  const factory = {
    setChildTitle(state, childUid, title) {
      const index = state.tabs.findIndex((candidate) => candidate.previewUid === childUid)
      if (index === -1) return state
      const tabs = state.tabs.with(index, { ...state.tabs[index], title: title || 'HTML Preview' })
      return { ...state, tabs, title: index === state.selectedTabIndex ? tabs[index].title : state.title }
    },
  }
  ViewletStates.set(2, { factory, renderedState: parentState, state: parentState })

  ViewletManager.render(
    {
      renderTitle: {
        isEqual(oldState, newState) {
          return oldState.title === newState.title
        },
        apply(_oldState, newState) {
          return newState.title
        },
      },
    },
    { title: 'HTML Preview' },
    { title: 'First document' },
    1,
    2,
  )

  expect(ViewletStates.getState(2).tabs[0].title).toBe('First document')
  expect(ViewletStates.getState(2).title).toBe('First document')
})

test('extension view render sends a title command while loading a new child', () => {
  const parentState = {
    childUid: 3,
    title: 'Search',
    uid: 2,
  }
  ViewletStates.set(2, {
    factory: {
      setTitle(state, title) {
        return {
          ...state,
          title,
        }
      },
    },
    renderedState: parentState,
    state: parentState,
  })
  const dom = []
  const oldState = {
    commands: [],
    dom,
    kind: 'virtualDom',
    patches: [],
    title: 'Testing',
  }
  const newState = {
    ...oldState,
    title: 'Testing: Updated',
  }

  const commands = ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 1, 2)

  expect(commands).toEqual([['Viewlet.send', 2, 'setTitle', 'Testing: Updated']])
  expect(ViewletStates.getState(2)).toBe(parentState)
})

test('extension view render ignores a title update when the parent cannot receive it', () => {
  const parentState = {
    childUid: 3,
    title: 'Search',
    uid: 2,
  }
  ViewletStates.set(2, {
    factory: {},
    renderedState: parentState,
    state: parentState,
  })
  const oldState = {
    commands: [],
    dom: [],
    kind: 'virtualDom',
    patches: [],
    title: 'Testing',
  }
  const newState = {
    ...oldState,
    title: 'Testing: Updated',
  }

  const commands = ViewletManager.render(ViewletExtensionViewRender, oldState, newState, 1, 2)

  expect(commands).toEqual([])
})

test.skip('load', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const mockModule = {
    create: jest.fn(() => {
      return {
        x: 0,
      }
    }),
    loadContent: jest.fn(async (state) => {
      return {
        // @ts-ignore
        ...state,
        x: 42,
      }
    }),
    contentLoaded: jest.fn(),
  }
  const getModule = async () => {
    return mockModule
  }
  const state = ViewletManager.create(getModule, 'test', 0, '', 0, 0, 0, 0)
  // @ts-ignore
  await ViewletManager.load(state)
  expect(mockModule.create).toHaveBeenCalledTimes(1)
  expect(mockModule.loadContent).toHaveBeenCalledTimes(1)
  expect(mockModule.loadContent).toHaveBeenCalledWith({ x: 0 })
  expect(mockModule.contentLoaded).toHaveBeenCalledTimes(1)
  expect(mockModule.contentLoaded).toHaveBeenCalledWith({ x: 42 })
  expect(ViewletStates.getInstance('test')).toBeDefined()
})

test('load - race condition', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const mockModule = {
    create: jest.fn(() => {
      return {
        x: 0,
        version: 0,
      }
    }),
    loadContent: jest.fn(async (state) => {
      // @ts-ignore
      state.version = 11
      return {
        // @ts-ignore
        ...state,
        x: 42,
      }
    }),
    contentLoaded: jest.fn(),
  }
  const getModule = async () => {
    return mockModule
  }
  const state = ViewletManager.create(getModule, 'test', 0, 'test', 0, 0, 0, 0)
  // @ts-ignore
  const promise = ViewletManager.load(state)
  state.version++
  await promise
  expect(mockModule.create).toHaveBeenCalledTimes(1)
  expect(mockModule.loadContent).toHaveBeenCalledTimes(1)
  // @ts-ignore
  expect(mockModule.loadContent).toHaveBeenCalledWith({ uid: 1, x: 0, version: 11 }, undefined)
  expect(mockModule.contentLoaded).not.toHaveBeenCalled()
})

test('load applies the latest resize received before the viewlet instance is registered', async () => {
  const resizeEffect = jest.fn()
  const mockModule = {
    create: jest.fn((uid: number) => ({ uid, x: 0, y: 0, width: 0, height: 0 })),
    hasFunctionalResize: true,
    loadContent: jest.fn(async (state: { uid: number }) => {
      await Viewlet.resize(state.uid, { x: 10, y: 20, width: 300, height: 200 })
      await Viewlet.resize(state.uid, { x: 40, y: 50, width: 800, height: 600 })
      return { ...state, browserViewId: 1 }
    }),
    resize: jest.fn((state: { browserViewId?: number }, dimensions: { x: number; y: number; width: number; height: number }) => ({
      ...state,
      ...dimensions,
    })),
    resizeEffect,
  }
  const state = ViewletManager.create(async () => mockModule, 'test', 0, '', 0, 0, 0, 0)

  await ViewletManager.load(state)

  expect(mockModule.resize).toHaveBeenCalledTimes(1)
  expect(mockModule.resize).toHaveBeenCalledWith(expect.objectContaining({ browserViewId: 1 }), { x: 40, y: 50, width: 800, height: 600 })
  expect(resizeEffect).toHaveBeenCalledWith(expect.objectContaining({ x: 40, y: 50, width: 800, height: 600 }))
  expect(Viewlet.getState(1)).toMatchObject({ x: 40, y: 50, width: 800, height: 600 })
})

test('load should mark the loaded instance as focused for its module type', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const mockModule = {
    create: jest.fn(() => {
      return {
        x: 0,
      }
    }),
    loadContent: jest.fn(async (state) => {
      return {
        // @ts-ignore
        ...state,
        x: 42,
      }
    }),
  }
  const getModule = async () => {
    return mockModule
  }
  const state = {
    ...ViewletManager.create(getModule, 'chat-debug-instance', 0, 'test', 0, 0, 0, 0),
    disposed: false,
    moduleId: 'ChatDebug',
  }

  await ViewletManager.load(state)

  expect(ViewletStates.getFocusedInstanceByType('ChatDebug')).toBe(1)
})

test('loading an unfocused preview does not redirect source editor keyboard commands', async () => {
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)
  ApplicationRegistry.create({ id: 'preview', layoutUid: 90, href: '/', workspacePath: '/', workspaceUri: 'memfs:///' })
  ViewletStates.state.focusedInstanceByType.Editor = 42
  const module = {
    create: jest.fn(() => ({})),
    loadContent: jest.fn(async (state) => state),
    hasFunctionalRender: true,
    render: () => [
      ['Viewlet.setFocusContext', 1, 1],
      ['Viewlet.focus', 1],
    ],
  }
  const viewlet = { ...ViewletManager.create(async () => module, 'Editor', 0, 'test', 0, 0, 600, 800), applicationId: 'preview', moduleId: 'Editor' }
  try {
    const commands = await ViewletManager.load({ ...viewlet, show: false }, false, false)
    expect(commands).not.toEqual(expect.arrayContaining([['Viewlet.focus', 1]]))
    expect(ViewletStates.state.focusedInstanceByType.Editor).toBe(42)
  } finally {
    ViewletStates.reset()
    ApplicationRegistry.remove('preview')
  }
})

test('load - custom error renderer preserves the original error and does not append a detached viewlet', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)
  const error = new RangeError('Maximum call stack size exceeded')
  // @ts-ignore
  error.codeFrame = `  10 | result.push(...treeToArray(child))
     |        ^`
  const errorDom = [{ childCount: 0, type: 1 }]
  const renderError = jest.fn((_error: unknown, _message: string) => errorDom)
  const getModule = async (id?: string) => {
    if (id === 'EditorTextError') {
      return {
        render: renderError,
      }
    }
    return {
      create() {
        return {
          uid: 42,
        }
      },
      customErrorRenderer: 'EditorTextError',
      loadContent() {
        throw error
      },
    }
  }
  const viewlet = {
    append: false,
    disposed: false,
    getModule,
    id: 'EditorText',
    parentUid: -1,
    setBounds: false,
    show: false,
    type: 0,
    uid: 42,
    uri: '/tmp/large.heapsnapshot',
  }

  const commands = await ViewletManager.load(viewlet)

  expect(renderError).toHaveBeenCalledWith(
    error,
    `RangeError: Maximum call stack size exceeded

  10 | result.push(...treeToArray(child))
     |        ^

    at treeToArray (editorWorkerMain.js:10:8)`,
  )
  expect(commands).toEqual([
    ['Viewlet.create', 'Error', 42],
    ['Viewlet.create', 'EditorTextError', 42],
    ['Viewlet.setDom2', 42, errorDom],
  ])
})

test('load - renders a syntax highlighted generic error', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)
  const syntaxHighlightedCodeFrame = [
    {
      childCount: 1,
      className: 'SyntaxHighlightedCodeFrame',
      type: VirtualDomElements.Pre,
    },
    {
      childCount: 0,
      text: 'throw error',
      type: VirtualDomElements.Text,
    },
  ]
  const error = new TypeError('Oops')
  // @ts-ignore
  error.syntaxHighlightedCodeFrame = syntaxHighlightedCodeFrame
  const getModule = async () => ({
    create() {
      return { uid: 42 }
    },
    loadContent() {
      throw error
    },
  })
  const viewlet = {
    append: false,
    disposed: false,
    getModule,
    id: 'VideoPreview',
    parentUid: -1,
    setBounds: false,
    show: false,
    type: 0,
    uid: 42,
    uri: 'test://video.mp4',
  }

  const commands = await ViewletManager.load(viewlet)

  expect(commands).toEqual([
    ['Viewlet.create', 'Error', 42],
    [
      'Viewlet.setDom2',
      42,
      [
        {
          childCount: 3,
          className: 'Viewlet Error',
          type: VirtualDomElements.Div,
        },
        {
          childCount: 1,
          className: 'ViewletErrorMessage',
          type: VirtualDomElements.Div,
        },
        {
          childCount: 0,
          text: 'TypeError: Oops',
          type: VirtualDomElements.Text,
        },
        ...syntaxHighlightedCodeFrame,
        {
          childCount: 1,
          className: 'ViewletErrorStack',
          type: VirtualDomElements.Pre,
        },
        {
          childCount: 0,
          text: '    at treeToArray (editorWorkerMain.js:10:8)',
          type: VirtualDomElements.Text,
        },
      ],
    ],
  ])
})

test.skip('load - error - no create method', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const getModule = async () => {
    return {}
  }
  const state = ViewletManager.create(getModule, 'test', 0, 'test', 0, 0, 0, 0)
  // @ts-ignore
  expect(await ViewletManager.load(state)).toEqual([
    ['Viewlet.create', 'Error', 1],
    ['Viewlet.setBounds', 1, 0, 0, 0, 0],
    ['Viewlet.send', 1, 'setMessage', 'TypeError: module.create is not a function'],
  ])
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(3)
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(2, 'Viewlet.loadModule', '')
})

test.skip('load - error - create method throws error', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const getModule = async () => {
    return {
      create() {
        throw new TypeError('x is not a function')
      },
    }
  }
  const state = ViewletManager.create(getModule, '', 0, '', 0, 0, 0, 0)
  // @ts-ignore
  expect(await ViewletManager.load(state)).toEqual([
    ['Viewlet.create', 'Error', 1],
    ['Viewlet.setBounds', 1, 0, 0, 0, 0],
    ['Viewlet.send', 1, 'setMessage', 'TypeError: x is not a function'],
  ])
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(3)
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(2, 'Viewlet.loadModule', '')
})

test.skip('load - error - no loadContent method', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const getModule = async () => {
    return {
      create() {
        return {}
      },
    }
  }
  const state = ViewletManager.create(getModule, '', 0, '', 0, 0, 0, 0)
  // @ts-ignore
  expect(await ViewletManager.load(state)).toEqual([
    ['Viewlet.create', 'Error', 1],
    ['Viewlet.setBounds', 1, 0, 0, 0, 0],
    ['Viewlet.send', 1, 'setMessage', 'TypeError: module.loadContent is not a function'],
  ])
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(3)
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(2, 'Viewlet.loadModule', '')
})

test.skip('load - error - loadContent method throws error', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const getModule = async () => {
    return {
      create() {
        return {
          x: 0,
        }
      },
      loadContent() {
        throw new TypeError('x is not a function')
      },
    }
  }
  const state = ViewletManager.create(getModule, '', 0, '', 0, 0, 0, 0)
  // @ts-ignore
  expect(await ViewletManager.load(state)).toEqual([
    ['Viewlet.create', 'Error', 1],
    ['Viewlet.setBounds', 1, 0, 0, 0, 0],
    ['Viewlet.send', 1, 'setMessage', 'TypeError: x is not a function'],
  ])
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(3)
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(2, 'Viewlet.loadModule', '')
})

test.skip('load - error - contentLoaded is not of type function', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const getModule = async () => {
    return {
      create() {
        return {}
      },
      async loadContent(state) {
        return {
          ...state,
        }
      },
      contentLoaded: 1,
    }
  }
  const state = ViewletManager.create(getModule, '', 0, '', 0, 0, 0, 0)
  // @ts-ignore
  expect(await ViewletManager.load(state)).toEqual([
    ['Viewlet.create', 'Error', 1],
    ['Viewlet.setBounds', 1, 0, 0, 0, 0],
    ['Viewlet.send', 1, 'setMessage', 'TypeError: module.contentLoaded is not a function'],
  ])
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(3)
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(2, 'Viewlet.loadModule', '')
})

test.skip('load - error - contentLoaded method throws error', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const getModule = async () => {
    return {
      create() {
        return {}
      },
      async loadContent(state) {
        return {
          ...state,
        }
      },
      contentLoaded() {
        throw new TypeError('x is not a function')
      },
    }
  }
  const state = ViewletManager.create(getModule, '', 0, '', 0, 0, 0, 0)
  // @ts-ignore
  expect(await ViewletManager.load(state)).toEqual([
    ['Viewlet.create', 'Error', 1],
    ['Viewlet.setBounds', 1, 0, 0, 0, 0],
    ['Viewlet.send', 1, 'setMessage', 'TypeError: x is not a function'],
  ])
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(3)
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(2, 'Viewlet.loadModule', '')
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(3, 'Viewlet.loadModule', 'Error')
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.loadModule', '')
})

test('load - canceled', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const mockModule = {
    create: jest.fn(() => {
      return {
        x: 0,
        version: 0,
      }
    }),
    loadContent: jest.fn(async (state) => {
      throw new CancelationError()
    }),
    contentLoaded: jest.fn(),
  }
  const getModule = async () => {
    return mockModule
  }
  const state = ViewletManager.create(getModule, 'test', 0, '', 0, 0, 0, 0)
  // @ts-ignore
  await ViewletManager.load(state)
  expect(mockModule.create).toHaveBeenCalledTimes(1)
  expect(mockModule.loadContent).toHaveBeenCalledTimes(1)
  // @ts-ignore
  expect(mockModule.loadContent).toHaveBeenCalledWith({ uid: 1, x: 0, version: 1 }, undefined)
  expect(mockModule.contentLoaded).not.toHaveBeenCalled()
  expect(ViewletStates.getInstance('test')).toBeUndefined()
})

test.skip('load - shouldApplyNewState returns false', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const mockModule = {
    create: jest.fn(() => {
      return {
        x: 0,
        version: 0,
      }
    }),
    loadContent: jest.fn(async (state) => {
      return {
        // @ts-ignore
        ...state,
        x: 1,
      }
    }),
    contentLoaded: jest.fn(),
    shouldApplyNewState() {
      return false
    },
  }
  const getModule = async () => {
    return mockModule
  }
  const state = ViewletManager.create(getModule, 'test', 0, '', 0, 0, 0, 0)
  // @ts-ignore
  await ViewletManager.load(state)
  expect(mockModule.create).toHaveBeenCalledTimes(1)
  expect(mockModule.loadContent).toHaveBeenCalledTimes(1)
  expect(mockModule.loadContent).toHaveBeenCalledWith({ x: 0, version: 1 })
  expect(mockModule.contentLoaded).not.toHaveBeenCalled()
  expect(ViewletStates.getInstance('test')).toBeUndefined()
})

test('backgroundLoad', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const mockModule = {
    create: jest.fn(() => {
      return {
        value: 0,
      }
    }),
    backgroundLoadContent: jest.fn(async (state, savedState) => {
      return {
        title: 'Test Title',
        uri: 'test://1',
      }
    }),
  }
  const getModule = jest.fn(async () => {
    return mockModule
  })
  const { title, uri } = await ViewletManager.backgroundLoad({
    getModule,
    id: 'test',
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    props: {
      value: 42,
    },
  })
  expect(title).toBe('Test Title')
  expect(uri).toBe('test://1')
  expect(getModule).toHaveBeenCalledTimes(1)
  // @ts-ignore
  expect(getModule).toHaveBeenCalledWith('test')
  expect(mockModule.backgroundLoadContent).toHaveBeenCalledTimes(1)
  expect(mockModule.backgroundLoadContent).toHaveBeenCalledWith(
    {
      value: 0,
    },
    { value: 42 },
  )
})

test('commands with side effects run afterRender after their bounds and DOM updates', async () => {
  const callOrder: string[] = []
  const oldState = { content: 'old', uid: 15 }
  const newState = { content: 'new', uid: 15 }
  const afterRender = jest.fn(async (_oldState: Readonly<typeof oldState>, _newState: Readonly<typeof newState>): Promise<void> => {
    callOrder.push('afterRender')
  })
  const mockModule = {
    CommandsWithSideEffects: {
      update: jest.fn(async (): Promise<any> => ({ newState, commands: [['Viewlet.setBounds', 15, 0, 0, 800, 600]] })),
    },
    afterRender,
    create: jest.fn((): typeof oldState => oldState),
    hasFunctionalRender: true,
    hasFunctionalRootRender: true,
    loadContent: jest.fn((state: Readonly<typeof oldState>): Readonly<typeof oldState> => state),
    render: [
      {
        apply: jest.fn((): string[][] => [['Viewlet.setText', 'new']]),
        isEqual: jest.fn((): boolean => false),
        multiple: true,
      },
    ],
  }
  const viewlet = {
    disposed: false,
    focus: false,
    getModule: async (): Promise<typeof mockModule> => mockModule,
    id: 'SideEffectAfterRenderTest',
    show: false,
    type: 0,
    uid: 15,
    uri: '',
  }
  await ViewletManager.load(viewlet)
  jest.mocked(RendererProcess.invoke).mockImplementation(async (): Promise<void> => {
    callOrder.push('render')
  })

  await Command.execute('SideEffectAfterRenderTest.update')

  expect(callOrder).toEqual(['render', 'afterRender'])
  expect(afterRender).toHaveBeenCalledWith(oldState, newState)
})

test('functional commands retain concurrent layout flags and compare hooks against the latest rendered state', async () => {
  const initial = { uid: 94, fullWidth: false, inputValue: '' }
  const latest = { ...initial, fullWidth: true }
  const afterRender = jest.fn()
  const factory = {
    Commands: {
      update: async (state: typeof initial) => {
        ViewletStates.setRenderedState(94, latest)
        return { ...state, inputValue: 'typed' }
      },
    },
    afterRender,
    create: () => initial,
    hasFunctionalRender: true,
    loadContent: (state: typeof initial) => state,
    render: [],
  }
  await ViewletManager.load({ getModule: async () => factory, id: 'ConcurrentBrowserInput', uid: 94, type: 0 })
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined as never)
  await Command.execute('ConcurrentBrowserInput.update')
  expect(ViewletStates.getState(94)).toEqual({ ...latest, inputValue: 'typed' })
  expect(afterRender).toHaveBeenCalledWith(latest, { ...latest, inputValue: 'typed' })
})

test('commands without an instance still run after the last viewlet is disposed', async () => {
  const refreshAll = Object.assign(
    jest.fn(async () => {}),
    { requiresInstance: false },
  )
  const factory = {
    Commands: { refreshAll },
    create: () => ({ uid: 93 }),
    loadContent: (state) => state,
    render: [],
  }
  await ViewletManager.load({ getModule: async () => factory, id: 'RefreshAll', uid: 93, type: 0 })
  await Command.execute('RefreshAll.refreshAll')
  expect(refreshAll).toHaveBeenLastCalledWith()
  ViewletStates.remove(93)
  refreshAll.mockClear()
  await Command.execute('RefreshAll.refreshAll')
  expect(refreshAll).toHaveBeenCalledTimes(1)
  expect(refreshAll).toHaveBeenLastCalledWith()
})

test.each(['command', 'lazy', 'targetUid', 'sideEffect', 'lazySideEffect', 'event'])(
  '%s commands share the viewlet queue through rendering and native visibility effects',
  async (kind) => {
    const Viewlet = await import('../src/parts/Viewlet/Viewlet.js')
    const GlobalEventBus = await import('../src/parts/GlobalEventBus/GlobalEventBus.js')
    const startedRendering = Promise.withResolvers<void>()
    const finishRendering = Promise.withResolvers<void>()
    const initial = { uid: 95, overlay: false }
    let nativeVisible = true
    const navigate = jest.fn(async (state: typeof initial) => {
      nativeVisible = true
      const newState = { ...state, overlay: false }
      return kind.includes('SideEffect') || kind === 'sideEffect' ? { newState, commands: [] } : newState
    })
    if (kind === 'targetUid') Object.assign(navigate, { targetUid: true })
    const factory = {
      name: 'QueuedBrowser',
      Events: kind === 'event' ? { 'queued-browser-event': navigate } : {},
      create: () => initial,
      loadContent: (state) => state,
      hasFunctionalRender: true,
      serializeCommands: true,
      Commands: {
        showOverlay: (state) => ({ ...state, overlay: true }),
        ...(['command', 'targetUid'].includes(kind) ? { navigate } : {}),
      },
      LazyCommands: kind === 'lazy' ? { navigate: async () => ({ navigate }) } : {},
      CommandsWithSideEffects: kind === 'sideEffect' ? { navigate } : {},
      CommandsWithSideEffectsLazy: kind === 'lazySideEffect' ? { navigate: async () => ({ navigate }) } : {},
      render: () => [['Viewlet.setText', 95, 'overlay']],
      afterRender: async (_oldState, newState) => {
        if (newState.overlay) nativeVisible = false
      },
    }
    await ViewletManager.load({ getModule: async () => factory, id: 'QueuedBrowser', uid: 95, type: 0 })
    jest.mocked(RendererProcess.invoke).mockImplementation(async () => {})
    jest.mocked(RendererProcess.invoke).mockImplementationOnce(async () => {
      startedRendering.resolve()
      await finishRendering.promise
    })
    const overlay = Viewlet.executeViewletCommand(95, 'showOverlay')
    await startedRendering.promise
    const navigation =
      kind === 'event'
        ? GlobalEventBus.emitEvent('queued-browser-event')
        : Command.execute('QueuedBrowser.navigate', ...(kind === 'targetUid' ? [95] : []))
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      expect(navigate).not.toHaveBeenCalled()
    } finally {
      finishRendering.resolve()
      await Promise.all([overlay, navigation])
      delete GlobalEventBus.state.listenerMap['queued-browser-event']
    }
    expect(ViewletStates.getState(95).overlay).toBe(false)
    expect(nativeVisible).toBe(true)
  },
)

test.each(['preferences', 'workspace'])('%s events consume focus context before sending render commands', async (eventKind) => {
  const GlobalEventBus = await import('../src/parts/GlobalEventBus/GlobalEventBus.js')
  const FocusState = await import('../src/parts/FocusState/FocusState.js')
  const moduleId = `EventFocus${eventKind}`
  const eventName = `test.${moduleId}`
  const update = (state) => ({ ...state, updated: true })
  const factory = {
    name: moduleId,
    hasFunctionalEvents: true,
    create: () => ({ uid: 93, updated: false }),
    loadContent: (state) => state,
    ...(eventKind === 'preferences'
      ? { Events: { [eventName]: update } }
      : { Commands: { handleWorkspaceChange: update }, workspaceChangeEvent: eventName }),
    render: [
      {
        isEqual: (_oldState, newState) => !newState.updated,
        apply: () => [
          ['Viewlet.setFocusContext', 93, 123],
          ['Viewlet.setDom2', 93, []],
        ],
        multiple: true,
      },
    ],
  }
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)
  await ViewletManager.load({ getModule: async () => factory, id: moduleId, uid: 93, type: 0 })
  jest.mocked(RendererProcess.invoke).mockClear()
  try {
    await GlobalEventBus.emitEvent(eventName)
    expect(RendererProcess.invoke).toHaveBeenLastCalledWith('Viewlet.sendMultiple', [['Viewlet.setDom2', 93, []]])
    expect(FocusState.get()).toBe(123)
  } finally {
    delete GlobalEventBus.state.listenerMap[eventName]
  }
})

test('a named transfer command can await an attachment on its serialized viewlet queue', async () => {
  const Viewlet = await import('../src/parts/Viewlet/Viewlet.js')
  const initial = { uid: 96, owner: 'main' }
  const factory = {
    name: 'TransferPanel',
    create: () => initial,
    loadContent: (state) => state,
    hasFunctionalRender: true,
    serializeCommands: true,
    concurrentCommands: ['drop'],
    Commands: {
      drop: async (state) => {
        await Viewlet.executeViewletCommand(96, 'attach')
        return state
      },
      attach: (state) => ({ ...state, owner: 'panel' }),
    },
    render: () => [],
  }
  await ViewletManager.load({ getModule: async () => factory, id: 'TransferPanel', uid: 96, type: 0 })
  jest.mocked(RendererProcess.invoke).mockImplementation(async () => {})
  await Command.execute('TransferPanel.drop')
  expect(ViewletStates.getState(96).owner).toBe('panel')
})

test('load - does not call Viewlet.loadModule for Editor', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  const mockModule = {
    hasFunctionalEvents: true,
    hasFunctionalRootRender: true,
    create: jest.fn(() => {
      return {
        x: 0,
      }
    }),
    loadContent: jest.fn(async () => {
      return {
        uid: 1,
        x: 1,
      }
    }),
  }
  const getModule = async () => {
    return mockModule
  }
  const state = ViewletManager.create(getModule, 'Editor', 0, '', 0, 0, 0, 0)
  // @ts-ignore
  const commands = await ViewletManager.load(state)
  expect(commands).toEqual(expect.arrayContaining([['Viewlet.createFunctionalRoot', 'Editor', 1, true]]))
  expect(RendererProcess.invoke).not.toHaveBeenCalledWith('Viewlet.loadModule', 'Editor')
})

test('Main retains file-opening commands received before shell registration', async () => {
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)
  const content = Promise.withResolvers<void>()
  const started = Promise.withResolvers<void>()
  const openUri = jest.fn((state, _uri) => state)
  const factory = {
    Commands: { openUri },
    create: () => ({ uid: 42 }),
    hasFunctionalRender: true,
    loadContent: async (state) => {
      started.resolve()
      await content.promise
      return state
    },
    render: [],
  }
  const loading = ViewletManager.load({ getModule: async () => factory, id: 'Main', uid: 42, type: 0 })
  await started.promise
  const opening = Command.execute('Main.openUri', 'file:///new.txt')
  expect(openUri).not.toHaveBeenCalled()
  content.resolve()
  await loading
  await opening
  expect(openUri).toHaveBeenCalledWith(expect.objectContaining({ uid: 42 }), 'file:///new.txt')
})

test('detached editors wait for the opener before starting optional providers', async () => {
  const provider = Promise.withResolvers<void>()
  const loadContentLater = jest.fn(() => provider.promise)
  const viewletState = { uid: 42 }
  ViewletStates.set(42, {
    deferLoadContentLater: true,
    factory: { Commands: { loadContentLater } },
    renderedState: viewletState,
    state: viewletState,
  })
  ViewletManager.runLoadContentLaterForCreatedViewlets([['Viewlet.createFunctionalRoot', 'EditorText', 42, true]])
  expect(loadContentLater).not.toHaveBeenCalled()
  const Viewlet = await import('../src/parts/Viewlet/Viewlet.js')
  expect(Viewlet.runLoadContentLater(42)).toBeUndefined()
  expect(loadContentLater).toHaveBeenCalledTimes(1)
  Viewlet.runLoadContentLater(42)
  expect(loadContentLater).toHaveBeenCalledTimes(1)
  provider.resolve()
  await ViewletManager.waitForLoadContentLater(42)
})
