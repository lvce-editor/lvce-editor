import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({
  invoke: jest.fn(),
}))

const RendererProcess = await import('../src/parts/RendererProcess/RendererProcess.js')
const EventListenerSets = await import('../src/parts/EventListenerSets/EventListenerSets.ts')

beforeEach(() => {
  jest.mocked(RendererProcess.invoke).mockReset()
  jest.mocked(RendererProcess.invoke).mockResolvedValue(undefined)
})

test('registers equal event listeners once and refers to them by key', async () => {
  await EventListenerSets.register([{ name: 'handleClick', params: ['equal'] }])
  await EventListenerSets.register([{ name: 'handleClick', params: ['equal'] }])

  expect(RendererProcess.invoke).toHaveBeenCalledTimes(1)
  const [method, key, listeners] = jest.mocked(RendererProcess.invoke).mock.calls[0]
  expect(method).toBe('Viewlet.registerEventListenerSet')
  expect(listeners).toEqual([{ name: 'handleClick', params: ['equal'] }])
  expect(EventListenerSets.getSetCommand(1, [{ name: 'handleClick', params: ['equal'] }], 3)).toEqual(['Viewlet.setEventListenerSet', 1, key, 3])
  expect(EventListenerSets.getSetCommand(2, [{ name: 'handleClick', params: ['equal'] }])).toEqual(['Viewlet.setEventListenerSet', 2, key])
})

test('changed event listeners get a new key', async () => {
  await EventListenerSets.register([{ name: 'handleClick', params: ['before'] }])
  await EventListenerSets.register([{ name: 'handleClick', params: ['after'] }])

  const [before, after] = jest.mocked(RendererProcess.invoke).mock.calls.map(([, key]) => key)
  expect(before).not.toBe(after)
  expect(EventListenerSets.getSetCommand(1, [{ name: 'handleClick', params: ['before'] }])).toEqual(['Viewlet.setEventListenerSet', 1, before])
  expect(EventListenerSets.getSetCommand(1, [{ name: 'handleClick', params: ['after'] }])).toEqual(['Viewlet.setEventListenerSet', 1, after])
})

test('registers event listeners again after a failure', async () => {
  const listeners = [{ name: 'handleClick', params: ['failure'] }]
  jest.mocked(RendererProcess.invoke).mockRejectedValueOnce(new Error('oops'))

  await expect(EventListenerSets.register(listeners)).rejects.toThrow(new Error('oops'))
  await EventListenerSets.register(listeners)

  expect(RendererProcess.invoke).toHaveBeenCalledTimes(2)
  const [, key] = jest.mocked(RendererProcess.invoke).mock.calls[1]
  expect(EventListenerSets.getSetCommand(1, listeners)).toEqual(['Viewlet.setEventListenerSet', 1, key])
})

test('sends unregistered event listeners in full', () => {
  expect(EventListenerSets.getSetCommand(1, [])).toEqual(['Viewlet.registerEventListeners', 1, []])
})
