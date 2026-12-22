import { beforeEach, expect, jest, test } from '@jest/globals'

const storage = Object.create(null)
const messages: any[] = []
let failing = ''

const invoke = jest.fn(async (method: string, _storageType?: number, ...args: any[]) => {
  messages.push([method, ...args])
  await Promise.resolve()
  if (method === failing) {
    throw new Error('failed')
  }
  switch (method) {
    case 'WebStorage.clear':
      for (const key of Object.keys(storage)) {
        delete storage[key]
      }
      break
    case 'WebStorage.getItem':
      return storage[args[0]]
    case 'WebStorage.setItem':
      storage[args[0]] = args[1]
      break
    case 'WebStorage.setJsonObjects':
      Object.assign(storage, args[0])
      break
  }
  return undefined
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke }))

const RendererConnection = await import('../src/parts/RendererConnection/RendererConnection.js')
const WebStorage = await import('../src/parts/WebStorage/WebStorage.js')
const WebStorageWrites = await import('../src/parts/WebStorageWrites/WebStorageWrites.js')

const getWrites = () => messages.filter(([method]) => method === 'WebStorage.setItem' || method === 'WebStorage.setJsonObjects')

beforeEach(() => {
  for (const key of Object.keys(storage)) {
    delete storage[key]
  }
  messages.length = 0
  failing = ''
  WebStorageWrites.reset()
})

test('an unchanged value is written once', async () => {
  await WebStorage.setJson(1, 'a', { x: 1 })
  await WebStorage.setJson(1, 'a', { x: 1 })
  expect(messages).toEqual([['WebStorage.observeChanges'], ['WebStorage.setItem', 'a', '{"x":1}']])
})

test('several items are written with one message that contains only changed items', async () => {
  await WebStorage.setJsonObjects(1, { a: 1, b: 1, c: 1 })
  await WebStorage.setJsonObjects(1, { a: 1, b: 2, c: 2 })
  expect(getWrites()).toEqual([
    ['WebStorage.setJsonObjects', { a: '1', b: '1', c: '1' }],
    ['WebStorage.setJsonObjects', { b: '2', c: '2' }],
  ])
  expect(storage).toEqual({ a: '1', b: '2', c: '2' })
})

test('storage types are independent', async () => {
  await WebStorage.setText(1, 'a', 'x')
  await WebStorage.setText(2, 'a', 'x')
  expect(getWrites()).toHaveLength(2)
})

test('the last of several concurrent writes wins', async () => {
  await Promise.all([WebStorage.setText(1, 'a', '1'), WebStorage.setText(1, 'a', '2'), WebStorage.setText(1, 'a', '1')])
  expect(getWrites()).toHaveLength(3)
  expect(storage).toEqual({ a: '1' })
})

test('a write is sent immediately and visible to a following read', async () => {
  const write = WebStorage.setText(1, 'a', '1')
  expect(getWrites()).toHaveLength(1)
  expect(await WebStorage.getText(1, 'a')).toBe('1')
  await write
})

test('a value is written again after another window changed the same key', async () => {
  await WebStorage.setText(1, 'a', '1')
  await WebStorage.setText(1, 'b', '1')
  storage.a = 'other window'
  WebStorageWrites.handleExternalChange(1, 'a')
  await WebStorage.setText(1, 'a', '1')
  await WebStorage.setText(1, 'b', '1')
  expect(storage).toEqual({ a: '1', b: '1' })
  expect(getWrites()).toHaveLength(3)
})

test('values are written again after another window cleared the storage', async () => {
  await WebStorage.setText(1, 'a', '1')
  delete storage.a
  WebStorageWrites.handleExternalChange(1, null)
  await WebStorage.setText(1, 'a', '1')
  expect(storage).toEqual({ a: '1' })
})

test('values are written again after clear', async () => {
  await WebStorage.setText(1, 'a', '1')
  await WebStorage.clear(1)
  await WebStorage.setText(1, 'a', '1')
  expect(storage).toEqual({ a: '1' })
})

test('a failed write rejects every waiting caller and is sent again', async () => {
  failing = 'WebStorage.setItem'
  const results = await Promise.allSettled([WebStorage.setText(1, 'a', '1'), WebStorage.setText(1, 'a', '1')])
  expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected'])
  expect(getWrites()).toHaveLength(1)
  failing = ''
  await WebStorage.setText(1, 'a', '1')
  expect(storage).toEqual({ a: '1' })
})

test('nothing is skipped when changes from other windows are not reported', async () => {
  failing = 'WebStorage.observeChanges'
  await WebStorage.setText(1, 'a', '1')
  await WebStorage.setText(1, 'a', '1')
  await WebStorage.setText(1, 'a', '1')
  expect(getWrites()).toHaveLength(3)
})

test('values are written and changes observed again after the connection was replaced', async () => {
  await WebStorage.setText(1, 'a', '1')
  RendererConnection.handleReplaced()
  await WebStorage.setText(1, 'a', '1')
  expect(messages.map(([method]) => method)).toEqual([
    'WebStorage.observeChanges',
    'WebStorage.setItem',
    'WebStorage.observeChanges',
    'WebStorage.setItem',
  ])
})
