import { beforeEach, expect, jest, test } from '@jest/globals'

const storage: Record<string, string> = {
  'viewlet:/new:Explorer': '"explorer-new"',
  'viewlet:/new:Main': '"main-new"',
  'viewlet:/old:TitleBar': '"title-bar-old"',
}

const invoke = jest.fn(async (method: string, _storageType?: any, keys?: any): Promise<any> => {
  return method === 'WebStorage.getItems' ? keys.map((key: string) => storage[key]) : undefined
})

const instances: Record<string, any> = Object.create(null)

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke }))
jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => ({
  getInstance: (id: string) => instances[id],
}))

const GlobalEventBus = await import('../src/parts/GlobalEventBus/GlobalEventBus.js')
const ViewletManager = await import('../src/parts/ViewletManager/ViewletManager.js')
const Workspace = await import('../src/parts/Workspace/Workspace.js')

const received: any[] = []

const register = async (name: string, options = {}) => {
  const module = {
    Commands: {
      handleWorkspaceChange: async (state: any, _path: string, savedState: any) => {
        received.push([name, savedState])
        return state
      },
    },
    hasFunctionalEvents: true,
    hasFunctionalRender: true,
    name,
    backgroundLoadContent: async () => ({}),
    create: () => ({}),
    render: [],
    ...options,
  }
  await ViewletManager.backgroundLoad({ getModule: async () => module, height: 0, id: name, props: {}, width: 0, x: 0, y: 0 })
  instances[name] = { factory: module, renderedState: {}, state: { uid: 1 } }
}

beforeEach(() => {
  received.length = 0
  for (const name of Object.keys(instances)) {
    delete instances[name]
  }
  GlobalEventBus.state.listenerMap = Object.create(null)
  Workspace.state.workspacePath = '/old'
  Workspace.state.workspaceUri = '/old'
  invoke.mockClear()
})

test('views read their state for the new workspace with one message', async () => {
  await register('Explorer')
  await register('TitleBar', { workspaceChangeEvent: 'workspace.titleChange' })
  await register('StatusBar')
  await register('Main', { workspaceChangeEventPrepend: true })
  await register('Hidden')
  delete instances.Hidden
  Workspace.state.workspaceUri = '/old'
  await GlobalEventBus.emitEvent('workspace.titleChange', '/new')
  Workspace.state.workspaceUri = '/new'
  await GlobalEventBus.emitEventInParallel('workspace.change', '/new')

  expect(received).toEqual([
    ['TitleBar', undefined],
    ['Main', 'main-new'],
    ['Explorer', 'explorer-new'],
    ['StatusBar', undefined],
  ])
  const reads = invoke.mock.calls.filter(([method]) => method.startsWith('WebStorage.'))
  expect(reads).toEqual([['WebStorage.getItems', 1, ['viewlet:/new:Explorer', 'viewlet:/new:StatusBar', 'viewlet:/new:Main']]])
})

test('an outdated workspace change does not replace the state committed by a later one', async () => {
  const firstFinished = Promise.withResolvers<void>()
  await register('Terminals', {
    Commands: {
      handleWorkspaceChange: async (state: any, path: string) => {
        const newState = { ...state, path }
        instances.Terminals.state = newState
        if (path === '/first') {
          await firstFinished.promise
        }
        return newState
      },
    },
    commitsWorkspaceChange: true,
  })

  const first = GlobalEventBus.emitEventInParallel('workspace.change', '/first')
  await GlobalEventBus.emitEventInParallel('workspace.change', '/second')
  firstFinished.resolve()
  await first

  expect(instances.Terminals.state.path).toBe('/second')
  expect(instances.Terminals.renderedState.path).toBe('/second')
})

// Modules are only registered once, so each test uses its own names.
const waitForPendingWork = () => new Promise((resolve) => setTimeout(resolve, 0))

test('views handle a workspace change at the same time, starting with Main', async () => {
  const finished = Promise.withResolvers<void>()
  const started: string[] = []
  const createOptions = (name: string) => ({
    Commands: {
      handleWorkspaceChange: async (state: any, path: string) => {
        started.push(name)
        await finished.promise
        return { ...state, path }
      },
    },
  })
  await register('ParallelExplorer', createOptions('ParallelExplorer'))
  await register('ParallelMain', { ...createOptions('ParallelMain'), workspaceChangeEventPrepend: true })
  await register('ParallelStatusBar', createOptions('ParallelStatusBar'))

  const change = GlobalEventBus.emitEventInParallel('workspace.change', '/new')
  await waitForPendingWork()
  expect(started).toEqual(['ParallelMain', 'ParallelExplorer', 'ParallelStatusBar'])
  finished.resolve()
  await change
  expect(Object.values(instances).map((instance) => instance.state.path)).toEqual(['/new', '/new', '/new'])
})

test('a failing view does not prevent the other views from handling a workspace change', async () => {
  await register('FailingMain', {
    Commands: {
      handleWorkspaceChange: async () => {
        throw new Error('cannot load')
      },
    },
    workspaceChangeEventPrepend: true,
  })
  await register('FailingExplorer', {
    Commands: {
      handleWorkspaceChange: async (state: any, path: string) => {
        await waitForPendingWork()
        return { ...state, path }
      },
    },
  })

  await expect(GlobalEventBus.emitEventInParallel('workspace.change', '/new')).rejects.toThrow(new Error('cannot load'))
  expect(instances.FailingExplorer.state.path).toBe('/new')
  expect(instances.FailingExplorer.renderedState.path).toBe('/new')
  expect(instances.FailingMain.state).toEqual({ uid: 1 })
})

const registerSlowFirstChange = async (name: string, createOptions: (handler: any) => any) => {
  const firstFinished = Promise.withResolvers<void>()
  const paths: string[] = []
  await register(
    name,
    createOptions(async (state: any, path: string) => {
      paths.push(path)
      if (path === '/first') {
        await firstFinished.promise
      }
      return { ...state, path }
    }),
  )
  return { finishFirst: firstFinished.resolve, paths }
}

test.each([
  ['command', (handler: any) => ({ Commands: { handleWorkspaceChange: handler } })],
  ['event', (handler: any) => ({ Commands: {}, Events: { 'workspace.change': handler } })],
])('a view shows the latest workspace when an older change finishes last - %s', async (type, createOptions) => {
  const name = `Slow ${type}`
  const { finishFirst, paths } = await registerSlowFirstChange(name, createOptions)

  const first = GlobalEventBus.emitEventInParallel('workspace.change', '/first')
  await GlobalEventBus.emitEventInParallel('workspace.change', '/second')
  expect(instances[name].state.path).toBe('/second')
  finishFirst()
  await first

  expect(paths).toEqual(['/first', '/second', '/second'])
  expect(instances[name].state.path).toBe('/second')
  expect(instances[name].renderedState.path).toBe('/second')
})

test('an update from another view during a workspace change is kept', async () => {
  await register('Panel', {
    Commands: {
      handleWorkspaceChange: async (state: any, path: string) => {
        await waitForPendingWork()
        return { ...state, path }
      },
    },
  })
  await register('Problems', {
    Commands: {
      handleWorkspaceChange: async (state: any) => {
        instances.Panel.state = { ...instances.Panel.state, badgeCount: 3 }
        return state
      },
    },
  })

  await GlobalEventBus.emitEventInParallel('workspace.change', '/new')

  expect(instances.Panel.state).toEqual({ badgeCount: 3, path: '/new', uid: 1 })
})
