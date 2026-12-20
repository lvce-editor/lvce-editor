import { beforeEach, expect, jest, test } from '@jest/globals'

const calls: unknown[] = []
const invoke = jest.fn(async (method: string) => {
  calls.push([method])
})
const execute = jest.fn(async (...args: readonly unknown[]) => {
  calls.push(args)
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

const createInstance = (uid: number, moduleId: string) => {
  const state = { uid }
  return { factory: {}, moduleId, renderedState: state, state }
}

beforeEach(() => {
  calls.length = 0
  invoke.mockClear()
  execute.mockReset()
  execute.mockImplementation(async (...args: readonly unknown[]) => {
    calls.push(args)
  })
  ViewletStates.reset()
  GlobalEventBus.state.listenerMap = Object.create(null)
  Workspace.state.pathSeparator = '/'
  Workspace.state.workspacePath = '/old-workspace'
  Workspace.state.workspaceUri = '/old-workspace'
})

test('recreates each extension view once after the workspace changed', async () => {
  const extensionView = createInstance(2, 'ExtensionView')
  ViewletStates.set(2, extensionView)
  ViewletStates.set('ExtensionView', extensionView)
  ViewletStates.set(3, createInstance(3, 'ExtensionView'))
  ViewletStates.set(4, createInstance(4, 'Explorer'))
  ExtensionManagementWorker.hydrate()

  await Workspace.setPath('/new-workspace')
  await flush()

  expect(calls).toEqual([
    ['Extensions.disposeAllRuntimes'],
    ['Viewlet.executeViewletCommand', 2, 'handleExtensionRuntimesDisposed'],
    ['Viewlet.executeViewletCommand', 3, 'handleExtensionRuntimesDisposed'],
  ])
})

test('does nothing when no extension view is open', async () => {
  ViewletStates.set(4, createInstance(4, 'Explorer'))
  ExtensionManagementWorker.hydrate()

  await Workspace.setPath('/new-workspace')
  await flush()

  expect(execute).not.toHaveBeenCalled()
})

test('a failed recreation does not fail the workspace change or other views', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  execute.mockImplementation(async (...args: readonly unknown[]) => {
    calls.push(args)
    if (args[1] === 2) {
      throw new Error('view failed')
    }
  })
  ViewletStates.set(2, createInstance(2, 'ExtensionView'))
  ViewletStates.set(3, createInstance(3, 'ExtensionView'))
  ExtensionManagementWorker.hydrate()

  await expect(Workspace.setPath('/new-workspace')).resolves.toBeUndefined()
  await flush()

  expect(calls).toContainEqual(['Viewlet.executeViewletCommand', 3, 'handleExtensionRuntimesDisposed'])
  expect(warn).toHaveBeenCalledWith('[renderer-worker] Failed to recreate extension view 2 after the workspace changed: Error: view failed')
  warn.mockRestore()
})
