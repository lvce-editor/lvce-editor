import { beforeEach, expect, jest, test } from '@jest/globals'
import * as GlobalEventBus from '../src/parts/GlobalEventBus/GlobalEventBus.js'

beforeEach(() => {
  GlobalEventBus.state.listenerMap = Object.create(null)
})

test('emitEvent - no listener', () => {
  GlobalEventBus.emitEvent('test.event', { x: 42 })
})

// TODO add more async tests and async error handling tests

test('emitEvent - single listener', async () => {
  const listener = jest.fn()
  GlobalEventBus.addListener('test.event', listener)
  await GlobalEventBus.emitEvent('test.event', { x: 42 })
  expect(listener).toHaveBeenCalledTimes(1)
  expect(listener).toHaveBeenCalledWith({ x: 42 })
})

test('emitEvent - multiple listeners', async () => {
  const listener1 = jest.fn()
  const listener2 = jest.fn()
  GlobalEventBus.addListener('test.event', listener1)
  GlobalEventBus.addListener('test.event', listener2)
  await GlobalEventBus.emitEvent('test.event', { x: 42 })
  expect(listener1).toHaveBeenCalledTimes(1)
  expect(listener1).toHaveBeenCalledWith({ x: 42 })
  expect(listener2).toHaveBeenCalledTimes(1)
  expect(listener2).toHaveBeenCalledWith({ x: 42 })
})

test('emitEvent - listener throws error', async () => {
  const listener = jest.fn(() => {
    throw new Error('x is not a function')
  })
  GlobalEventBus.addListener('test.event', listener)
  await expect(GlobalEventBus.emitEvent('test.event', { x: 42 })).rejects.toThrow(new Error('x is not a function'))
})

test('emitEvent - waits for each listener before starting the next one', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  const second = jest.fn()
  GlobalEventBus.addListener('test.event', () => promise)
  GlobalEventBus.addListener('test.event', second)
  const emitted = GlobalEventBus.emitEvent('test.event')
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(second).not.toHaveBeenCalled()
  resolve()
  await emitted
  expect(second).toHaveBeenCalledTimes(1)
})

test('emitEventInParallel - no listener', async () => {
  await expect(GlobalEventBus.emitEventInParallel('test.event')).resolves.toBeUndefined()
})

test('emitEventInParallel - starts all listeners in order and waits for all of them', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  const events: string[] = []
  GlobalEventBus.addListener('test.event', () => {
    events.push('second')
  })
  GlobalEventBus.addListener(
    'test.event',
    async (value: number) => {
      events.push(`first ${value}`)
      await promise
      events.push('first finished')
    },
    { prepend: true },
  )
  const emitted = GlobalEventBus.emitEventInParallel('test.event', 42)
  expect(events).toEqual(['first 42', 'second'])
  resolve()
  await emitted
  expect(events).toEqual(['first 42', 'second', 'first finished'])
})

test('emitEventInParallel - failing listeners do not stop the others', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  const finished = jest.fn()
  GlobalEventBus.addListener('test.event', () => {
    throw new Error('first')
  })
  GlobalEventBus.addListener('test.event', async () => {
    throw new Error('second')
  })
  GlobalEventBus.addListener('test.event', async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    finished()
  })
  await expect(GlobalEventBus.emitEventInParallel('test.event')).rejects.toThrow(new Error('first'))
  expect(finished).toHaveBeenCalledTimes(1)
  expect(consoleError).toHaveBeenCalledTimes(1)
  expect(consoleError).toHaveBeenCalledWith(new Error('second'))
  consoleError.mockRestore()
})

test('removeListener', async () => {
  const listener = jest.fn()
  GlobalEventBus.addListener('test.event', listener)
  GlobalEventBus.removeListener('test.event', listener)
  await GlobalEventBus.emitEvent('test.event', { x: 42 })
  expect(listener).not.toHaveBeenCalled()
  expect(GlobalEventBus.state).toEqual({
    listenerMap: {},
  })
})
