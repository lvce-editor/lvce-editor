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
