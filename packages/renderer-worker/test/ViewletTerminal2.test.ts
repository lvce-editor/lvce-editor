import { beforeEach, expect, jest, test } from '@jest/globals'

const commandExecute = jest.fn<any>()
const executeViewletCommand = jest.fn()
const setViewletState = jest.fn<(...args: unknown[]) => Promise<void>>()
const getViewletState = jest.fn((_key: string) => ({ previewId: 71 }))
const getViewletInstance = jest.fn((_uid: number) => ({ state: { disposed: false }, status: 'loaded' }))
const focusSetFocus = jest.fn()
const rendererProcessInvoke = jest.fn()
const terminalWorkerInvoke = jest.fn<(...args: unknown[]) => Promise<void>>()
const handleTerminalData = jest.fn()
const disposeTerminal = jest.fn()
const resolveUrl = jest.fn(async (_workspaceUri: string, uri: string) => uri)
const extensionHostExecute = jest.fn<(...args: unknown[]) => Promise<void>>()

beforeEach(() => {
  executeViewletCommand.mockClear()
  getViewletState.mockClear()
  focusSetFocus.mockClear()
  commandExecute.mockClear()
  rendererProcessInvoke.mockClear()
  terminalWorkerInvoke.mockClear()
  extensionHostExecute.mockReset()
  setViewletState.mockClear()
  getViewletInstance.mockImplementation(() => ({ state: { disposed: false }, status: 'loaded' }))
})

jest.unstable_mockModule('../src/parts/AutoForwardPorts/AutoForwardPorts.ts', () => ({ disposeTerminal, handleTerminalData, resolveUrl }))

jest.unstable_mockModule('../src/parts/Command/Command.js', () => {
  return {
    execute: commandExecute,
  }
})

jest.unstable_mockModule('../src/parts/ExtensionHost/ExtensionHostCommands.js', () => ({ executeCommand: extensionHostExecute }))

jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({ executeViewletCommand, setState: setViewletState }))
jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => ({ getInstance: getViewletInstance, getState: getViewletState }))

jest.unstable_mockModule('../src/parts/Focus/Focus.js', () => {
  return {
    setFocus: focusSetFocus,
  }
})

jest.unstable_mockModule('../src/parts/GetTerminalSpawnOptions/GetTerminalSpawnOptions.js', () => {
  return {
    getTerminalSpawnOptions() {
      return {
        args: ['-i'],
        command: 'bash',
      }
    },
  }
})

jest.unstable_mockModule('../src/parts/Preferences/Preferences.js', () => {
  return {
    get(key) {
      if (key === 'terminal.backend') {
        return 'mock'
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

jest.unstable_mockModule('../src/parts/TerminalWorker/TerminalWorker.js', () => {
  return {
    invoke: terminalWorkerInvoke,
  }
})

jest.unstable_mockModule('../src/parts/Workspace/Workspace.js', () => {
  return {
    state: {
      workspacePath: '/workspace',
    },
  }
})

const ViewletTerminal2 = await import('../src/parts/ViewletTerminal2/ViewletTerminal2.ts')
const ViewletTerminal2Commands = await import('../src/parts/ViewletTerminal2/ViewletTerminal2Commands.ts')

test('create initializes xterm dimensions', () => {
  expect(ViewletTerminal2.create(1)).toMatchObject({
    columns: 80,
    disposed: false,
    rows: 24,
    uid: 1,
    xtermMounted: false,
  })
})

test('loadContent mounts xterm before starting the terminal transport', async () => {
  const state = ViewletTerminal2.create(2)
  const newState = await ViewletTerminal2.loadContent(state, undefined, undefined)

  expect(terminalWorkerInvoke).not.toHaveBeenCalled()
  expect(newState).toMatchObject({
    args: ['-i'],
    command: 'bash',
    xtermMounted: true,
  })
})

test('loadContent uses spawn options supplied by the terminal tabs parent', async () => {
  const state = ViewletTerminal2.create(9)
  const spawnOptions = {
    args: ['-l'],
    command: 'zsh',
    disposeCommand: { args: ['session'], command: 'devcontainer.disposeTerminal' },
  }

  const newState = await ViewletTerminal2.loadContent(state, undefined, spawnOptions)

  expect(terminalWorkerInvoke).not.toHaveBeenCalled()
  expect(newState).toMatchObject(spawnOptions)
})

test('loadContentLater starts the terminal transport in the requested cwd', async () => {
  const state = {
    ...ViewletTerminal2.create(2, 'file:///workspace/folder'),
    args: ['-i'],
    command: 'bash',
  }
  await ViewletTerminal2.loadContentLater(state)

  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.create', 2, 'file:///workspace/folder', 'bash', ['-i'], {
    backend: 'mock',
  })
})

test('loadContentLater falls back to the workspace cwd', async () => {
  const state = {
    ...ViewletTerminal2.create(3),
    args: ['-l'],
    command: 'zsh',
  }
  await ViewletTerminal2.loadContentLater(state)

  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.create', 3, '/workspace', 'zsh', ['-l'], {
    backend: 'mock',
  })
})

test('commands expose deferred terminal startup', () => {
  expect(ViewletTerminal2Commands.Commands.loadContentLater).toBe(ViewletTerminal2.loadContentLater)
})

test('handleInput forwards xterm input to the terminal worker', async () => {
  const state = ViewletTerminal2.create(3)
  await expect(ViewletTerminal2.handleInput(state, 'echo hello\r')).resolves.toBe(state)
  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.write', 3, 'echo hello\r')
})

test('handleData forwards pty output to renderer-process xterm', async () => {
  const state = ViewletTerminal2.create(4)
  const data = new Uint8Array([97, 98, 99])
  await expect(ViewletTerminal2.handleData(state, data)).resolves.toBe(state)
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.send', 4, 'write', data)
})

test('handleExit removes the exited terminal from its parent', async () => {
  const state = ViewletTerminal2.create(10)

  await expect(ViewletTerminal2.handleExit(state)).resolves.toBe(state)

  expect(commandExecute).toHaveBeenCalledWith('Terminals.handleTerminalExit', 10)
})

test('xterm resize command forwards new dimensions to the terminal worker', async () => {
  const { Commands } = await import('../src/parts/ViewletTerminal2/ViewletTerminal2Commands.ts')
  const state = ViewletTerminal2.create(5)
  const resized = await Commands.resize(state, { columns: 120, rows: 40 })
  expect(resized).toMatchObject({ columns: 120, rows: 40 })
  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.resize', 5, 120, 40)
  expect(state.columns).toBe(80)
  expect(state.rows).toBe(24)
})

test('clear resets the xterm display', async () => {
  const state = ViewletTerminal2.create(6)
  await expect(ViewletTerminal2.clear(state)).resolves.toBe(state)
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.send', 6, 'write', new TextEncoder().encode('\u{1B}c'))
})

test('handleMouseDown focuses the terminal context', () => {
  const state = ViewletTerminal2.create(7)
  expect(ViewletTerminal2.handleMouseDown(state)).toBe(state)
  expect(focusSetFocus).toHaveBeenCalledTimes(1)
})

test('dispose closes the terminal transport', async () => {
  const state = ViewletTerminal2.create(8)
  await expect(ViewletTerminal2.dispose(state)).resolves.toMatchObject({
    disposed: true,
  })
  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.dispose', 8)
})

test('dispose cleans up its remote session before closing the host transport', async () => {
  const state = { ...ViewletTerminal2.create(8), disposeCommand: { args: ['session'], command: 'devcontainer.disposeTerminal' } }
  extensionHostExecute.mockImplementationOnce(async () => {
    expect(terminalWorkerInvoke).not.toHaveBeenCalled()
  })
  await expect(ViewletTerminal2.dispose(state)).resolves.toMatchObject({ disposed: true })
  expect(extensionHostExecute).toHaveBeenCalledWith('devcontainer.disposeTerminal', 'session')
  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.dispose', 8)
})

test('dispose still closes the host transport if remote cleanup fails', async () => {
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    extensionHostExecute.mockRejectedValueOnce(new Error('Container host is unavailable'))
    const state = { ...ViewletTerminal2.create(8), disposeCommand: { args: ['session'], command: 'devcontainer.disposeTerminal' } }
    await expect(ViewletTerminal2.dispose(state)).resolves.toMatchObject({ disposed: true })
    expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.dispose', 8)
    expect(warning).toHaveBeenCalled()
  } finally {
    warning.mockRestore()
  }
})

test.each(['http://localhost:3333/', 'https://example.com/path?query=value#section'])(
  'handleLink opens a foreground tab in the preview browser: %s',
  async (uri) => {
    const state = ViewletTerminal2.create(1)

    expect(await ViewletTerminal2.handleLink(state, uri)).toBe(state)

    expect(commandExecute).toHaveBeenCalledWith('Layout.showPreview', 'simple-browser://')
    expect(getViewletState).toHaveBeenCalledWith('Layout')
    expect(executeViewletCommand).toHaveBeenCalledWith(71, 'openTab', uri, 'foreground-tab')
  },
)

test('handleLink waits for the preview to finish opening before creating a tab', async () => {
  let finishOpening: () => void = () => {}
  commandExecute.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finishOpening = resolve
      }),
  )
  const promise = ViewletTerminal2.handleLink(ViewletTerminal2.create(1), 'http://localhost:3333/')
  expect(executeViewletCommand).not.toHaveBeenCalled()
  expect(getViewletState).not.toHaveBeenCalled()

  finishOpening()
  await promise

  expect(executeViewletCommand).toHaveBeenCalledWith(71, 'openTab', 'http://localhost:3333/', 'foreground-tab')
})

test.each(['javascript:alert(1)', 'file:///tmp/test.html', 'invalid', 'https://'])(
  'handleLink ignores unsupported or invalid links: %s',
  async (uri) => {
    const state = ViewletTerminal2.create(1)
    expect(await ViewletTerminal2.handleLink(state, uri)).toBe(state)
    expect(commandExecute).not.toHaveBeenCalled()
    expect(executeViewletCommand).not.toHaveBeenCalled()
  },
)

test('registers the terminal link handler', () => {
  expect(ViewletTerminal2Commands.Commands.handleLink).toBe(ViewletTerminal2.handleLink)
})

test('uses the host launch directory supplied by the container terminal resolver', async () => {
  const state = ViewletTerminal2.create(42, 'devcontainers:///abc123/src')
  const options = { args: ['devcontainer.js', 'exec', 'sh'], command: '/usr/bin/node', cwd: '/host/project' }
  const loaded = await ViewletTerminal2.loadContent(state, undefined, options)
  await ViewletTerminal2.loadContentLater(loaded)
  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.create', 42, '/host/project', options.command, options.args, { backend: 'mock' })
})

test('startup failures remain visible in the terminal instead of removing its tab', async () => {
  terminalWorkerInvoke.mockRejectedValueOnce(new Error('SSH connection refused'))
  const state = { ...ViewletTerminal2.create(301), command: 'bash' }
  await ViewletTerminal2.loadContentLater(state)
  const data = rendererProcessInvoke.mock.calls.find((call) => call[2] === 'write')?.[3] as Uint8Array
  expect(new TextDecoder().decode(data)).toBe(
    '\r\nFailed to start terminal: SSH connection refused\r\nCheck the shell, working directory, and workspace connection. Create a new terminal to retry.\r\n',
  )
  expect(commandExecute).not.toHaveBeenCalledWith('Terminals.handleTerminalExit', 301)
})

test('workspace changes show one terminal retry instruction', async () => {
  terminalWorkerInvoke.mockRejectedValueOnce(new Error('Workspace changed while starting the terminal. Create a new terminal to retry.'))
  const state = { ...ViewletTerminal2.create(303), command: 'bash' }
  await ViewletTerminal2.loadContentLater(state)
  const data = rendererProcessInvoke.mock.calls.find((call) => call[2] === 'write')?.[3] as Uint8Array
  const output = new TextDecoder().decode(data)
  expect(output).toBe('\r\nFailed to start terminal: Workspace changed while starting the terminal.\r\nCreate a new terminal to retry.\r\n')
  expect(output.match(/Create a new terminal to retry/g)).toHaveLength(1)
  expect(commandExecute).not.toHaveBeenCalledWith('Terminals.handleTerminalExit', 303)
})

test('nonzero process exit keeps its diagnostic visible', async () => {
  const state = ViewletTerminal2.create(302)
  await ViewletTerminal2.handleExit(state, { exitCode: 127, signal: 0 })
  const data = rendererProcessInvoke.mock.calls.find((call) => call[2] === 'write')?.[3] as Uint8Array
  expect(new TextDecoder().decode(data)).toContain('exited with code 127')
  expect(commandExecute).not.toHaveBeenCalledWith('Terminals.handleTerminalExit', 302)
})

test('preserves the container interpreter environment through terminal creation', async () => {
  const state = ViewletTerminal2.create(3912, 'devcontainers:///abc123')
  const env = { ELECTRON_RUN_AS_NODE: '1' }
  const options = { args: ['devcontainer.js'], command: '/electron', cwd: '/host', env }
  const loaded = await ViewletTerminal2.loadContent(state, undefined, options)
  await ViewletTerminal2.loadContentLater(loaded)
  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.create', 3912, '/host', options.command, options.args, { backend: 'mock', env })
})

test('an unavailable web terminal shows its explanation without creating a process', async () => {
  const spawnError = 'Terminals are unavailable in this web workspace. Connect to a remote workspace to run a shell.'
  const state = await ViewletTerminal2.loadContent(ViewletTerminal2.create(55), undefined, { args: [], command: '', spawnError })
  await ViewletTerminal2.loadContentLater(state)
  await ViewletTerminal2.handleInput(state, 'input')
  await ViewletTerminal2.resize(state, { width: 800, height: 600 })
  await ViewletTerminal2.dispose(state)
  expect(terminalWorkerInvoke).not.toHaveBeenCalled()
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.send', 55, 'write', new TextEncoder().encode(`\r\n${spawnError}\r\n`))
})

test('successful file execution retains output and its terminal tab', async () => {
  const state = { ...ViewletTerminal2.create(10), keepOpen: true }
  await ViewletTerminal2.handleExit(state, { exitCode: 0 })
  expect(commandExecute).not.toHaveBeenCalledWith('Terminals.handleTerminalExit', 10)
  expect(rendererProcessInvoke).toHaveBeenCalledWith('Viewlet.send', 10, 'write', new TextEncoder().encode('\r\nProcess exited with code 0.\r\n'))
})

test('file execution names the runtime when the backend only reports a generic spawn failure', async () => {
  const state = { ...ViewletTerminal2.create(10), args: [], command: 'missing-runtime', cwd: '/workspace', keepOpen: true }
  terminalWorkerInvoke.mockRejectedValueOnce(new Error('spawn failed'))
  await ViewletTerminal2.loadContentLater(state)
  const bytes = rendererProcessInvoke.mock.calls[0][3] as Uint8Array
  const output = new TextDecoder().decode(bytes)
  expect(output).toContain('Failed to start terminal (missing-runtime): spawn failed')
})

test.each([{ exitCode: 1 }, { exitCode: 127 }, { signal: 9 }])('file process exit names the runtime: %j', async (event) => {
  const state = { ...ViewletTerminal2.create(10), command: 'missing-runtime', keepOpen: true }
  await ViewletTerminal2.handleExit(state, event)
  const bytes = rendererProcessInvoke.mock.calls[0][3] as Uint8Array
  const output = new TextDecoder().decode(bytes)
  expect(output).toContain('The terminal process (missing-runtime) exited with')
  expect(commandExecute).not.toHaveBeenCalledWith('Terminals.handleTerminalExit', 10)
})

test('resolves tunnel terminal loopback links before opening the browser', async () => {
  const state = { ...ViewletTerminal2.create(1), cwd: 'remote-server://tunnel.example/workspace' }
  const url = 'http://127.0.0.1:8080/nested?q=1#part'
  const preview = 'https://tunnel.example/preview/grant/nested?q=1#part'
  extensionHostExecute.mockResolvedValue(preview as never)
  await ViewletTerminal2.handleLink(state, url)
  expect(extensionHostExecute).toHaveBeenCalledWith('remote-server.resolveHttpPreview', state.cwd, url)
  expect(executeViewletCommand).toHaveBeenCalledWith(71, 'openTab', preview, 'foreground-tab')
})

test('keeps tunnel terminal external links unchanged and does not open failed previews', async () => {
  const state = { ...ViewletTerminal2.create(1), cwd: 'remote-server://tunnel.example/workspace' }
  await ViewletTerminal2.handleLink(state, 'https://example.com/path')
  expect(extensionHostExecute).not.toHaveBeenCalled()
  expect(executeViewletCommand).toHaveBeenCalledWith(71, 'openTab', 'https://example.com/path', 'foreground-tab')
  commandExecute.mockClear()
  extensionHostExecute.mockRejectedValue(new Error('Session expired'))
  await expect(ViewletTerminal2.handleLink(state, 'http://localhost:8080')).rejects.toThrow('Session expired')
  expect(commandExecute).not.toHaveBeenCalled()
})

test('resolves the captured workspace URI when the remote shell cwd is an OS path', async () => {
  const state = { ...ViewletTerminal2.create(1), cwd: '/home/user/project', workspaceUri: 'remote-server://tunnel.example/home/user/project' }
  extensionHostExecute.mockResolvedValue('https://tunnel.example/preview/grant/' as never)
  await ViewletTerminal2.handleLink(state, 'http://localhost:8080/')
  expect(extensionHostExecute).toHaveBeenCalledWith('remote-server.resolveHttpPreview', state.workspaceUri, 'http://localhost:8080/')
})

test('opens the forwarded address of Remote SSH terminal links', async () => {
  const state = { ...ViewletTerminal2.create(1), workspaceUri: 'remote-ssh://host/work' }
  resolveUrl.mockResolvedValueOnce('http://localhost:40000/')
  await ViewletTerminal2.handleLink(state, 'http://localhost:5173/')
  expect(resolveUrl).toHaveBeenCalledWith('remote-ssh://host/work', 'http://localhost:5173/')
  expect(executeViewletCommand).toHaveBeenCalledWith(71, 'openTab', 'http://localhost:40000/', 'foreground-tab')
})

test('does not open a Remote SSH link when its port cannot be forwarded', async () => {
  const state = { ...ViewletTerminal2.create(1), workspaceUri: 'remote-ssh://host/work' }
  resolveUrl.mockRejectedValueOnce(new Error('forwarding is disabled'))
  await expect(ViewletTerminal2.handleLink(state, 'http://localhost:5173/')).rejects.toThrow('forwarding is disabled')
  expect(commandExecute).not.toHaveBeenCalled()
})

test('inspects terminal output for ports until the terminal is disposed', async () => {
  const state = { ...ViewletTerminal2.create(12), workspaceUri: 'remote-ssh://host/work' }
  const data = new TextEncoder().encode('http://localhost:5173/')
  await ViewletTerminal2.handleData(state, data)
  expect(handleTerminalData).toHaveBeenCalledWith(12, 'remote-ssh://host/work', data)
  await ViewletTerminal2.dispose(state)
  expect(disposeTerminal).toHaveBeenCalledWith(12)
})

test('a failed script leaves its tab running the default shell in the script directory', async () => {
  const state = { ...ViewletTerminal2.create(20, '/workspace/app'), command: 'npm', args: ['run', 'dev'], columns: 100, rows: 30, keepOpen: true }
  getViewletInstance.mockImplementation(() => ({ state: { ...state, disposed: false }, status: 'loaded' }))
  await ViewletTerminal2.handleExit(state, { exitCode: 1 })
  const output = new TextDecoder().decode(rendererProcessInvoke.mock.calls[0][3] as Uint8Array)
  expect(output).toBe('\r\nThe terminal process (npm) exited with code 1.\r\n')
  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.create', 20, '/workspace/app', 'bash', ['-i'], { backend: 'mock' })
  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.resize', 20, 100, 30)
  expect(setViewletState).toHaveBeenCalledWith(
    20,
    expect.objectContaining({ command: 'bash', args: ['-i'], cwd: '/workspace/app', keepOpen: false, columns: 100, rows: 30 }),
  )
  expect(commandExecute).not.toHaveBeenCalledWith('Terminals.handleTerminalExit', 20)
})

test('a successful script also starts the shell in the same tab', async () => {
  const state = { ...ViewletTerminal2.create(21, '/workspace/app'), command: 'npm', keepOpen: true }
  await ViewletTerminal2.handleExit(state, { exitCode: 0 })
  expect(terminalWorkerInvoke).toHaveBeenCalledWith('Terminal.create', 21, '/workspace/app', 'bash', ['-i'], { backend: 'mock' })
  expect(setViewletState).toHaveBeenCalledWith(21, expect.objectContaining({ keepOpen: false, command: 'bash' }))
})

test('a shell is not started for a terminal disposed while the script exited', async () => {
  getViewletInstance.mockReturnValueOnce(undefined as never)
  const state = { ...ViewletTerminal2.create(22, '/workspace/app'), command: 'npm', keepOpen: true }
  await ViewletTerminal2.handleExit(state, { exitCode: 1 })
  expect(terminalWorkerInvoke).not.toHaveBeenCalled()
  expect(setViewletState).not.toHaveBeenCalled()
})

test('a shell that cannot start keeps the failure visible without a retry prompt for the script', async () => {
  terminalWorkerInvoke.mockRejectedValueOnce(new Error('spawn failed'))
  const state = { ...ViewletTerminal2.create(23, '/workspace/app'), command: 'npm', keepOpen: true }
  await ViewletTerminal2.handleExit(state, { exitCode: 1 })
  const output = rendererProcessInvoke.mock.calls.map((call) => new TextDecoder().decode(call[3] as Uint8Array)).join('')
  expect(output).toContain('Failed to start a shell: spawn failed')
  expect(setViewletState).not.toHaveBeenCalled()
})
