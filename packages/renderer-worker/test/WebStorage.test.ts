import { beforeEach, expect, jest, test } from '@jest/globals'
import * as WebStorageType from '../src/parts/WebStorageType/WebStorageType.js'

beforeEach(() => {
  jest.resetAllMocks()
  WebStorageWrites.reset()
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

const WebStorage = await import('../src/parts/WebStorage/WebStorage.js')
const WebStorageWrites = await import('../src/parts/WebStorageWrites/WebStorageWrites.js')
const RendererProcess = await import('../src/parts/RendererProcess/RendererProcess.js')

test('getJson - localStorage - number', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {
    return '42'
  })
  expect(await WebStorage.getJson(WebStorageType.LocalStorage, 'item-1')).toBe(42)
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('WebStorage.getItem', 1, 'item-1')
})

test('getJson - localStorage - object', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {
    return '{}'
  })
  expect(await WebStorage.getJson(WebStorageType.LocalStorage, 'item-1')).toEqual({})
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('WebStorage.getItem', 1, 'item-1')
})

test('getJson - localStorage - invalid json', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {
    return '{'
  })
  expect(await WebStorage.getJson(WebStorageType.LocalStorage, 'item-1')).toBeUndefined()
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('WebStorage.getItem', 1, 'item-1')
})

test('setJson - localStorage', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  await WebStorage.setJson(WebStorageType.LocalStorage, 'item-1', 43)
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(2)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('WebStorage.observeChanges')
  expect(RendererProcess.invoke).toHaveBeenCalledWith('WebStorage.setItem', 1, 'item-1', '43')
})

test('setJson - localStorage - storage limit exceeded', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {
    throw new Error("Error: Failed to execute 'setItem' on 'Storage': Setting the value of 'item-1' exceeded the quota.")
  })
  await expect(WebStorage.setJson(WebStorageType.LocalStorage, 'item-1', 43)).rejects.toThrow(
    new Error("Error: Failed to execute 'setItem' on 'Storage': Setting the value of 'item-1' exceeded the quota."),
  )
})

test('clear - localStorage', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  await WebStorage.clear(WebStorageType.LocalStorage)
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('WebStorage.clear', 1)
})

test('getJsonItems - missing item and invalid json', async () => {
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => ['{"a":1}', undefined, '{', ''])
  expect(await WebStorage.getJsonItems(WebStorageType.LocalStorage, ['a', 'b', 'c', 'd'])).toEqual([{ a: 1 }, undefined, undefined, undefined])
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('WebStorage.getItems', 1, ['a', 'b', 'c', 'd'])
})
