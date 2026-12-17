import { beforeEach, expect, jest, test } from '@jest/globals'

const executeViewletCommand = jest.fn(async (..._args: unknown[]) => {})
jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({ executeViewletCommand }))

const Adapter = await import('../src/parts/SimpleBrowserWorkerViewletAdapter/SimpleBrowserWorkerViewletAdapter.js')

const createWorker = () => ({
  invoke: jest.fn(async (method: string, ..._args: unknown[]): Promise<unknown> => (method === 'SimpleBrowser.getMenuIds' ? [32, 33] : [])),
})

const createModule = (worker: ReturnType<typeof createWorker>, dispose = jest.fn(async (_state: unknown) => {})) => {
  const wrapCommand = (command: string) => async (state: unknown) => ({ command, state })
  return Adapter.extendModule({ dispose }, { worker, wrapCommand })
}

beforeEach(() => {
  jest.clearAllMocks()
})

test('tracks visibility and forwards show and hide to the worker', async () => {
  const worker = createWorker()
  const module = createModule(worker)
  const state = { uid: 3 }
  await module.show(state)
  expect(module.isVisible(state)).toBe(true)
  await module.hide(state)
  expect(module.isVisible(state)).toBe(false)
  expect(worker.invoke).toHaveBeenNthCalledWith(1, 'SimpleBrowser.show', 3)
  expect(worker.invoke).toHaveBeenNthCalledWith(2, 'SimpleBrowser.hide', 3)
})

test('forwards render effects to the worker', async () => {
  const worker = createWorker()
  const module = createModule(worker)
  await module.afterRender({ uid: 4 }, { uid: 4 })
  await module.resizeEffect({ uid: 4 })
  expect(worker.invoke).toHaveBeenCalledWith('SimpleBrowser.afterRender', 4)
  expect(worker.invoke).toHaveBeenCalledWith('SimpleBrowser.resizeEffect', 4)
})

test('passes the menu id when requesting menu entries', async () => {
  const worker = createWorker()
  const module = createModule(worker)
  const menus = await module.getMenus()
  expect(menus.map((menu: { id: number }) => menu.id)).toEqual([32, 33])
  await menus[0].getMenuEntries(5, 1)
  expect(worker.invoke).toHaveBeenLastCalledWith('SimpleBrowser.getMenuEntries', 32, 5, 1)
})

test('returns no menus when the worker fails', async () => {
  const worker = {
    invoke: jest.fn(async () => {
      throw new Error('failed')
    }),
  }
  const module = Adapter.extendModule({}, { worker, wrapCommand: () => async () => {} })
  await expect(module.getMenus()).resolves.toEqual([])
})

test('forwards a child title once although the state and rendered state are both updated', async () => {
  const module = createModule(createWorker())
  const state = { uid: 6 }
  expect(module.setChildTitle(state, 9, 'Preview')).toBe(state)
  expect(module.setChildTitle({ rendered: true, uid: 6 }, 9, 'Preview')).toEqual({ rendered: true, uid: 6 })
  await Promise.resolve()
  expect(executeViewletCommand).toHaveBeenCalledTimes(1)
  expect(executeViewletCommand).toHaveBeenCalledWith(6, 'setChildTitle', 9, 'Preview')
})

test('queues finishLoadContent synchronously when loading content later', async () => {
  const Commands: Record<string, (state: { readonly uid: number }) => Promise<unknown>> = {}
  Adapter.extendCommands(Commands)
  const promise = Commands.loadContentLater({ uid: 6 })
  expect(executeViewletCommand).toHaveBeenCalledWith(6, 'finishLoadContent')
  await promise
})

test('routes native browser view events to worker commands', async () => {
  const module = createModule(createWorker())
  await expect(module.Events['browser-view-did-navigate']({ uid: 1 })).resolves.toEqual({ command: 'handleDidNavigate', state: { uid: 1 } })
  expect(Object.keys(module.Events)).toContain('browser-view-window-open')
})

test('renders the mirrored title', () => {
  const module = createModule(createWorker())
  expect(module.renderTitle.isEqual({ title: 'a' }, { title: 'a' })).toBe(true)
  expect(module.renderTitle.isEqual({ title: 'a' }, { title: 'b' })).toBe(false)
  expect(module.renderTitle.apply({ title: 'a' }, { title: 'b' })).toBe('b')
})

test('disposes the worker state and forgets visibility', async () => {
  const worker = createWorker()
  const dispose = jest.fn(async (_state: unknown) => {})
  const module = createModule(worker, dispose)
  await module.show({ uid: 7 })
  await module.dispose({ uid: 7 })
  expect(dispose).toHaveBeenCalledWith({ uid: 7 })
  expect(module.isVisible({ uid: 7 })).toBe(false)
})

test('returns values of getter commands without rendering', async () => {
  const worker = createWorker()
  worker.invoke.mockResolvedValueOnce('<html></html>')
  const defaultWrapCommand = jest.fn()
  const getDomTree = Adapter.wrapCommand('getDomTree', defaultWrapCommand, { worker })
  expect(getDomTree.returnValue).toBe(true)
  await expect(getDomTree({ uid: 8 }, 1)).resolves.toBe('<html></html>')
  expect(worker.invoke).toHaveBeenCalledWith('SimpleBrowser.getDomTree', 8, 1)
  Adapter.wrapCommand('reload', defaultWrapCommand, { worker })
  expect(defaultWrapCommand).toHaveBeenCalledWith('reload')
})
