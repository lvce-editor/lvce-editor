import { beforeEach, expect, jest, test } from '@jest/globals'

const commandExecute = jest.fn()
const focusSetFocus = jest.fn()
const rendererProcessInvoke = jest.fn()
const viewletDisposeFunctional = jest.fn((uid) => [['Viewlet.dispose', uid]])
const viewletExecuteViewletCommand = jest.fn()
const viewletResize = jest.fn(async (uid, dimensions) => [['Viewlet.setBounds', uid, dimensions]])
const viewletStatesGetInstance = jest.fn()
const viewletStatesRemove = jest.fn()
const contextMenuShow2 = jest.fn(async (_uid: number, _menuId: number, _x: number, _y: number, _tabUid: number) => undefined)
let nextId = 42
let terminalTabsPreference: boolean | undefined
const terminalSpawnOptions = {
  args: ['-i'],
  command: 'bash',
}

beforeEach(() => {
  jest.clearAllMocks()
  nextId = 42
  terminalTabsPreference = undefined
  viewletStatesGetInstance.mockReturnValue(undefined)
  terminalSpawnOptions.args = ['-i']
  terminalSpawnOptions.command = 'bash'
})

jest.unstable_mockModule('../src/parts/Command/Command.js', () => {
  return {
    execute: commandExecute,
  }
})

jest.unstable_mockModule('../src/parts/ContextMenu/ContextMenu.js', () => ({
  show2: contextMenuShow2,
}))

jest.unstable_mockModule('../src/parts/Id/Id.js', () => {
  return {
    create() {
      return nextId++
    },
  }
})

jest.unstable_mockModule('../src/parts/Focus/Focus.js', () => {
  return {
    setFocus: focusSetFocus,
  }
})

jest.unstable_mockModule('../src/parts/GetTerminalSpawnOptions/GetTerminalSpawnOptions.js', () => {
  return {
    getTerminalSpawnOptions() {
      return terminalSpawnOptions
    },
  }
})

jest.unstable_mockModule('../src/parts/Preferences/Preferences.js', () => {
  return {
    get(key) {
      if (key === 'terminal.tabs.enabled') {
        return terminalTabsPreference
      }
      return undefined
    },
  }
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invoke: rendererProcessInvoke,
  }
})

jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => {
  return {
    disposeFunctional: viewletDisposeFunctional,
    executeViewletCommand: viewletExecuteViewletCommand,
    resize: viewletResize,
  }
})

jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => {
  return {
    getInstance: viewletStatesGetInstance,
    remove: viewletStatesRemove,
  }
})

const workspaceState = { workspacePath: '' }

jest.unstable_mockModule('../src/parts/WorkspaceState/WorkspaceState.js', () => ({
  state: workspaceState,
}))

const ViewletModuleId = await import('../src/parts/ViewletModuleId/ViewletModuleId.js')
const ViewletTerminals = await import('../src/parts/ViewletTerminals/ViewletTerminals.js')
const ViewletTerminalsRender = await import('../src/parts/ViewletTerminals/ViewletTerminalsRender.js')
const ViewletTerminalsRenderActions = await import('../src/parts/ViewletTerminals/ViewletTerminalsRenderActions.js')
const WhenExpression = await import('../src/parts/WhenExpression/WhenExpression.js')
const MenuEntryId = await import('../src/parts/MenuEntryId/MenuEntryId.js')

const changeWorkspace = (state, workspacePath) => {
  workspaceState.workspacePath = workspacePath
  return ViewletTerminals.handleWorkspaceChange(state, workspacePath)
}

const useTerminalsInstance = (state) => {
  const instance = { state }
  viewletStatesGetInstance.mockImplementation((key) => {
    if (key === ViewletModuleId.Layout) {
      return { state: { panelVisible: true, panelView: ViewletModuleId.Terminals } }
    }
    return key === state.uid ? instance : undefined
  })
  return instance
}

const createLoadedState = () => {
  return {
    ...ViewletTerminals.create(1, '', 10, 20, 800, 400),
    activeTerminalUids: [41],
    childUid: 41,
    childUids: [41],
    selectedIndex: 0,
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [41], uid: 41 }],
    terminalTabsEnabled: true,
  }
}

test('loadContent creates the xterm terminal view with the requested cwd', async () => {
  const state = ViewletTerminals.create(1, 'file:///workspace/folder', 10, 20, 800, 400)
  const newState = await ViewletTerminals.loadContent(state)

  expect(commandExecute).toHaveBeenCalledWith(
    'Layout.createViewlet',
    ViewletModuleId.Terminal2,
    42,
    0,
    {
      height: 400,
      width: 800,
      x: 10,
      y: 20,
    },
    'file:///workspace/folder',
    [terminalSpawnOptions],
  )
  expect(newState).toMatchObject({
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [42],
    selectedIndex: 0,
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [42], uid: 42 }],
    terminalTabsEnabled: true,
  })
})

test('workspace change disposes existing terminal splits and opens a terminal in the new workspace when selected', async () => {
  const state = {
    ...createLoadedState(),
    applicationId: 1,
    tabs: [
      { icon: 'terminal-bash', label: 'bash', terminalUids: [41, 43], uid: 41 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [44], uid: 44 },
    ],
  }
  useTerminalsInstance(state)

  const newState = await changeWorkspace(state, 'file:///workspace/b')

  expect(viewletDisposeFunctional.mock.calls).toEqual([[41], [43], [44]])
  expect(commandExecute).toHaveBeenCalledWith(
    'Layout.createViewlet',
    ViewletModuleId.Terminal2,
    42,
    0,
    { height: 400, width: 800, x: 10, y: 20 },
    'file:///workspace/b',
    [terminalSpawnOptions],
  )
  expect(newState).toMatchObject({
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [42],
    cwd: 'file:///workspace/b',
    selectedIndex: 0,
    tabs: [{ terminalUids: [42], uid: 42 }],
  })
})

test.each([
  ['hidden panel', { panelVisible: false, panelView: ViewletModuleId.Terminals }],
  ['another panel selected', { panelVisible: true, panelView: 'Output' }],
])('workspace change keeps the panel state for %s', async (_label, layoutState) => {
  const state = { ...createLoadedState(), applicationId: 1 }
  viewletStatesGetInstance.mockImplementation((moduleId) => (moduleId === ViewletModuleId.Layout ? { state: layoutState } : undefined))

  const newState = await changeWorkspace(state, 'file:///workspace/b')

  expect(viewletDisposeFunctional).toHaveBeenCalledWith(41)
  expect(commandExecute).not.toHaveBeenCalled()
  expect(newState).toMatchObject({ activeTerminalUids: [], childUid: -1, childUids: [], cwd: 'file:///workspace/b', selectedIndex: -1, tabs: [] })
})

test('an outdated workspace change disposes its terminal and keeps the later terminal', async () => {
  const instance = useTerminalsInstance({ ...createLoadedState(), cwd: 'file:///workspace/a' })
  const firstCreating = Promise.withResolvers<void>()
  const firstCreated = Promise.withResolvers<void>()
  commandExecute.mockImplementationOnce(() => {
    firstCreating.resolve()
    return firstCreated.promise
  })

  const first = changeWorkspace(instance.state, 'file:///workspace/b')
  await firstCreating.promise
  await changeWorkspace(instance.state, 'file:///workspace/c')
  firstCreated.resolve()
  await first

  expect(viewletDisposeFunctional.mock.calls).toEqual([[41], [42]])
  expect(instance.state).toMatchObject({
    childUid: 43,
    cwd: 'file:///workspace/c',
    tabs: [{ terminalUids: [43], uid: 43 }],
  })
})

test('switching back before the first workspace change has finished opens a terminal', async () => {
  const instance = useTerminalsInstance({ ...createLoadedState(), cwd: 'file:///workspace/a' })
  const firstCreating = Promise.withResolvers<void>()
  const firstCreated = Promise.withResolvers<void>()
  commandExecute.mockImplementationOnce(() => {
    firstCreating.resolve()
    return firstCreated.promise
  })

  const first = changeWorkspace(instance.state, 'file:///workspace/b')
  await firstCreating.promise
  await changeWorkspace(instance.state, 'file:///workspace/a')
  firstCreated.resolve()
  await first

  expect(viewletDisposeFunctional.mock.calls).toEqual([[41], [42]])
  expect(instance.state).toMatchObject({ childUid: 43, cwd: 'file:///workspace/a', tabs: [{ uid: 43 }] })
})

test('overlapping workspace changes start only the last terminal', async () => {
  const instance = useTerminalsInstance({ ...createLoadedState(), cwd: 'file:///workspace/a' })

  await Promise.all([changeWorkspace(instance.state, 'file:///workspace/b'), changeWorkspace(instance.state, 'file:///workspace/c')])

  expect(commandExecute).toHaveBeenCalledTimes(1)
  expect(viewletDisposeFunctional.mock.calls).toEqual([[41]])
  expect(instance.state).toMatchObject({ childUid: 42, cwd: 'file:///workspace/c', tabs: [{ uid: 42 }] })
})

test('a workspace change that arrives after a later one is ignored', async () => {
  const instance = useTerminalsInstance({ ...createLoadedState(), cwd: 'file:///workspace/b' })
  workspaceState.workspacePath = 'file:///workspace/b'

  await ViewletTerminals.handleWorkspaceChange(instance.state, 'file:///workspace/c')

  expect(viewletDisposeFunctional).not.toHaveBeenCalled()
  expect(commandExecute).not.toHaveBeenCalled()
  expect(instance.state).toMatchObject({ childUid: 41, cwd: 'file:///workspace/b' })
})

test('a workspace change disposes its terminal when the terminals view was replaced in the meantime', async () => {
  const instance = useTerminalsInstance({ ...createLoadedState(), cwd: 'file:///workspace/a' })
  commandExecute.mockImplementationOnce(async () => {
    viewletStatesGetInstance.mockReturnValue(undefined)
  })

  await changeWorkspace(instance.state, 'file:///workspace/b')

  expect(viewletDisposeFunctional.mock.calls).toEqual([[41], [42]])
  // The replacement restores this state and must not show the disposed terminals.
  expect(instance.state).toMatchObject({ childUid: -1, tabs: [] })
})

test('same workspace notification does not replace its terminal', async () => {
  const state = { ...createLoadedState(), cwd: 'file:///workspace/a' }

  await expect(changeWorkspace(state, 'file:///workspace/a')).resolves.toBe(state)

  expect(viewletDisposeFunctional).not.toHaveBeenCalled()
  expect(commandExecute).not.toHaveBeenCalled()
})

test('late exit from a previous workspace does not remove its replacement terminal', async () => {
  const state = {
    ...createLoadedState(),
    applicationId: 1,
    cwd: 'file:///workspace/b',
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [42], uid: 42 }],
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [42],
  }

  const newState = await ViewletTerminals.handleTerminalExit(state, 41)

  expect(newState).toBe(state)
})

test('adding a second terminal narrows both terminals for the tab sidebar', async () => {
  const state = createLoadedState()

  const newState = await ViewletTerminals.addTerminal(state)

  expect(newState.tabs).toHaveLength(2)
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [
    ['Viewlet.setBounds', 41, { height: 400, width: 710, x: 10, y: 20 }],
    ['Viewlet.setBounds', 42, { height: 400, width: 710, x: 10, y: 20 }],
  ])
})

test('removing the second terminal expands the remaining terminal to full width', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41, 42],
    childUids: [42],
    selectedIndex: 1,
    tabs: [
      { icon: 'terminal-bash', label: 'bash', terminalUids: [41], uid: 41 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [42], uid: 42 },
    ],
  }

  const newState = await ViewletTerminals.killTerminal(state)

  expect(newState.tabs).toHaveLength(1)
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [
    ['Viewlet.dispose', 41],
    ['Viewlet.setBounds', 42, { height: 400, width: 800, x: 10, y: 20 }],
  ])
})

test('dragging the terminal tabs sash resizes the tab list and all split terminals', async () => {
  const state = {
    ...createLoadedState(),
    childUids: [41, 42],
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [41, 42], uid: 41 }],
  }

  const newState = await ViewletTerminals.handleTerminalTabsSashPointerMove(state, 500)

  expect(newState.tabsWidth).toBe(310)
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [
    ['Viewlet.setBounds', 41, { height: 400, width: 245, x: 10, y: 20 }],
    ['Viewlet.setBounds', 42, { height: 400, width: 245, x: 255, y: 20 }],
  ])
})

test('dragging the terminal tabs sash respects minimum widths in narrow panels', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41, 42],
    childUid: 42,
    childUids: [42],
    selectedIndex: 1,
    tabs: [
      { icon: 'terminal-bash', label: 'bash', terminalUids: [41], uid: 41 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [42], uid: 42 },
    ],
    width: 120,
  }

  const newState = await ViewletTerminals.handleTerminalTabsSashPointerMove(state, -100)

  expect(newState.tabsWidth).toBe(60)
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.setBounds', 42, { height: 400, width: 60, x: 10, y: 20 }]])
})

test('terminal tab rendering updates when its width or panel bounds change', () => {
  const state = createLoadedState()
  const nextState = { ...state, tabsWidth: 160 }

  expect(ViewletTerminalsRender.render[0].isEqual(state, nextState)).toBe(false)
  expect(ViewletTerminalsRender.render[0].isEqual(state, { ...state, width: state.width + 1 })).toBe(false)
})

test('terminal tabs sash tracks pointer movement through release', () => {
  const listeners = ViewletTerminalsRender.renderEventListeners()

  expect(listeners).toContainEqual(
    expect.objectContaining({
      name: 'handleTerminalTabsSashPointerDown',
      trackPointerEvents: ['handleTerminalTabsSashPointerMove', 'handleTerminalTabsSashPointerUp'],
    }),
  )
})

test('loadContent preserves an explicit disabled terminal tabs preference', async () => {
  terminalTabsPreference = false
  const state = ViewletTerminals.create(1, 'file:///workspace/folder', 10, 20, 800, 400)

  const newState = await ViewletTerminals.loadContent(state)

  expect(commandExecute).toHaveBeenCalledWith(
    'Layout.createViewlet',
    ViewletModuleId.Terminal2,
    42,
    0,
    expect.objectContaining({ width: 800 }),
    'file:///workspace/folder',
    [terminalSpawnOptions],
  )
  expect(newState.terminalTabsEnabled).toBe(false)
})

test('loadContent reuses running terminals when the panel is reopened', async () => {
  const existingState = {
    ...createLoadedState(),
    height: 200,
    uid: 7,
    width: 600,
    x: 1,
    y: 2,
  }
  viewletStatesGetInstance.mockReturnValue({ state: existingState })
  const state = ViewletTerminals.create(9, 'file:///workspace/folder', 10, 20, 800, 400)

  const newState = await ViewletTerminals.loadContent(state)

  expect(commandExecute).not.toHaveBeenCalled()
  expect(viewletResize).toHaveBeenCalledWith(41, {
    height: 400,
    width: 800,
    x: 10,
    y: 20,
  })
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.setBounds', 41, { height: 400, width: 800, x: 10, y: 20 }]])
  expect(viewletStatesRemove).toHaveBeenCalledWith(7)
  expect(newState).toMatchObject({
    childUid: 41,
    childUids: [41],
    selectedIndex: 0,
    tabs: existingState.tabs,
    uid: 9,
  })
})

test('loadContent creates a terminal after the previous terminal was killed', async () => {
  const existingState = {
    ...createLoadedState(),
    activeTerminalUids: [],
    childUid: -1,
    childUids: [],
    selectedIndex: -1,
    tabs: [],
    uid: 7,
  }
  viewletStatesGetInstance.mockReturnValue({ state: existingState })
  const state = ViewletTerminals.create(9, 'file:///workspace/folder', 10, 20, 800, 400)

  const newState = await ViewletTerminals.loadContent(state)

  expect(commandExecute).toHaveBeenCalledWith(
    'Layout.createViewlet',
    ViewletModuleId.Terminal2,
    42,
    0,
    expect.anything(),
    'file:///workspace/folder',
    [terminalSpawnOptions],
  )
  expect(viewletStatesRemove).toHaveBeenCalledWith(7)
  expect(newState.childUid).toBe(42)
})

test('loadContent derives the terminal label and icon from the shell executable', async () => {
  terminalSpawnOptions.command = '/usr/bin/zsh'
  const state = ViewletTerminals.create(1, '', 10, 20, 800, 400)

  const newState = await ViewletTerminals.loadContent(state)

  expect(newState.tabs).toEqual([{ icon: 'terminal-bash', label: 'zsh', terminalUids: [42], uid: 42 }])
})

test('addTerminal shows the Claude icon for a terminal running the Claude CLI', async () => {
  const state = createLoadedState()

  const newState = await ViewletTerminals.addTerminal(state, '/workspace/folder', {
    args: ['--resume', 'session-1'],
    command: '/home/user/.local/bin/claude',
    cwd: '/workspace/folder',
    keepOpen: true,
  })

  expect(newState.tabs.at(-1)).toEqual({ icon: 'claude', label: 'claude', terminalUids: [42], uid: 42 })
})

test('addTerminal shows the Claude icon for the Windows Claude CLI executable', async () => {
  const state = createLoadedState()

  const newState = await ViewletTerminals.addTerminal(state, 'C:\\workspace', {
    args: [],
    command: 'C:\\Users\\user\\.local\\bin\\claude.exe',
    cwd: 'C:\\workspace',
    keepOpen: true,
  })

  expect(newState.tabs.at(-1)).toEqual({ icon: 'claude', label: 'claude', terminalUids: [42], uid: 42 })
})

test('addTerminal opens a new terminal tab without disposing the current terminal', async () => {
  const state = createLoadedState()

  const newState = await ViewletTerminals.addTerminal(state, 'file:///workspace/folder')

  expect(commandExecute).toHaveBeenCalledWith(
    'Layout.createViewlet',
    ViewletModuleId.Terminal2,
    42,
    0,
    {
      height: 400,
      width: 710,
      x: 10,
      y: 20,
    },
    'file:///workspace/folder',
    [terminalSpawnOptions],
  )
  expect(viewletDisposeFunctional).not.toHaveBeenCalled()
  expect(newState).toMatchObject({
    activeTerminalUids: [41, 42],
    childUid: 42,
    childUids: [42],
    focusVersion: 1,
    selectedIndex: 1,
  })
})

test('handleClickAction routes the panel add action', async () => {
  const state = createLoadedState()

  const newState = await ViewletTerminals.handleClickAction(state, 0, 'addTerminal')

  expect(commandExecute).toHaveBeenCalledWith('Layout.createViewlet', ViewletModuleId.Terminal2, 42, 0, expect.anything(), '', [terminalSpawnOptions])
  expect(newState.childUid).toBe(42)
})

test('renderActions wires terminal toolbar buttons to handleClickAction', () => {
  const state = createLoadedState()

  const dom = ViewletTerminalsRenderActions.renderActions.apply(state, state)

  expect(dom).toContainEqual(expect.objectContaining({ 'data-command': 'splitTerminal', onClick: 'handleClickAction' }))
})

test('renderEventListeners routes terminal toolbar clicks and stops panel event delegation', () => {
  expect(ViewletTerminalsRender.renderEventListeners()).toEqual(
    expect.arrayContaining([
      {
        name: 'handleClickTab',
        params: ['handleClickTab', 'event.currentTarget.dataset.index', 'event.currentTarget.dataset.terminalUid'],
      },
      {
        name: 'handleClickTerminalTabAction',
        params: [
          'handleClickTerminalTabAction',
          'event.currentTarget.dataset.index',
          'event.currentTarget.dataset.command',
          'event.currentTarget.dataset.terminalUid',
        ],
        stopPropagation: true,
      },
      {
        name: 'handleClickAction',
        params: ['handleClickAction', 'event.target.dataset.command'],
        stopPropagation: true,
      },
    ]),
  )
})

test('handleClickAction routes a functional action-root split event', async () => {
  const state = createLoadedState()

  const newState = await ViewletTerminals.handleClickAction(state, 'splitTerminal')

  expect(commandExecute).toHaveBeenCalledWith('Layout.createViewlet', ViewletModuleId.Terminal2, 42, 0, expect.anything(), '', [terminalSpawnOptions])
  expect(newState.childUids).toEqual([41, 42])
})

test('splitTerminal opens a new terminal to the right of the active terminal', async () => {
  const state = createLoadedState()

  const newState = await ViewletTerminals.splitTerminal(state)

  expect(commandExecute).toHaveBeenCalledWith(
    'Layout.createViewlet',
    ViewletModuleId.Terminal2,
    42,
    0,
    {
      height: 400,
      width: 355,
      x: 365,
      y: 20,
    },
    '',
    [terminalSpawnOptions],
  )
  expect(viewletResize).toHaveBeenCalledWith(41, {
    height: 400,
    width: 355,
    x: 10,
    y: 20,
  })
  expect(newState).toMatchObject({
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [41, 42],
    focusVersion: 1,
    tabs: [{ terminalUids: [41, 42] }],
  })
})

test('splitTerminal inserts the new terminal directly after the active split', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41],
    childUid: 41,
    childUids: [40, 41],
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [40, 41], uid: 40 }],
  }

  const newState = await ViewletTerminals.splitTerminal(state)

  expect(newState.childUids).toEqual([40, 41, 42])
  expect(commandExecute).toHaveBeenCalledWith(
    'Layout.createViewlet',
    ViewletModuleId.Terminal2,
    42,
    0,
    expect.objectContaining({ x: 10 + (710 / 3) * 2 }),
    '',
    [terminalSpawnOptions],
  )
})

test('handleMouseDown selects and focuses the terminal the user pressed', () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [41, 42],
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [41, 42], uid: 41 }],
  }

  const newState = ViewletTerminals.handleMouseDown(state, 41)

  expect(newState).toMatchObject({
    activeTerminalUids: [41],
    childUid: 41,
    focusVersion: 1,
  })
  expect(focusSetFocus).toHaveBeenCalledWith(WhenExpression.FocusTerminal)
  expect(ViewletTerminalsRender.renderFocus.apply(state, newState)).toEqual([['Viewlet.focus', 41]])
})

test('handleMouseDown focuses an already active terminal', () => {
  const state = createLoadedState()

  const newState = ViewletTerminals.handleMouseDown(state, 41)

  expect(newState).toMatchObject({
    activeTerminalUids: [41],
    childUid: 41,
    focusVersion: 1,
  })
  expect(focusSetFocus).toHaveBeenCalledWith(WhenExpression.FocusTerminal)
  expect(ViewletTerminalsRender.renderFocus.apply(state, newState)).toEqual([['Viewlet.focus', 41]])
})

test('sendText writes text to the active terminal', async () => {
  const state = createLoadedState()

  await expect(ViewletTerminals.sendText(state, 'echo hello world\r')).resolves.toBe(state)

  expect(viewletExecuteViewletCommand).toHaveBeenCalledWith(41, 'handleInput', 'echo hello world\r')
})

test('sendText rejects when there is no active terminal', async () => {
  const state = ViewletTerminals.create(1, '', 10, 20, 800, 400)

  await expect(ViewletTerminals.sendText(state, 'echo hello world\r')).rejects.toThrow('No active terminal')
  expect(viewletExecuteViewletCommand).not.toHaveBeenCalled()
})

test('killTerminal disposes the active split and expands the remaining split', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [41, 42],
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [41, 42], uid: 41 }],
  }

  const newState = await ViewletTerminals.killTerminal(state)

  expect(viewletDisposeFunctional).toHaveBeenCalledWith(42)
  expect(viewletResize).toHaveBeenCalledWith(41, {
    height: 400,
    width: 800,
    x: 10,
    y: 20,
  })
  expect(newState).toMatchObject({
    activeTerminalUids: [41],
    childUid: 41,
    childUids: [41],
    focusVersion: 1,
    tabs: [{ terminalUids: [41] }],
  })
})

test('handleTerminalExit disposes an exited split and keeps the active split focused', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [41, 42],
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [41, 42], uid: 41 }],
  }

  const newState = await ViewletTerminals.handleTerminalExit(state, 41)

  expect(viewletDisposeFunctional).toHaveBeenCalledWith(41)
  expect(viewletResize).toHaveBeenCalledWith(42, {
    height: 400,
    width: 800,
    x: 10,
    y: 20,
  })
  expect(newState).toMatchObject({
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [42],
    focusVersion: 0,
    tabs: [{ terminalUids: [42] }],
  })
})

test('handleTerminalExit removes a background tab without changing the selected terminal', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41, 42],
    childUid: 42,
    childUids: [42],
    selectedIndex: 1,
    tabs: [
      { icon: 'terminal-bash', label: 'bash', terminalUids: [41], uid: 41 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [42], uid: 42 },
    ],
  }

  const newState = await ViewletTerminals.handleTerminalExit(state, 41)

  expect(viewletDisposeFunctional).toHaveBeenCalledWith(41)
  expect(newState).toMatchObject({
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [42],
    focusVersion: 0,
    selectedIndex: 0,
    tabs: [{ terminalUids: [42] }],
  })
})

test('handleTerminalExit ignores a terminal that is no longer owned', async () => {
  const state = createLoadedState()

  await expect(ViewletTerminals.handleTerminalExit(state, 99)).resolves.toBe(state)

  expect(viewletDisposeFunctional).not.toHaveBeenCalled()
  expect(rendererProcessInvoke).not.toHaveBeenCalled()
})

test('killTerminal removes an empty tab and selects the next terminal tab', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41, 42],
    childUid: 41,
    childUids: [41],
    tabs: [
      { icon: 'terminal-bash', label: 'bash', terminalUids: [41], uid: 41 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [42], uid: 42 },
    ],
  }

  const newState = await ViewletTerminals.killTerminal(state)

  expect(viewletDisposeFunctional).toHaveBeenCalledWith(41)
  expect(newState).toMatchObject({
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [42],
    selectedIndex: 0,
  })
})

test('focusIndex selects an existing terminal group without recreating or disposing it', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41, 43],
    childUid: 41,
    childUids: [41],
    tabs: [
      { icon: 'terminal-bash', label: 'bash', terminalUids: [41], uid: 41 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [42, 43], uid: 42 },
    ],
  }

  const newState = await ViewletTerminals.focusIndex(state, 1)

  expect(commandExecute).not.toHaveBeenCalled()
  expect(viewletDisposeFunctional).not.toHaveBeenCalled()
  expect(newState).toMatchObject({
    childUid: 43,
    childUids: [42, 43],
    focusVersion: 1,
    selectedIndex: 1,
  })
})

test('handleClickTab selects a terminal from its DOM dataset index', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41, 42],
    tabs: [
      { icon: 'terminal-bash', label: 'bash', terminalUids: [41], uid: 41 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [42], uid: 42 },
    ],
  }

  const newState = await ViewletTerminals.handleClickTab(state, '1')

  expect(newState).toMatchObject({
    childUid: 42,
    childUids: [42],
    selectedIndex: 1,
  })
})

test('handleClickTab focuses the split identified by its DOM dataset', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41],
    childUid: 41,
    childUids: [41, 42],
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [41, 42], uid: 41 }],
  }

  const newState = await ViewletTerminals.handleClickTab(state, '0', '42')

  expect(newState).toMatchObject({
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [41, 42],
    selectedIndex: 0,
  })
})

test('right-clicking any terminal split opens the context menu for its shared tab', async () => {
  const state = {
    ...createLoadedState(),
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [41, 42], uid: 41 }],
  }

  await ViewletTerminals.handleTabContextMenu(state, '42', 100, 200)

  expect(contextMenuShow2).toHaveBeenCalledWith(state.uid, MenuEntryId.TerminalTab, 100, 200, 41)
})

test('renaming a terminal tab updates its stable tab identity without changing terminal processes', () => {
  const state = {
    ...createLoadedState(),
    tabs: [
      { icon: 'terminal-bash', label: 'first', terminalUids: [41], uid: 41 },
      { icon: 'terminal-bash', label: 'second', terminalUids: [42], uid: 42 },
    ],
  }
  const editing = ViewletTerminals.startRenameTerminal(state, 42)
  const renamed = ViewletTerminals.acceptRenameTerminal(editing, 42, 'build')

  expect(renamed.tabs.map((tab) => tab.label)).toEqual(['first', 'build'])
  expect(renamed.childUids).toBe(state.childUids)
  expect(renamed.renamingTabUid).toBe(-1)
})

test('canceling or accepting an empty terminal name preserves the current label', () => {
  const state = {
    ...createLoadedState(),
    renamingTabUid: 41,
  }

  expect(ViewletTerminals.cancelRenameTerminal(state, 41).tabs[0].label).toBe('bash')
  expect(ViewletTerminals.acceptRenameTerminal(state, 41, '').tabs[0].label).toBe('bash')
})

test('accepting a rename with Enter returns focus to the active terminal', () => {
  const state = {
    ...createLoadedState(),
    renamingTabUid: 41,
  }

  const newState = ViewletTerminals.handleRenameTerminalKeyDown(state, 41, 'Enter', 'build')

  expect(newState.tabs[0].label).toBe('build')
  expect(newState.focusVersion).toBe(state.focusVersion + 1)
  expect(focusSetFocus).toHaveBeenCalledWith(WhenExpression.FocusTerminal)
  expect(ViewletTerminalsRender.renderFocus.apply(state, newState)).toEqual([['Viewlet.focus', state.childUid]])
})

test('canceling a rename with Escape returns focus to the active terminal', () => {
  const state = {
    ...createLoadedState(),
    renamingTabUid: 41,
  }

  const newState = ViewletTerminals.handleRenameTerminalKeyDown(state, 41, 'Escape', '')

  expect(newState.tabs[0].label).toBe('bash')
  expect(newState.focusVersion).toBe(state.focusVersion + 1)
  expect(focusSetFocus).toHaveBeenCalledWith(WhenExpression.FocusTerminal)
  expect(ViewletTerminalsRender.renderFocus.apply(state, newState)).toEqual([['Viewlet.focus', state.childUid]])
})

test('removing a tab cancels its active rename', async () => {
  const state = {
    ...createLoadedState(),
    renamingTabUid: 41,
  }

  const newState = await ViewletTerminals.killTerminalTab(state, 0)

  expect(newState.renamingTabUid).toBe(-1)
})

test('renderDom updates split selection when the focused terminal changes', () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41],
    childUid: 41,
    childUids: [41, 42],
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [41, 42], uid: 41 }],
  }
  const newState = { ...state, activeTerminalUids: [42], childUid: 42 }

  expect(ViewletTerminalsRender.render[0].isEqual(state, newState)).toBe(false)
})

test('handleClickTerminalTabAction disposes the clicked terminal tab and focuses the previous tab', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41, 42, 43],
    childUid: 41,
    childUids: [41],
    selectedIndex: 0,
    tabs: [
      { icon: 'terminal-bash', label: 'bash', terminalUids: [41], uid: 41 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [42], uid: 42 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [43], uid: 43 },
    ],
  }

  const newState = await ViewletTerminals.handleClickTerminalTabAction(state, '2', 'killTerminalTab')

  expect(viewletDisposeFunctional).toHaveBeenCalledWith(43)
  expect(viewletResize).toHaveBeenCalledWith(42, {
    height: 400,
    width: 710,
    x: 10,
    y: 20,
  })
  expect(newState).toMatchObject({
    activeTerminalUids: [41, 42],
    childUid: 42,
    childUids: [42],
    selectedIndex: 1,
  })
})

test('handleClickTerminalTabAction disposes only the clicked split', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [42],
    childUid: 42,
    childUids: [41, 42],
    selectedIndex: 0,
    tabs: [{ icon: 'terminal-bash', label: 'bash', terminalUids: [41, 42], uid: 41 }],
  }

  const newState = await ViewletTerminals.handleClickTerminalTabAction(state, '0', 'killTerminalSplit', '42')

  expect(viewletDisposeFunctional).toHaveBeenCalledWith(42)
  expect(newState).toMatchObject({
    activeTerminalUids: [41],
    childUid: 41,
    childUids: [41],
    selectedIndex: 0,
    tabs: [{ terminalUids: [41] }],
  })
})

test('killTerminalTab expands the remaining terminal when the sidebar becomes hidden', async () => {
  const state = {
    ...createLoadedState(),
    activeTerminalUids: [41, 42],
    childUid: 42,
    childUids: [42],
    selectedIndex: 1,
    tabs: [
      { icon: 'terminal-bash', label: 'bash', terminalUids: [41], uid: 41 },
      { icon: 'terminal-bash', label: 'bash', terminalUids: [42], uid: 42 },
    ],
  }

  const newState = await ViewletTerminals.killTerminalTab(state, 1)

  expect(viewletDisposeFunctional).toHaveBeenCalledWith(42)
  expect(viewletResize).toHaveBeenCalledWith(41, {
    height: 400,
    width: 800,
    x: 10,
    y: 20,
  })
  expect(newState).toMatchObject({
    activeTerminalUids: [41],
    childUid: 41,
    childUids: [41],
    selectedIndex: 0,
  })
})

test('getOwnedViewletIds includes every terminal instance for parent disposal', () => {
  const state = {
    ...createLoadedState(),
    tabs: [
      { terminalUids: [41, 42], uid: 41 },
      { terminalUids: [43], uid: 43 },
    ],
  }

  expect(ViewletTerminals.getOwnedViewletIds(state)).toEqual([41, 42, 43])
})

test('focus eventually focuses the active xterm child', () => {
  const state = createLoadedState()

  const newState = ViewletTerminals.focus(state)

  expect(newState.focusVersion).toBe(1)
  expect(focusSetFocus).toHaveBeenCalledWith(WhenExpression.FocusTerminal)
  expect(ViewletTerminalsRender.renderFocus.isEqual(state, newState)).toBe(false)
  expect(ViewletTerminalsRender.renderFocus.apply(state, newState)).toEqual([['Viewlet.focus', 41]])
})

test('focus does nothing when there are no terminal instances', () => {
  const state = ViewletTerminals.create(1, '', 10, 20, 800, 400)

  expect(ViewletTerminals.focus(state)).toBe(state)
  expect(focusSetFocus).not.toHaveBeenCalled()
})

test.each(['killTerminal', 'killTerminalTab'])('%s hides the panel after rendering the final terminal removal', async (command) => {
  const state = createLoadedState()
  const newState = await ViewletTerminals[command](state, 0)
  expect(newState.tabs).toEqual([])
  expect(commandExecute).not.toHaveBeenCalled()
  await ViewletTerminals.afterRender(state, newState)
  expect(commandExecute).toHaveBeenCalledWith('Layout.hidePanel')
})

test('afterRender keeps the panel open while terminals remain', async () => {
  const state = createLoadedState()
  const splitState = { ...state, childUids: [41, 42], tabs: [{ ...state.tabs[0], terminalUids: [41, 42] }] }
  const newState = await ViewletTerminals.killTerminal(splitState)
  await ViewletTerminals.afterRender(splitState, newState)
  expect(commandExecute).not.toHaveBeenCalled()
})

test('afterRender does not hide the panel for a terminal exit', async () => {
  const state = createLoadedState()
  const newState = await ViewletTerminals.handleTerminalExit(state, 41)
  await ViewletTerminals.afterRender(state, newState)
  expect(commandExecute).not.toHaveBeenCalled()
})

test('detaching a split preserves the running viewlet and leaves the other split active', async () => {
  const state = {
    ...ViewletTerminals.create(1, '', 10, 20, 800, 400),
    terminalTabsEnabled: true,
    tabs: [{ uid: 41, terminalUids: [41, 42], label: 'bash', icon: 'terminal-bash' }],
    selectedIndex: 0,
    activeTerminalUids: [41],
    childUid: 41,
    childUids: [41, 42],
  }
  const detached = await ViewletTerminals.detachTerminal(state, 41)
  expect(detached.childUids).toEqual([42])
  expect(viewletDisposeFunctional).not.toHaveBeenCalled()
  const restored = await ViewletTerminals.attachTerminal(detached, { uid: 41, groupUid: 41, label: 'bash', icon: 'terminal-bash' }, 0, 0)
  expect(restored.tabs).toEqual(state.tabs)
  expect(restored.childUids).toEqual([41, 42])
  expect(commandExecute).not.toHaveBeenCalled()
})

test('terminal drag data contains no file or plain text fallback', async () => {
  const state = { ...ViewletTerminals.create(1, '', 0, 0, 800, 400), tabs: [{ uid: 41, label: 'bash', icon: 'terminal-bash' }] }
  await ViewletTerminals.handleTabPointerDown(state, '41')
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [
    [
      'Viewlet.setDragData',
      1,
      { items: [{ type: 'application/x-lvce-terminal', data: 'lvce-terminal:{"sourceUid":1,"terminalUid":41}' }], label: 'bash' },
    ],
  ])
  await ViewletTerminals.handleDragEnd(state)
  expect(rendererProcessInvoke).toHaveBeenLastCalledWith('Viewlet.sendMultiple', [['Viewlet.setDragData', 1, { items: [], label: '' }]])
})

test('file execution uses its explicit process without starting a shell command string', async () => {
  const execution = { command: 'node', args: ['--', '/workspace/a ; $(touch nope).js'], cwd: '/workspace', keepOpen: true }
  const state = createLoadedState()
  const result = await ViewletTerminals.addTerminal(state, execution.cwd, execution)
  expect(commandExecute).toHaveBeenCalledWith('Layout.createViewlet', ViewletModuleId.Terminal2, 42, 0, expect.any(Object), execution.cwd, [
    execution,
  ])
  expect(result.tabs.at(-1).label).toBe('node')
})
