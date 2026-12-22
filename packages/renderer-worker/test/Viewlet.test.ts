import { beforeEach, expect, jest, test } from '@jest/globals'
import * as ViewletStates from '../src/parts/ViewletStates/ViewletStates.js'
import * as IsTest from '../src/parts/IsTest/IsTest.js'

beforeEach(() => {
  IsTest.state.isTest = true
  jest.resetAllMocks()
  jest.mocked(Id.create).mockReturnValue(2)
  ViewletStates.reset()
  ViewletStates.set(1, {
    state: { uid: 1 },
    renderedState: {
      uid: 1,
    },
    moduleId: 'Layout',
    factory: {},
  })
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})
jest.unstable_mockModule('../src/parts/ViewletManager/ViewletManager.js', () => {
  return {
    load: jest.fn(() => {
      throw new Error('not implemented')
    }),
    render: jest.fn(() => []),
    runLoadContentLater: jest.fn(),
  }
})
jest.unstable_mockModule('../src/parts/ViewletManagerVisitor/ViewletManagerVisitor.js', () => ({
  disposeInstance: jest.fn(() => []),
  loadInstance: jest.fn(),
}))
jest.unstable_mockModule('../src/parts/Id/Id.js', () => {
  return {
    create: jest.fn(),
  }
})
jest.unstable_mockModule('../src/parts/SimpleBrowserOverlay/SimpleBrowserOverlay.js', () => {
  return {
    hide: jest.fn(),
    show: jest.fn(),
  }
})
jest.unstable_mockModule('../src/parts/SaveState/SaveState.js', () => ({
  saveViewletState: jest.fn(),
}))

const ViewletManager = await import('../src/parts/ViewletManager/ViewletManager.js')
const ViewletManagerVisitor = await import('../src/parts/ViewletManagerVisitor/ViewletManagerVisitor.js')
const RendererProcess = await import('../src/parts/RendererProcess/RendererProcess.js')
const Id = await import('../src/parts/Id/Id.js')
const SaveState = await import('../src/parts/SaveState/SaveState.js')
const SimpleBrowserOverlay = await import('../src/parts/SimpleBrowserOverlay/SimpleBrowserOverlay.js')
const Viewlet = await import('../src/parts/Viewlet/Viewlet.js')
const KeyBindingsState = await import('../src/parts/KeyBindingsState/KeyBindingsState.js')

test('disposing sibling components releases one shared keybinding reference at a time', async () => {
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined as never)
  const moduleId = 'ApplicationTestComponent'
  const factory = { getKeyBindings: () => [] }
  for (const uid of [10, 11]) {
    const state = { uid }
    ViewletStates.set(uid, { state, renderedState: state, moduleId, factory })
    KeyBindingsState.addKeyBindings(moduleId, [])
  }
  await Viewlet.dispose(10)
  expect(KeyBindingsState.state.keyBindingSetCounts[moduleId]).toBe(1)
  expect(ViewletStates.getByUid(11)).toBeDefined()
  await Viewlet.dispose(11)
  expect(KeyBindingsState.state.keyBindingSets[moduleId]).toBeUndefined()
})

test.skip('focus', () => {
  // RendererProcess.state.send = jest.fn()
  // Viewlet.focus('Noop')
  // expect(RendererProcess.state.send).toHaveBeenCalledWith([3027, 'Noop'])
})

test.skip('setState - shouldApplyNewState returns false', () => {
  // Viewlet.state.instances['test'] = {
  //   factory: {
  //     hasFunctionalRender: true,
  //     render() {
  //       return []
  //     },
  //   },
  //   state: {},
  // }
})

test('getTitle - no instance', () => {
  expect(Viewlet.getTitle(2)).toBeUndefined()
})

test('getTitle - provider has no getTitle function', () => {
  expect(Viewlet.getTitle(1)).toBeUndefined()
})

test('executeViewletCommand ignores a late blur after the viewlet was disposed', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

  await Viewlet.executeViewletCommand(2, 'handleBlur')

  expect(warn).not.toHaveBeenCalled()
})

test('executeViewletCommand warns when another command targets a missing viewlet', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

  await Viewlet.executeViewletCommand(2, 'handleInput')

  expect(warn).toHaveBeenCalledWith('cannot execute handleInput instance not found 2')
})

test('executeViewletCommand runs afterRender after updating the renderer', async () => {
  const oldState = { content: 'old', uid: 2 }
  const newState = { content: 'new', uid: 2 }
  const callOrder: string[] = []
  const afterRender = jest.fn(async (_oldState: Readonly<typeof oldState>, _newState: Readonly<typeof newState>): Promise<void> => {
    callOrder.push('afterRender')
  })
  ViewletStates.set(2, {
    factory: {
      afterRender,
      Commands: {
        update: jest.fn(async (): Promise<typeof newState> => newState),
      },
      name: 'Test',
    },
    moduleId: 'Test',
    renderedState: oldState,
    state: oldState,
  })
  jest.mocked(ViewletManager.render).mockReturnValue([['Viewlet.setText', 'new']])
  jest.mocked(RendererProcess.invoke).mockImplementation(async (): Promise<void> => {
    callOrder.push('render')
  })

  await Viewlet.executeViewletCommand(2, 'update')

  expect(callOrder).toEqual(['render', 'afterRender'])
  expect(afterRender).toHaveBeenCalledWith(oldState, newState)
})

test('executeViewletCommand serializes commands for factories that require it', async () => {
  const { promise: firstCommand, resolve: resolveFirstCommand } = Promise.withResolvers<void>()
  const { promise: firstCommandStarted, resolve: resolveFirstCommandStarted } = Promise.withResolvers<void>()
  const callOrder: string[] = []
  const update = jest.fn(async (state: { uid: number; value: string }, value: string) => {
    callOrder.push(`command-${value}`)
    if (value === 'first') {
      resolveFirstCommandStarted()
      await firstCommand
    }
    return { ...state, value }
  })
  ViewletStates.set(2, {
    factory: {
      Commands: { update },
      name: 'Test',
      serializeCommands: true,
    },
    moduleId: 'Test',
    renderedState: { uid: 2, value: 'initial' },
    state: { uid: 2, value: 'initial' },
  })
  jest.mocked(ViewletManager.render).mockImplementation((_factory, _oldState, newState) => [['Viewlet.setText', newState.value]])
  jest.mocked(RendererProcess.invoke).mockImplementation(async (_method, commands): Promise<void> => {
    callOrder.push(`render-${commands[0][1]}`)
  })

  const first = Viewlet.executeViewletCommand(2, 'update', 'first')
  await firstCommandStarted
  const second = Viewlet.executeViewletCommand(2, 'update', 'second')
  await Promise.resolve()
  await Promise.resolve()

  expect(update).toHaveBeenCalledTimes(1)
  resolveFirstCommand()
  await Promise.all([first, second])

  expect(callOrder).toEqual(['command-first', 'render-first', 'command-second', 'render-second'])
  expect(ViewletStates.getState(2)).toEqual({ uid: 2, value: 'second' })
})

test('requestRender renders pending worker state without executing the event again', async () => {
  const renderPending = jest.fn(async (state: { commands: unknown[]; uid: number }) => ({
    ...state,
    commands: [['Viewlet.setText', 'updated']],
  }))
  const state = { commands: [], uid: 2 }
  ViewletStates.set(2, {
    state,
    renderedState: state,
    moduleId: 'Test',
    factory: {
      Commands: {
        __renderPending: renderPending,
      },
      name: 'Test',
    },
  })
  jest.mocked(ViewletManager.render).mockReturnValue([['Viewlet.setText', 'updated']])
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)

  await Viewlet.requestRender(2)

  expect(renderPending).toHaveBeenCalledWith(state)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.setText', 'updated']])
})

test('requestRender ignores a notification arriving after disposal', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const state = { uid: 2 }
  const renderPending = jest.fn(async () => state)
  ViewletStates.set(2, {
    state,
    renderedState: state,
    moduleId: 'Test',
    factory: { Commands: { __renderPending: renderPending } },
  })
  await ViewletStates.dispose(2)

  await Viewlet.requestRender(2)

  expect(warn).not.toHaveBeenCalled()
  expect(renderPending).not.toHaveBeenCalled()
  expect(RendererProcess.invoke).not.toHaveBeenCalled()
})

test('requestRender ignores a queued notification when disposal overtakes it', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const { promise: updateFinished, resolve: finishUpdate } = Promise.withResolvers<void>()
  const { promise: updateStarted, resolve: startUpdate } = Promise.withResolvers<void>()
  const state = { uid: 2, value: 'old' }
  const renderPending = jest.fn(async () => ({ ...state, value: 'pending' }))
  ViewletStates.set(2, {
    state,
    renderedState: state,
    moduleId: 'Test',
    factory: {
      serializeCommands: true,
      Commands: {
        __renderPending: renderPending,
        update: async () => {
          startUpdate()
          await updateFinished
          return { ...state, value: 'updated' }
        },
      },
    },
  })
  const update = Viewlet.executeViewletCommand(2, 'update')
  await updateStarted
  const render = Viewlet.requestRender(2)
  await ViewletStates.dispose(2)
  finishUpdate()
  await Promise.all([update, render])

  expect(warn).not.toHaveBeenCalled()
  expect(renderPending).not.toHaveBeenCalled()
  expect(RendererProcess.invoke).not.toHaveBeenCalled()
  expect(ViewletStates.getInstance(2)).toBeUndefined()
})

test('getTitle', async () => {
  const getTitle = jest.fn(async (_uid = 0) => 'Test Title')
  const state = { uid: 1 }
  ViewletStates.set(1, {
    state,
    renderedState: state,
    moduleId: 'Layout',
    factory: {
      getTitle,
    },
  })
  await expect(Viewlet.getTitle(1)).resolves.toBe('Test Title')
  expect(getTitle).toHaveBeenCalledTimes(1)
  expect(getTitle).toHaveBeenCalledWith(1)
})

test('getDragData', async () => {
  const dragData = {
    items: [
      {
        data: 'file:///workspace/file.txt',
        type: 'text/uri-list',
      },
    ],
    label: '1',
  }
  jest.mocked(RendererProcess.invoke).mockResolvedValue(dragData)

  await expect(Viewlet.getDragData()).resolves.toBe(dragData)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.getDragData')
})

test('focusSelector forwards focus to the renderer process', async () => {
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)

  await Viewlet.focusSelector(7, '[name="editor"]')

  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.focusSelector', 7, '[name="editor"]')
})

test('reload restores a viewlet from its current saved state and rerenders it', async () => {
  const oldState = { content: 'old', uid: 2 } as const
  const newState = { content: 'new', uid: 2 } as const
  const savedState = { selection: 3 } as const
  const saveState = jest.fn(async (_state: typeof oldState) => savedState)
  const dispose = jest.fn(async (_state: typeof oldState) => {})
  const loadContent = jest.fn(
    async (_state: typeof oldState, _savedState: typeof savedState, _context: { readonly preserveFocus: boolean }) => newState,
  )
  const contentLoaded = jest.fn(async (_state: typeof newState) => [
    ['Viewlet.afterLoad', 2],
    ['Viewlet.focus', 2],
  ])
  const contentLoadedEffects = jest.fn(async (_state: typeof newState) => {})
  ViewletStates.set(2, {
    factory: { contentLoaded, contentLoadedEffects, dispose, loadContent, saveState },
    moduleId: 'Editor',
    renderedState: oldState,
    state: oldState,
  })
  jest.mocked(ViewletManager.render).mockReturnValue([
    ['Viewlet.setDom2', 2, []],
    ['Viewlet.send', 2, 'focusSelector', 'textarea'],
    ['Viewlet.setFocusContext', 2, 1],
  ])
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)

  await Viewlet.reload(2)

  expect(saveState).toHaveBeenCalledWith(oldState)
  expect(dispose).toHaveBeenCalledWith(oldState)
  expect(loadContent).toHaveBeenCalledWith(oldState, savedState, { preserveFocus: true })
  expect(ViewletManager.render).toHaveBeenCalledWith(expect.anything(), oldState, newState)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [
    ['Viewlet.setDom2', 2, []],
    ['Viewlet.afterLoad', 2],
  ])
  expect(ViewletManager.runLoadContentLater).toHaveBeenCalledWith(2)
  expect(contentLoadedEffects).toHaveBeenCalledWith(newState)
  expect(ViewletStates.getState(2)).toBe(newState)
  expect(ViewletStates.getInstance(2).status).toBe('loaded')
})

test('reload ignores a viewlet that is already reloading', async () => {
  const loadContent = jest.fn()
  ViewletStates.set(2, {
    factory: { loadContent },
    moduleId: 'Editor',
    renderedState: { uid: 2 },
    state: { uid: 2 },
    status: 'reloading',
  })

  await Viewlet.reload(2)

  expect(loadContent).not.toHaveBeenCalled()
})

test('reload records a failed load and propagates the error', async () => {
  const error = new Error('Failed to reload')
  ViewletStates.set(2, {
    factory: {
      loadContent: jest.fn(async () => {
        throw error
      }),
    },
    moduleId: 'Editor',
    renderedState: { uid: 2 },
    state: { uid: 2 },
  })

  await expect(Viewlet.reload(2)).rejects.toThrow(error)
  expect(ViewletStates.getInstance(2).status).toBe('error')
})

test('disposeFunctional disposes owned runtime viewlets', () => {
  const childFactory = {}
  ViewletStates.set(11, {
    state: { uid: 11 },
    renderedState: { uid: 11 },
    moduleId: 'Terminal2',
    factory: childFactory,
  })
  ViewletStates.set(12, {
    state: { uid: 12 },
    renderedState: { uid: 12 },
    moduleId: 'Terminal2',
    factory: childFactory,
  })
  ViewletStates.set(10, {
    state: { uid: 10 },
    renderedState: { uid: 10 },
    moduleId: 'Terminals',
    factory: {
      getOwnedViewletIds() {
        return [11, 12]
      },
    },
  })

  expect(Viewlet.disposeFunctional(10)).toEqual([
    ['Viewlet.dispose', 10],
    ['Viewlet.dispose', 11],
    ['Viewlet.dispose', 12],
  ])
  expect(ViewletStates.getInstance(10)).toBeUndefined()
  expect(ViewletStates.getInstance(11)).toBeUndefined()
  expect(ViewletStates.getInstance(12)).toBeUndefined()
})

test('hideFunctional releases view css and showFunctional acquires it again', async () => {
  const factory = {
    create: jest.fn(() => ({ uid: 2 })),
    hide: jest.fn(),
    show: jest.fn(),
  }
  ViewletStates.set(2, {
    cssLoaded: true,
    factory,
    moduleId: 'SimpleBrowser',
    renderedState: { uid: 2 },
    state: { uid: 2 },
  })
  jest.mocked(ViewletManagerVisitor.disposeInstance).mockReturnValue([['Css.removeCssStyleSheet', 'Css-ViewletSimpleBrowser']])
  jest.mocked(ViewletManager.render).mockReturnValue([])

  expect(Viewlet.hideFunctional(2)).toEqual([['Css.removeCssStyleSheet', 'Css-ViewletSimpleBrowser']])
  expect(ViewletStates.getInstance(2).cssLoaded).toBe(false)

  await expect(Viewlet.showFunctional(2)).resolves.toEqual([])
  expect(ViewletManagerVisitor.loadInstance).toHaveBeenCalledWith('SimpleBrowser', factory)
  expect(ViewletStates.getInstance(2).cssLoaded).toBe(true)
})

test('getFocusCommands returns focus render commands without sending them', async () => {
  const oldState = { uid: 2 }
  const newState = { focus: 1, uid: 2 }
  const focus = jest.fn(async (_state: typeof oldState) => newState)
  ViewletStates.set('Search', {
    state: oldState,
    renderedState: oldState,
    moduleId: 'Search',
    factory: {
      Commands: { focus },
    },
  })
  // @ts-ignore
  ViewletManager.render.mockReturnValue([['Viewlet.focusElementByName', 2, 'SearchValue']])

  const commands = await Viewlet.getFocusCommands('Search')

  expect(focus).toHaveBeenCalledWith(oldState)
  expect(ViewletManager.render).toHaveBeenCalledWith(expect.anything(), oldState, newState)
  expect(commands).toEqual([['Viewlet.focusElementByName', 2, 'SearchValue']])
  expect(ViewletStates.getState('Search')).toBe(newState)
  expect(RendererProcess.invoke).not.toHaveBeenCalled()
})

test('getFocusCommands returns no commands when the view has no focus command', async () => {
  ViewletStates.set('CustomView', {
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'CustomView',
    factory: {
      Commands: {},
    },
  })

  await expect(Viewlet.getFocusCommands('CustomView')).resolves.toEqual([])
  expect(ViewletManager.render).not.toHaveBeenCalled()
})

test('dispose - waits for factory disposal before disposing the rendered viewlet', async () => {
  let resolveDispose = () => {}
  const disposePromise = new Promise<void>((resolve) => {
    resolveDispose = resolve
  })
  const factoryDispose = jest.fn((_state: unknown) => disposePromise)
  ViewletStates.set(2, {
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'SimpleBrowser',
    factory: { dispose: factoryDispose },
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(async () => {})

  let didDispose = false
  const viewletDisposePromise = Viewlet.dispose(2).then(() => {
    didDispose = true
  })

  await Promise.resolve()
  expect(factoryDispose).toHaveBeenCalledWith({ uid: 2 })
  expect(RendererProcess.invoke).not.toHaveBeenCalled()
  expect(didDispose).toBe(false)

  resolveDispose()
  await viewletDisposePromise

  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.dispose', 2)
  expect(didDispose).toBe(true)
})

test('dispose - disposes the rendered viewlet when the factory has no dispose function', async () => {
  ViewletStates.set(2, {
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'ActivityBar',
    factory: {},
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(async () => {})

  await Viewlet.dispose(2)

  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.dispose', 2)
  expect(ViewletStates.getInstance(2)).toBeUndefined()
})

test('dispose - saves persistent state before disposing the viewlet', async () => {
  const factoryDispose = jest.fn()
  const factorySaveState = jest.fn()
  ViewletStates.set(2, {
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'EditorText',
    factory: {
      dispose: factoryDispose,
      saveState: factorySaveState,
    },
  })
  // @ts-ignore
  RendererProcess.invoke.mockResolvedValue(undefined)

  await Viewlet.dispose(2)

  expect(SaveState.saveViewletState).toHaveBeenCalledWith(2)
  expect(jest.mocked(SaveState.saveViewletState).mock.invocationCallOrder[0]).toBeLessThan(factoryDispose.mock.invocationCallOrder[0])
})

test('dispose - removes Layout references before recursively disposing owned widgets', async () => {
  const layoutState = {
    ...ViewletStates.getState('Layout'),
    mountedViewletsBySource: {},
    widgetReferences: [
      { parentUid: 2, uid: 3 },
      { parentUid: 3, uid: 4 },
    ],
    widgetRevisions: { 2: 1, 3: 1 },
  }
  ViewletStates.setState('Layout', layoutState)
  ViewletStates.setRenderedState('Layout', layoutState)
  ViewletStates.set(2, {
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'EditorText',
    factory: {},
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(async () => {})

  await Viewlet.dispose(2)

  const commands = jest.mocked(RendererProcess.invoke).mock.calls[0][1]
  expect(commands.map((command: any[]) => command[0])).toEqual(['Viewlet.setDom2', 'Viewlet.dispose', 'Viewlet.dispose', 'Viewlet.dispose'])
  expect(commands.slice(1)).toEqual([
    ['Viewlet.dispose', 3],
    ['Viewlet.dispose', 4],
    ['Viewlet.dispose', 2],
  ])
  expect(ViewletStates.getState('Layout').widgetReferences).toEqual([])
})

test('disposeWidgetWithValue - dispatches the captured value to the parent keybindings view', async () => {
  const widgetState = { parentUid: 7, uid: 42 }
  const keyBindingsState = { uid: 7, value: '' }
  const updatedKeyBindingsState = { uid: 7, value: 'Ctrl+Alt+9' }
  const handleDefineKeyBindingDisposed = jest.fn((_state: typeof keyBindingsState, _value: string) => updatedKeyBindingsState)
  const keyBindingsFactory = {
    Commands: {
      handleDefineKeyBindingDisposed,
    },
  }
  ViewletStates.set(42, {
    state: widgetState,
    renderedState: widgetState,
    moduleId: 'DefineKeyBinding',
    factory: {},
  })
  ViewletStates.set('external-keybindings-view', {
    state: keyBindingsState,
    renderedState: keyBindingsState,
    moduleId: 'KeyBindings',
    factory: keyBindingsFactory,
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(async () => {})
  // @ts-ignore
  ViewletManager.render.mockReturnValue([['Viewlet.setValueByName', 7, 'KeyBindingsFilter', 'Ctrl+Alt+9']])

  await Viewlet.disposeWidgetWithValue(42, 'Ctrl+Alt+9')

  expect(handleDefineKeyBindingDisposed).toHaveBeenCalledWith(keyBindingsState, 'Ctrl+Alt+9')
  expect(ViewletManager.render).toHaveBeenCalledWith(keyBindingsFactory, keyBindingsState, updatedKeyBindingsState)
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(1, 'Viewlet.sendMultiple', [['Viewlet.dispose', 42]])
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(2, 'Viewlet.sendMultiple', [
    ['Viewlet.setValueByName', 7, 'KeyBindingsFilter', 'Ctrl+Alt+9'],
  ])
})

test('openWidget - once', async () => {
  // @ts-ignore
  ViewletManager.load.mockImplementation(() => {
    return []
  })
  await Viewlet.openWidget('QuickPick', ['everything'])
  expect(SimpleBrowserOverlay.show).not.toHaveBeenCalled()
  expect(ViewletManager.load).toHaveBeenCalledTimes(1)
  expect(ViewletManager.load).toHaveBeenCalledWith({
    // @ts-ignore
    focus: true,
    getModule: expect.anything(),
    id: 'QuickPick',
    show: false,
    type: 0,
    uid: 2,
    uri: 'quickPick://everything',
    args: [['everything']],
  })
})

test('openWidget - appends a directly rendered widget before committing its renderer commands', async () => {
  // @ts-ignore
  ViewletManager.load.mockResolvedValue([
    ['Viewlet.createFunctionalRoot', 'QuickPick', 2, true],
    ['Viewlet.commitPending', 2, 17],
  ])
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(async () => {})

  await Viewlet.openWidget('QuickPick', ['everything'])

  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.executeCommands', [
    ['Viewlet.createFunctionalRoot', 'QuickPick', 2, true],
    ['Viewlet.append', 1, 2],
    ['Viewlet.commitPending', 2, 17],
    ['Viewlet.focus', 2],
  ])
})

test('openWidget - declares DefineKeyBinding as an owned widget', async () => {
  const layoutState = {
    ...ViewletStates.getState('Layout'),
    mountedViewletsBySource: {},
    widgetReferences: [],
    widgetRevisions: {},
  }
  ViewletStates.setState('Layout', layoutState)
  ViewletStates.setRenderedState('Layout', layoutState)
  // @ts-ignore
  ViewletManager.load.mockResolvedValue([
    ['Viewlet.createFunctionalRoot', 'DefineKeyBinding', 2, true],
    ['Viewlet.focusElementByName', 2, 'KeyBinding'],
  ])
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(async () => {})

  await Viewlet.openWidget('DefineKeyBinding', 7)

  const commands = jest.mocked(RendererProcess.invoke).mock.calls[0][1]
  expect(commands.some((command: any[]) => command[0] === 'Viewlet.append')).toBe(false)
  expect(commands.map((command: any[]) => command[0])).toEqual([
    'Viewlet.createFunctionalRoot',
    'Viewlet.setDom2',
    'Viewlet.focusElementByName',
    'Viewlet.focus',
  ])
  expect(ViewletStates.getState('Layout').widgetReferences).toEqual([{ parentUid: 7, uid: 2 }])
})

test('closeWidget restores focus after closing Quick Pick', async () => {
  const focus = jest.fn((state: Readonly<{ readonly uid: number }>): Readonly<{ readonly uid: number }> => state)
  ViewletStates.set(2, {
    factory: {},
    moduleId: 'QuickPick',
    renderedState: { uid: 2 },
    state: { uid: 2 },
  })
  ViewletStates.set(3, {
    factory: {
      Commands: {
        focus,
      },
    },
    moduleId: 'Main',
    renderedState: { uid: 3 },
    state: { uid: 3 },
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})

  await Viewlet.closeWidget(2)

  expect(SimpleBrowserOverlay.hide).not.toHaveBeenCalled()
  expect(focus).toHaveBeenCalledWith({ uid: 3 })
})

test.each([true, false])('closing a preview Quick Pick only restores its owning main area (main present: %s)', async (hasPreviewMain) => {
  const ApplicationRegistry = await import('../src/parts/ApplicationRegistry/ApplicationRegistry.ts')
  const sourceFocus = jest.fn((state: Readonly<{ readonly applicationId: string; readonly uid: number }>) => state)
  const previewFocus = jest.fn((state: Readonly<{ readonly applicationId: string; readonly uid: number }>) => state)
  for (const [applicationId, uid, focus] of [
    ['close-source', 101, sourceFocus],
    ['close-preview', 102, previewFocus],
  ] as const) {
    ApplicationRegistry.create({ id: applicationId, layoutUid: uid + 10, href: '', workspacePath: '', workspaceUri: '' })
    if (applicationId === 'close-preview' && !hasPreviewMain) continue
    const state = { applicationId, uid }
    ViewletStates.set(uid, { state, renderedState: state, moduleId: 'Main', factory: { Commands: { focus } } })
  }
  ViewletStates.set('Main', ViewletStates.getByUid(101))
  const state = { applicationId: 'close-preview', uid: 103 }
  ViewletStates.set(103, { state, renderedState: state, moduleId: 'QuickPick', factory: {} })
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined as never)
  try {
    await Viewlet.closeWidget(103)
    expect(sourceFocus).not.toHaveBeenCalled()
    expect(previewFocus).toHaveBeenCalledTimes(hasPreviewMain ? 1 : 0)
    if (hasPreviewMain) expect(previewFocus).toHaveBeenCalledWith({ applicationId: 'close-preview', uid: 102 })
  } finally {
    ApplicationRegistry.remove('close-source')
    ApplicationRegistry.remove('close-preview')
  }
})

test('openWidget - replaces an existing widget by its numeric uid', async () => {
  jest.mocked(Id.create).mockReturnValueOnce(2).mockReturnValueOnce(3)
  // @ts-ignore
  ViewletManager.load.mockImplementation(({ id, uid }) => {
    ViewletStates.set(uid, {
      factory: {},
      moduleId: id,
      state: { uid },
      renderedState: { uid },
    })
    return []
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  await Viewlet.openWidget('QuickPick', ['everything'])
  await Viewlet.openWidget('QuickPick', ['file'])
  expect(ViewletManager.load).toHaveBeenCalledTimes(2)
  expect(ViewletManager.load).toHaveBeenNthCalledWith(1, {
    // @ts-ignore
    focus: true,
    getModule: expect.anything(),
    id: 'QuickPick',
    show: false,
    type: 0,
    uid: 2,
    uri: 'quickPick://everything',
    args: [['everything']],
  })
  expect(ViewletManager.load).toHaveBeenNthCalledWith(2, {
    // @ts-ignore
    focus: true,
    getModule: expect.anything(),
    id: 'QuickPick',
    show: false,
    type: 0,
    uid: 3,
    uri: 'quickPick://file',
    args: [['file']],
  })
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(2)
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(1, 'Viewlet.executeCommands', [
    ['Viewlet.append', 1, 2],
    ['Viewlet.focus', 2],
  ])
  expect(RendererProcess.invoke).toHaveBeenNthCalledWith(2, 'Viewlet.executeCommands', [
    ['Viewlet.dispose', 2],
    ['Viewlet.append', 1, 3],
    ['Viewlet.focus', 3],
  ])
  expect(ViewletStates.getInstance(2)).toBeUndefined()
  expect(ViewletStates.getInstance(3)?.moduleId).toBe('QuickPick')
})

test('UID commands preserve state changed during async bounds updates and render bounds before layout', async () => {
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined as never)
  const oldState = { uid: 91, expanded: false, widgetReferences: [] as number[] }
  const instance = {
    state: oldState,
    renderedState: oldState,
    moduleId: 'Layout',
    factory: {
      CommandsWithSideEffects: {
        expand: async (state: typeof oldState) => {
          instance.state = { ...state, widgetReferences: [92] }
          return { newState: { ...state, expanded: true }, commands: [['Viewlet.setBounds', 92, 0, 0, 800, 600]] }
        },
      },
    },
  }
  ViewletStates.set(91, instance)
  jest.mocked(ViewletManager.render).mockReturnValue([['Viewlet.setDom2', 91, []]] as never)
  await Viewlet.executeViewletCommand(91, 'expand')
  expect(instance.state).toEqual({ uid: 91, expanded: true, widgetReferences: [92] })
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [
    ['Viewlet.setBounds', 92, 0, 0, 800, 600],
    ['Viewlet.setDom2', 91, []],
  ])
})

test('an unchanged async command does not render over a newer update', async () => {
  const oldState = { uid: 92, value: 'before' }
  const currentState = { uid: 92, value: 'current' }
  const afterRender = jest.fn()
  const instance = {
    state: oldState,
    renderedState: oldState,
    moduleId: 'Test',
    factory: {
      afterRender,
      Commands: {
        ignore: async (state: typeof oldState) => {
          instance.state = currentState
          instance.renderedState = currentState
          return state
        },
      },
    },
  }
  ViewletStates.set(92, instance)
  await Viewlet.executeViewletCommand(92, 'ignore')
  expect(instance.state).toBe(currentState)
  expect(ViewletManager.render).not.toHaveBeenCalled()
  expect(afterRender).not.toHaveBeenCalled()
})

test('openWidget assigns command palette ownership before loading it', async () => {
  const layout = ViewletStates.getState('Layout')
  layout.applicationId = 'source'
  jest.mocked(ViewletManager.load).mockResolvedValue([])
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined as never)
  await Viewlet.openWidget('QuickPick', 'commands')
  expect(ViewletManager.load).toHaveBeenCalledWith(expect.objectContaining({ applicationId: 'source', id: 'QuickPick' }))
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.executeCommands', expect.arrayContaining([['Viewlet.append', 1, 2]]))
})

test('command palettes follow focus from the source application to the preview', async () => {
  const ApplicationRegistry = await import('../src/parts/ApplicationRegistry/ApplicationRegistry.ts')
  const Focus = await import('../src/parts/Focus/Focus.js')
  for (const [id, layoutUid, editorUid] of [
    ['palette-source', 101, 103],
    ['palette-preview', 102, 104],
  ] as const) {
    ApplicationRegistry.create({ id, layoutUid, href: '', workspacePath: '', workspaceUri: '' })
    const layout = { applicationId: id, uid: layoutUid }
    ViewletStates.set(layoutUid, { state: layout, renderedState: layout, moduleId: 'Layout', factory: {} })
    const editor = { applicationId: id, uid: editorUid }
    ViewletStates.set(editorUid, { state: editor, renderedState: editor, moduleId: 'EditorText', factory: {} })
  }
  // The first mounted layout also has a module-name alias.
  ViewletStates.set('Layout', ViewletStates.getByUid(101))
  jest.mocked(ViewletManager.load).mockResolvedValue([])
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined as never)
  try {
    Focus.setFocus(1, undefined, 103, 'EditorText')
    Focus.setFocus(1, undefined, 104, 'EditorText')
    await Viewlet.openWidget('QuickPick', 'commands')
    expect(ViewletManager.load).toHaveBeenCalledWith(expect.objectContaining({ applicationId: 'palette-preview', id: 'QuickPick' }))
    expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.executeCommands', expect.arrayContaining([['Viewlet.append', 102, 2]]))
  } finally {
    ApplicationRegistry.remove('palette-source')
    ApplicationRegistry.remove('palette-preview')
  }
})

test('dialog widgets acquire their application owner before loading', async () => {
  const ApplicationRegistry = await import('../src/parts/ApplicationRegistry/ApplicationRegistry.ts')
  ApplicationRegistry.create({ id: 'dialog-preview', layoutUid: 101, href: '', workspacePath: '', workspaceUri: '' })
  const layout = { applicationId: 'dialog-preview', uid: 101 }
  ViewletStates.set(101, { state: layout, renderedState: layout, moduleId: 'Layout', factory: {} })
  jest.mocked(ViewletManager.load).mockResolvedValue([])
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined as never)
  try {
    await Viewlet.openWidgetForApplication('dialog-preview', 'Dialog', { message: 'Preview message', type: 'warning' })
    expect(ViewletManager.load).toHaveBeenCalledWith(expect.objectContaining({ applicationId: 'dialog-preview', id: 'Dialog' }))
    expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.executeCommands', expect.arrayContaining([['Viewlet.append', 101, 2]]))
  } finally {
    ApplicationRegistry.remove('dialog-preview')
  }
})

test('a transfer command can await a serialized attachment without blocking its own queue', async () => {
  const state = { uid: 2, value: 'source' }
  ViewletStates.set(2, {
    state,
    renderedState: state,
    moduleId: 'Test',
    factory: {
      name: 'Test',
      serializeCommands: true,
      concurrentCommands: ['transfer'],
      Commands: {
        transfer: async (oldState) => {
          await Viewlet.executeViewletCommand(2, 'attach')
          return oldState
        },
        attach: async (oldState) => ({ ...oldState, value: 'destination' }),
      },
    },
  })
  jest.mocked(ViewletManager.render).mockReturnValue([])
  await Viewlet.executeViewletCommand(2, 'transfer')
  expect(ViewletStates.getState(2).value).toBe('destination')
})

test.each([false, true])('palette opening is tracked during load and cleared after failure=%s', async (fail) => {
  const QuickPickOpening = await import('../src/parts/QuickPickOpening/QuickPickOpening.js')
  // @ts-ignore
  ViewletManager.load.mockImplementation(async () => {
    expect(QuickPickOpening.isOpening(undefined)).toBe(true)
    if (fail) throw new Error('palette load failed')
    return []
  })
  if (fail) await expect(Viewlet.openWidget('QuickPick', 'commands')).rejects.toThrow('palette load failed')
  else await Viewlet.openWidget('QuickPick', 'commands')
  expect(QuickPickOpening.isOpening(undefined)).toBe(false)
})

test('dispose - can defer DOM removal to the parent render transaction', async () => {
  let resolveDispose = () => {}
  const factoryDispose = jest.fn(
    (_state: unknown) =>
      new Promise<void>((resolve) => {
        resolveDispose = resolve
      }),
  )
  ViewletStates.set(2, {
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'Problems',
    factory: { dispose: factoryDispose },
  })

  const pending = Viewlet.dispose(2, true)
  await Promise.resolve()
  expect(factoryDispose).toHaveBeenCalledWith({ uid: 2 })
  expect(ViewletStates.getInstance(2)).toBeDefined()
  expect(RendererProcess.invoke).not.toHaveBeenCalled()
  resolveDispose()

  expect(await pending).toEqual([['Viewlet.dispose', 2]])
  expect(ViewletStates.getInstance(2)).toBeUndefined()
  expect(RendererProcess.invoke).not.toHaveBeenCalled()
})

test('hide - retains runtime state and returns container cleanup for the parent transaction', async () => {
  const hide = jest.fn(async (_state: unknown) => {})
  const dispose = jest.fn()
  ViewletStates.set(2, {
    state: { uid: 2, tabs: [{ uid: 3 }] },
    renderedState: { uid: 2 },
    moduleId: 'Terminals',
    factory: { hide, dispose },
  })

  expect(await Viewlet.hide(2)).toEqual([['Viewlet.dispose', 2]])
  expect(hide).toHaveBeenCalledWith({ uid: 2, tabs: [{ uid: 3 }] })
  expect(dispose).not.toHaveBeenCalled()
  expect(ViewletStates.getInstance(2).status).toBe('hidden')
  expect(RendererProcess.invoke).not.toHaveBeenCalled()
})

test('hide - disposes ordinary child worker state without removing DOM before the parent patches', async () => {
  const dispose = jest.fn(async (_state: unknown) => {})
  ViewletStates.set(2, {
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'Problems',
    factory: { dispose },
  })

  expect(await Viewlet.hide(2)).toEqual([['Viewlet.dispose', 2]])
  expect(dispose).toHaveBeenCalledWith({ uid: 2 })
  expect(ViewletStates.getInstance(2)).toBeUndefined()
  expect(RendererProcess.invoke).not.toHaveBeenCalled()
})

test('save routes an extension document by uid and reports its current dirty state', async () => {
  jest.mocked(ViewletManager.render).mockReturnValue([])
  const state = { uid: 20, modified: true }
  const save = jest.fn(async (state: any) => ({ ...state, modified: false }))
  ViewletStates.set(20, { state, renderedState: state, moduleId: 'ExtensionView', factory: { serializeCommands: true, Commands: { save } } })
  await expect(Viewlet.save(20)).resolves.toEqual({ modified: false })
  expect(save).toHaveBeenCalledWith(state)
})

test.each([false, true])('save reports write failures and remains dirty when notification fails=%s', async (notificationFails) => {
  if (notificationFails) {
    jest.mocked(RendererProcess.invoke).mockRejectedValue(new Error('notification unavailable'))
  }
  const state = { uid: 20, modified: true }
  const save = async (): Promise<never> => {
    throw new Error('disk full')
  }
  ViewletStates.set(20, { state, renderedState: state, moduleId: 'ExtensionView', factory: { serializeCommands: true, Commands: { save } } })
  await expect(Viewlet.save(20)).rejects.toThrow('disk full')
  expect(ViewletStates.getByUid(20).state.modified).toBe(true)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Notification.create', 'error', 'Failed to save document: disk full')
})

test('save rejects a missing view instead of clearing its tab', async () => {
  await expect(Viewlet.save(999)).rejects.toThrow('cannot save missing view 999')
})

test('save retains the text editor route and skip-formatting option', async () => {
  const Command = await import('../src/parts/Command/Command.js')
  const save = jest.fn(async (_uid: number, _skipFormatting: boolean) => ({ modified: false }))
  Command.register('Editor.save', save)
  const state = { uid: 21 }
  ViewletStates.set(21, { state, renderedState: state, moduleId: 'Editor', factory: {} })
  await expect(Viewlet.save(21, true)).resolves.toEqual({ modified: false })
  expect(save).toHaveBeenCalledWith(21, true)
})

test('layout preparation and view patches commit in one batch with resized geometry', async () => {
  const oldState = { content: 'old', uid: 2, width: 240 }
  const nextState = { ...oldState, content: 'new' }
  const prepareRender = jest.fn(async () => {
    ViewletStates.setState(2, { ...oldState, width: 1000 })
    return [['Viewlet.setDom2', 1, ['layout']]]
  })
  ViewletStates.set(2, {
    factory: {
      Commands: { update: async () => nextState },
      name: 'Test',
      prepareRender,
    },
    moduleId: 'Test',
    renderedState: oldState,
    state: oldState,
  })
  jest.mocked(ViewletManager.render).mockReturnValue([['Viewlet.setPatches', 2, ['chat']]])
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)

  await Viewlet.executeViewletCommand(2, 'update')

  expect(RendererProcess.invoke).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [
    ['Viewlet.setDom2', 1, ['layout']],
    ['Viewlet.setPatches', 2, ['chat']],
  ])
  expect(ViewletStates.getInstance(2).state).toEqual({ content: 'new', uid: 2, width: 1000 })
})

test('resize applies bounds when a viewlet has no custom resize handler', async () => {
  const dimensions = { height: 200, width: 300, x: 10, y: 20 }
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  ViewletStates.set(11, {
    factory: {},
    moduleId: 'Test',
    renderedState: { uid: 11 },
    state: { uid: 11 },
  })

  await expect(Viewlet.resize(11, dimensions)).resolves.toEqual([['Viewlet.setBounds', 11, 10, 20, 300, 200]])
  expect(ViewletStates.getState(11)).toEqual({ uid: 11, ...dimensions })
  expect(warn).not.toHaveBeenCalled()
})

test('resize warns when a functional resize handler is missing', async () => {
  const dimensions = { height: 200, width: 300, x: 10, y: 20 }
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  ViewletStates.set(11, {
    factory: { hasFunctionalResize: true },
    moduleId: 'Test',
    renderedState: { uid: 11 },
    state: { uid: 11 },
  })

  await expect(Viewlet.resize(11, dimensions)).resolves.toEqual([['Viewlet.setBounds', 11, 10, 20, 300, 200]])
  expect(warn).toHaveBeenCalledWith('cannot resize', 11)
})

test('requestRender does not deliver an old notification to a recreated uid', async () => {
  const { promise: gate, resolve } = Promise.withResolvers<void>()
  const { promise: started, resolve: start } = Promise.withResolvers<void>()
  const state = { uid: 20 }
  const oldRender = jest.fn(async () => state)
  ViewletStates.set(20, {
    state,
    renderedState: state,
    moduleId: 'Test',
    factory: {
      serializeCommands: true,
      Commands: {
        __renderPending: oldRender,
        update: async () => {
          start()
          await gate
          return state
        },
      },
    },
  })
  const update = Viewlet.executeViewletCommand(20, 'update')
  await started
  const render = Viewlet.requestRender(20)
  const newRender = jest.fn(async () => state)
  ViewletStates.set(20, {
    state,
    renderedState: state,
    moduleId: 'Test',
    factory: { Commands: { __renderPending: newRender } },
  })
  resolve()
  await Promise.all([update, render])
  expect(oldRender).not.toHaveBeenCalled()
  expect(newRender).not.toHaveBeenCalled()
})

test('coalesced foreground input keeps focus permission when a background notification follows', async () => {
  const state = { uid: 21 }
  const renderPending = jest.fn(async (_state: typeof state, _preserveFocus: boolean) => state)
  ViewletStates.set(21, {
    state,
    renderedState: state,
    moduleId: 'Editor',
    factory: { Commands: { __renderPending: renderPending } },
  })
  const background = Viewlet.requestRender(21)
  const input = Viewlet.requestRender(21, false)
  const diagnostic = Viewlet.requestRender(21)
  await Promise.all([background, input, diagnostic])
  expect(renderPending).toHaveBeenCalledTimes(1)
  expect(renderPending).toHaveBeenCalledWith(state, false)
})

test('worker commands reconcile widget removal before the caller continues', async () => {
  const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')
  const layoutState = { ...ViewletLayout.create(1), widgetReferences: [{ parentUid: 10, uid: 20 }], widgetRevisions: { 10: 1 } }
  ViewletStates.set(1, { factory: {}, moduleId: 'Layout', renderedState: layoutState, state: layoutState })
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined as never)
  await Viewlet.applyCommands([['Viewlet.setWidgets', 10, 2, []]])
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', expect.arrayContaining([['Viewlet.dispose', 20]]))
  expect(ViewletStates.getInstance(1).state.widgetReferences).toEqual([])
})

test('getActionsUid - returns the actions root owned by an editor', () => {
  ViewletStates.set(2, {
    actionsUid: 7,
    ownsActionsRoot: true,
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'DiffView',
    factory: {},
  })

  expect(Viewlet.getActionsUid(2)).toBe(7)
})

test('getActionsUid - ignores actions roots owned by a parent view', () => {
  ViewletStates.set(2, {
    actionsUid: 7,
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'Explorer',
    factory: {},
  })

  expect(Viewlet.getActionsUid(2)).toBe(0)
})

test('getActionsUid - no instance', () => {
  expect(Viewlet.getActionsUid(2)).toBe(0)
})

test('dispose - disposes the actions root owned by the editor', async () => {
  ViewletStates.set(2, {
    actionsUid: 7,
    ownsActionsRoot: true,
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'DiffView',
    factory: {},
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(async () => {})

  await Viewlet.dispose(2)

  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [
    ['Viewlet.dispose', 7],
    ['Viewlet.dispose', 2],
  ])
})

test('dispose - keeps actions roots owned by a parent view', async () => {
  ViewletStates.set(2, {
    actionsUid: 7,
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'Explorer',
    factory: {},
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(async () => {})

  await Viewlet.dispose(2)

  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.dispose', 2)
})

test('disposeFunctional - disposes the actions root owned by the editor', () => {
  ViewletStates.set(2, {
    actionsUid: 7,
    ownsActionsRoot: true,
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'DiffView',
    factory: {},
  })

  expect(Viewlet.disposeFunctional(2)).toEqual([
    ['Viewlet.dispose', 7],
    ['Viewlet.dispose', 2],
  ])
})

test('hide - disposes the owned actions root with the hidden view and not again on a later dispose', async () => {
  ViewletStates.set(2, {
    actionsUid: 7,
    ownsActionsRoot: true,
    state: { uid: 2 },
    renderedState: { uid: 2 },
    moduleId: 'Output',
    factory: {
      hide: async () => {},
    },
  })
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(async () => {})

  expect(await Viewlet.hide(2)).toEqual([
    ['Viewlet.dispose', 7],
    ['Viewlet.dispose', 2],
  ])

  await Viewlet.dispose(2)

  expect(RendererProcess.invoke).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('Viewlet.dispose', 2)
})
