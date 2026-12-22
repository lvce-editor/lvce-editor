import { beforeEach, expect, jest, test } from '@jest/globals'

const invoke = jest.fn(async (..._args: any[]) => {})
const error = jest.fn()

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke }))
jest.unstable_mockModule('../src/parts/Logger/Logger.js', () => ({ error, warn: jest.fn() }))

const KeyBindingsState = await import('../src/parts/KeyBindingsState/KeyBindingsState.js')
const RendererConnection = await import('../src/parts/RendererConnection/RendererConnection.js')

beforeEach(() => {
  invoke.mockReset()
  invoke.mockResolvedValue(undefined)
  error.mockClear()
  KeyBindingsState.state.keyBindingSets = Object.create(null)
  KeyBindingsState.state.keyBindingIdentifiers = new Uint32Array()
})

test('unchanged identifiers are sent once', () => {
  KeyBindingsState.setKeyBindings('a', [{ key: 1 }])
  KeyBindingsState.update()
  KeyBindingsState.setKeyBindings('a', [{ key: 1 }])
  expect(invoke).toHaveBeenCalledTimes(1)
  expect(invoke).toHaveBeenCalledWith('KeyBindings.setIdentifiers', new Uint32Array([1]))
})

test('identifiers are sent again after the connection was replaced', () => {
  KeyBindingsState.setKeyBindings('a', [{ key: 1 }])
  invoke.mockClear()
  RendererConnection.handleReplaced()
  expect(invoke).toHaveBeenCalledTimes(1)
  expect(invoke).toHaveBeenCalledWith('KeyBindings.setIdentifiers', new Uint32Array([1]))
  KeyBindingsState.update()
  expect(invoke).toHaveBeenCalledTimes(1)
})

test('nothing is sent for the first connection', () => {
  RendererConnection.handleReplaced()
  expect(invoke).not.toHaveBeenCalled()
})

test('identifiers are sent again after sending failed', async () => {
  invoke.mockRejectedValueOnce(new Error('oops'))
  KeyBindingsState.setKeyBindings('a', [{ key: 1 }])
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(error).toHaveBeenCalledWith('Failed to update key bindings: Error: oops')
  KeyBindingsState.update()
  expect(invoke).toHaveBeenCalledTimes(2)
})
