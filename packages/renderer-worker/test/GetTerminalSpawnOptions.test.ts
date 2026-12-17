import { beforeEach, expect, jest, test } from '@jest/globals'

let platform = 2
jest.unstable_mockModule('../src/parts/Platform/Platform.js', () => ({ getPlatform: () => platform }))
const invoke = jest.fn<(...args: unknown[]) => Promise<unknown>>()
const extensionInvoke = jest.fn(async (..._args: readonly unknown[]): Promise<unknown> => '')
jest.unstable_mockModule('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js', () => ({ invoke: extensionInvoke }))
const executeCommand = jest.fn<(...args: unknown[]) => Promise<unknown>>()
jest.unstable_mockModule('../src/parts/ExtensionHost/ExtensionHostCommands.js', () => ({ executeCommand }))
const workspaceState = { workspaceUri: '' }
jest.unstable_mockModule('../src/parts/SharedProcess/SharedProcess.js', () => ({ invoke }))
jest.unstable_mockModule('../src/parts/WorkspaceState/WorkspaceState.js', () => ({ state: workspaceState }))
const WorkspaceConnection = await import('../src/parts/WorkspaceConnection/WorkspaceConnection.js')
const { getTerminalSpawnOptions } = await import('../src/parts/GetTerminalSpawnOptions/GetTerminalSpawnOptions.js')

beforeEach(() => {
  platform = 2
  WorkspaceConnection.reset()
  workspaceState.workspaceUri = 'codespaces://test/work'
  extensionInvoke.mockReset()
  extensionInvoke.mockResolvedValue('')
  invoke.mockReset()
  executeCommand.mockReset()
})

test('uses the remote shell without a local process connection', async () => {
  WorkspaceConnection.set(workspaceState.workspaceUri, 'codespaces.getWebSocketUrl', '', '', { args: ['-i'], command: 'bash' })
  await expect(getTerminalSpawnOptions()).resolves.toEqual({ args: ['-i'], command: 'bash' })
  expect(invoke).not.toHaveBeenCalled()
})

test('uses local shell discovery after leaving the remote workspace', async () => {
  WorkspaceConnection.set(workspaceState.workspaceUri, 'codespaces.getWebSocketUrl', '', '', { args: ['-i'], command: 'bash' })
  workspaceState.workspaceUri = 'file:///local'
  invoke.mockResolvedValue({ args: [], command: 'powershell.exe' })
  await expect(getTerminalSpawnOptions()).resolves.toEqual({ args: [], command: 'powershell.exe' })
  expect(invoke).toHaveBeenCalledWith('GetTerminalSpawnOptions.getTerminalSpawnOptions')
})

test('keeps local discovery for connections without explicit shell options', async () => {
  WorkspaceConnection.set(workspaceState.workspaceUri, 'remote.getWebSocketUrl')
  invoke.mockResolvedValue({ args: ['-i'], command: 'zsh' })
  await expect(getTerminalSpawnOptions()).resolves.toEqual({ args: ['-i'], command: 'zsh' })
})

test('does not retain or expose mutable shell arguments', async () => {
  const options = { args: ['-i'], command: 'bash' }
  WorkspaceConnection.set(workspaceState.workspaceUri, 'remote.getWebSocketUrl', '', '', options)
  options.args.push('caller mutation')
  const result = await getTerminalSpawnOptions()
  result.args.push('result mutation')
  await expect(getTerminalSpawnOptions()).resolves.toEqual({ args: ['-i'], command: 'bash' })
  WorkspaceConnection.reset()
  expect(WorkspaceConnection.getTerminalSpawnOptions()).toBeUndefined()
})

test.each([{ args: [], command: '' }, { args: [42], command: 'bash' }, { command: 'bash' }, null])(
  'rejects invalid remote shell options: %p',
  (options) => {
    // @ts-expect-error exercise invalid extension input
    expect(() => WorkspaceConnection.set(workspaceState.workspaceUri, 'remote.getWebSocketUrl', '', '', options)).toThrow(
      'Invalid remote terminal spawn options',
    )
  },
)

test('opens devcontainer terminals through the extension instead of discovering a host shell', async () => {
  workspaceState.workspaceUri = 'devcontainers:///abc123'
  const options = { args: ['devcontainer.js', 'exec', 'sh'], command: '/usr/bin/node', cwd: '/host/project' }
  executeCommand.mockResolvedValue(options)
  await expect(getTerminalSpawnOptions()).resolves.toEqual(options)
  expect(executeCommand).toHaveBeenCalledWith('devcontainer.getTerminalSpawnOptions', workspaceState.workspaceUri, '')
  expect(invoke).not.toHaveBeenCalled()
})

test('does not fall back to a host shell when the container is stopped', async () => {
  workspaceState.workspaceUri = 'devcontainers:///abc123'
  executeCommand.mockRejectedValue(new Error('Devcontainer is not running'))
  await expect(getTerminalSpawnOptions()).rejects.toThrow('Devcontainer is not running')
  expect(invoke).not.toHaveBeenCalled()
})

test('passes an Explorer directory to the container terminal resolver', async () => {
  workspaceState.workspaceUri = 'devcontainers:///abc123'
  const cwd = 'devcontainers:///abc123/src'
  await getTerminalSpawnOptions(cwd)
  expect(executeCommand).toHaveBeenCalledWith('devcontainer.getTerminalSpawnOptions', workspaceState.workspaceUri, cwd)
})

test('discovers the remote shell through its transport extension', async () => {
  extensionInvoke.mockResolvedValueOnce('remote-ssh://host/work').mockResolvedValueOnce({ args: ['-l'], command: 'bash' })
  await expect(getTerminalSpawnOptions()).resolves.toEqual({ args: ['-l'], command: 'bash' })
  expect(extensionInvoke).toHaveBeenLastCalledWith('Extensions.executeWorkspaceRequest', 'remote-ssh://host/work', 'terminal-options')
  expect(invoke).not.toHaveBeenCalled()
})

test('static web workspaces do not discover a shell through an absent shared process', async () => {
  platform = 1
  workspaceState.workspaceUri = 'memfs:///threejs'
  await expect(getTerminalSpawnOptions()).resolves.toMatchObject({
    args: [],
    command: '',
    spawnError: expect.stringContaining('Terminals are unavailable'),
  })
  expect(invoke).not.toHaveBeenCalled()
})

test('web workspaces retain terminal options supplied by a remote connection', async () => {
  platform = 1
  WorkspaceConnection.set(workspaceState.workspaceUri, 'codespaces.getWebSocketUrl', '', '', { args: ['-i'], command: 'bash' })
  await expect(getTerminalSpawnOptions()).resolves.toEqual({ args: ['-i'], command: 'bash' })
  expect(invoke).not.toHaveBeenCalled()
})
