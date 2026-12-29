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
  await GlobalEventBus.emitEvent('workspace.change', '/new')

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

  const first = GlobalEventBus.emitEvent('workspace.change', '/first')
  await GlobalEventBus.emitEvent('workspace.change', '/second')
  firstFinished.resolve()
  await first

  expect(instances.Terminals.state.path).toBe('/second')
  expect(instances.Terminals.renderedState.path).toBe('/second')
})
