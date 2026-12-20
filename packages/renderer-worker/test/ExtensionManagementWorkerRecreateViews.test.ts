import { beforeEach, expect, jest, test } from '@jest/globals'

const calls: string[] = []
const invoke = jest.fn(async (method: string) => {
  calls.push(method)
})
const execute = jest.fn(async (command: string) => {
  calls.push(command)
})

jest.unstable_mockModule('../src/parts/GetOrCreateWorker/GetOrCreateWorker.js', () => ({
  getOrCreateWorker: jest.fn(() => ({
    dispose: jest.fn(),
    invoke,
    invokeAndTransfer: jest.fn(),
    isCreated: () => false,
    restart: jest.fn(),
  })),
}))

jest.unstable_mockModule('../src/parts/Command/Command.js', () => ({ execute }))

jest.unstable_mockModule('../src/parts/FileSystem/FileSystem.js', () => ({
  exists: jest.fn(async () => true),
}))

jest.unstable_mockModule('../src/parts/WindowTitle/WindowTitle.js', () => ({
  set: jest.fn(async () => {}),
}))

const ExtensionManagementWorker = await import('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js')
const GlobalEventBus = await import('../src/parts/GlobalEventBus/GlobalEventBus.js')
const ViewletStates = await import('../src/parts/ViewletStates/ViewletStates.js')
const Workspace = await import('../src/parts/Workspace/Workspace.js')

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

beforeEach(() => {
  calls.length = 0
  invoke.mockClear()
  execute.mockReset()
  execute.mockImplementation(async (command: string) => {
    calls.push(command)
  })
  ViewletStates.reset()
  GlobalEventBus.state.listenerMap = Object.create(null)
  Workspace.state.pathSeparator = '/'
  Workspace.state.workspacePath = '/old-workspace'
  Workspace.state.workspaceUri = '/old-workspace'
})

test('recreates extension views after the workspace changed', async () => {
  ViewletStates.set('Layout', { factory: {}, renderedState: { uid: 1 }, state: { uid: 1 } })
  ExtensionManagementWorker.hydrate()

  await Workspace.setPath('/new-workspace')
  await flush()

  expect(calls).toEqual(['Extensions.disposeAllRuntimes', 'Layout.handleExtensionRuntimesDisposed'])
})

test('does not recreate extension views before the layout exists', async () => {
  ExtensionManagementWorker.hydrate()

  await Workspace.setPath('/new-workspace')
  await flush()

  expect(execute).not.toHaveBeenCalled()
})

test('a failed recreation does not fail the workspace change', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  execute.mockImplementation(async () => {
    throw new Error('layout failed')
  })
  ViewletStates.set('Layout', { factory: {}, renderedState: { uid: 1 }, state: { uid: 1 } })
  ExtensionManagementWorker.hydrate()

  await expect(Workspace.setPath('/new-workspace')).resolves.toBeUndefined()
  await flush()

  expect(warn).toHaveBeenCalledWith('[renderer-worker] Failed to recreate extension views after the workspace changed: Error: layout failed')
  warn.mockRestore()
})
