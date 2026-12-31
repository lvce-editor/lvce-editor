import { beforeEach, expect, jest, test } from '@jest/globals'
import * as PlatformType from '../src/parts/PlatformType/PlatformType.js'

const firstLocation = Promise.withResolvers<void>()
const setPathName = jest.fn(async (_pathName: string) => {})

jest.unstable_mockModule('../src/parts/FileSystem/FileSystem.js', () => ({
  exists: jest.fn(async () => true),
}))
jest.unstable_mockModule('../src/parts/Location/Location.js', () => ({ setPathName }))
jest.unstable_mockModule('../src/parts/Platform/Platform.js', () => ({
  getPlatform: () => PlatformType.Remote,
  platform: PlatformType.Remote,
}))
jest.unstable_mockModule('../src/parts/WindowTitle/WindowTitle.js', () => ({
  set: jest.fn(async () => {}),
}))

const GlobalEventBus = await import('../src/parts/GlobalEventBus/GlobalEventBus.js')
const Workspace = await import('../src/parts/Workspace/Workspace.js')

beforeEach(() => {
  GlobalEventBus.state.listenerMap = Object.create(null)
  Workspace.state.workspacePath = '/old'
  Workspace.state.workspaceUri = '/old'
})

test('an outdated workspace change is not announced after a newer one', async () => {
  const listener = jest.fn()
  GlobalEventBus.addListener('workspace.change', listener)
  const locationRequested = Promise.withResolvers<void>()
  setPathName.mockImplementationOnce(() => {
    locationRequested.resolve()
    return firstLocation.promise
  })

  const first = Workspace.setPath('/first')
  await locationRequested.promise
  await Workspace.setPath('/second')
  firstLocation.resolve()
  await first

  expect(listener.mock.calls).toEqual([['/second']])
})

test('a slow listener does not hold up the other listeners', async () => {
  const slow = Promise.withResolvers<void>()
  const notified = Promise.withResolvers<string>()
  GlobalEventBus.addListener('workspace.change', () => slow.promise)
  GlobalEventBus.addListener('workspace.change', notified.resolve)

  const change = Workspace.setPath('/new')
  expect(await notified.promise).toBe('/new')
  slow.resolve()
  await change
})

test('views do not start while an abandoned change still disposes the extension runtimes', async () => {
  const events: string[] = []
  const disposing = Promise.withResolvers<void>()
  const disposed = Promise.withResolvers<void>()
  GlobalEventBus.addListener('workspace.beforeChange', async () => {
    disposing.resolve()
    await disposed.promise
    events.push('disposed')
  })
  GlobalEventBus.addListener('workspace.change', (path: string) => {
    events.push(`change ${path}`)
  })

  const abandoned = Workspace.setPath('/new')
  await disposing.promise
  // The workspace has not changed yet, so switching back disposes nothing itself.
  const last = Workspace.setPath('/old')
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(events).toEqual([])
  disposed.resolve()
  await Promise.all([abandoned, last])

  expect(events).toEqual(['disposed', 'change /old'])
})

test('an outdated change finishes when a view never handles it', async () => {
  const started = Promise.withResolvers<void>()
  GlobalEventBus.addListener('workspace.change', async (path: string) => {
    if (path === '/first') {
      started.resolve()
      await new Promise(() => {})
    }
  })

  const first = Workspace.setUri('file:///first')
  await started.promise
  expect(await Workspace.setUri('file:///second')).toBe(true)
  expect(await first).toBe(false)
})
