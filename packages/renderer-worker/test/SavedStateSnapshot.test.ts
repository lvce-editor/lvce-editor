import { beforeEach, expect, jest, test } from '@jest/globals'

const storage = Object.create(null)

const invoke = jest.fn(async (method: string, _storageType?: number, ...args: any[]): Promise<any> => {
  switch (method) {
    case 'WebStorage.getItem':
      return storage[args[0]]
    case 'WebStorage.getItems':
      return args[0].map((key: string) => storage[key])
    case 'WebStorage.setItem':
      storage[args[0]] = args[1]
      return undefined
    default:
      return undefined
  }
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke }))

const SavedStateSnapshot = await import('../src/parts/SavedStateSnapshot/SavedStateSnapshot.js')
const WebStorage = await import('../src/parts/WebStorage/WebStorage.js')
const WebStorageWrites = await import('../src/parts/WebStorageWrites/WebStorageWrites.js')

const keys = ['main', 'explorer', 'statusBar']
let id = 0

const getReads = () => invoke.mock.calls.filter(([method]) => method.startsWith('WebStorage.get'))

beforeEach(() => {
  id++
  storage.main = '1'
  storage.explorer = '2'
  delete storage.statusBar
  invoke.mockClear()
})

test('all views of a workspace change share one read', async () => {
  expect(await SavedStateSnapshot.getJson(id, 'main', keys)).toBe(1)
  expect(await SavedStateSnapshot.getJson(id, 'explorer', keys)).toBe(2)
  expect(await SavedStateSnapshot.getJson(id, 'statusBar', keys)).toBeUndefined()
  expect(getReads()).toEqual([['WebStorage.getItems', 1, keys]])
})

test('the next workspace change reads again', async () => {
  await SavedStateSnapshot.getJson(id, 'main', keys)
  storage.main = '3'
  expect(await SavedStateSnapshot.getJson(++id, 'main', keys)).toBe(3)
})

test('a state that was written during the workspace change is read again', async () => {
  await SavedStateSnapshot.getJson(id, 'main', keys)
  await WebStorage.setJson(1, 'explorer', 4)
  expect(await SavedStateSnapshot.getJson(id, 'explorer', keys)).toBe(4)
  expect(getReads()).toHaveLength(2)
})

test('a state that another window changed during the workspace change is read again', async () => {
  await SavedStateSnapshot.getJson(id, 'main', keys)
  storage.explorer = '5'
  WebStorageWrites.handleExternalChange(1, 'explorer')
  expect(await SavedStateSnapshot.getJson(id, 'explorer', keys)).toBe(5)
  storage.main = '6'
  WebStorageWrites.handleExternalChange(1, null)
  expect(await SavedStateSnapshot.getJson(id, 'main', keys)).toBe(6)
})

test('a view that became active during the workspace change is read separately', async () => {
  storage.search = '7'
  await SavedStateSnapshot.getJson(id, 'main', keys)
  expect(await SavedStateSnapshot.getJson(id, 'search', keys)).toBe(7)
})
