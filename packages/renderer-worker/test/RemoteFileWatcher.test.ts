import { afterEach, expect, jest, test } from '@jest/globals'

const getWebSocketUrl = jest.fn(async () => 'wss://remote.example/websocket/shared-process?ticket=temporary')
jest.unstable_mockModule('../src/parts/WorkspaceConnection/WorkspaceConnection.js', () => ({ getWebSocketUrl }))
const invokeAndTransfer = jest.fn<(method: string, uri: string, port: MessagePort) => Promise<void>>(async () => {})
const workspaceUri = 'remote-ssh://simon@host/project'
jest.unstable_mockModule('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js', () => ({ invokeAndTransfer }))
jest.unstable_mockModule('../src/parts/WorkspaceState/WorkspaceState.js', () => ({ state: { workspaceUri } }))

const { watch } = await import('../src/parts/FileWatcher/RemoteFileWatcher.js')

afterEach(() => {
  jest.restoreAllMocks()
})

test('watches remote disk paths, maps notifications back to workspace URIs, and releases the socket', async () => {
  const socket: any = { close: jest.fn(), send: jest.fn() }
  jest.spyOn(globalThis, 'WebSocket').mockImplementation(() => socket)
  const onEvent = jest.fn()
  const pending = watch({ roots: ['remote-server://remote.example/home/a%20b'], exclude: [] }, onEvent)
  await Promise.resolve()
  socket.onopen()
  expect(JSON.parse(socket.send.mock.calls[0][0])).toMatchObject({
    method: 'FileWatcher.watch',
    params: [1, { roots: ['file:///home/a%20b'], exclude: [] }],
  })
  socket.onmessage({ data: JSON.stringify({ id: 1, result: { ok: true } }) })
  const dispose: any = await pending
  socket.onmessage({
    data: JSON.stringify({ method: 'FileWatcher.handleEvent', params: [1, { eventName: 'change', uri: 'file:///home/a%20b/new.ts' }] }),
  })
  expect(onEvent).toHaveBeenCalledWith({ eventName: 'change', uri: 'remote-server://remote.example/home/a%20b/new.ts' })
  dispose()
  dispose()
  expect(socket.close).toHaveBeenCalledTimes(1)
})

test('rejects cross-server watcher roots before making any connection', async () => {
  await expect(watch({ roots: ['remote-server://one/project', 'remote-server://two/project'] }, jest.fn())).rejects.toThrow('one server')
})

test('maps SSH watcher paths and binds the connection to the active workspace', async () => {
  const { promise: request, resolve: recordRequest } = Promise.withResolvers()
  let peer: MessagePort | undefined
  invokeAndTransfer.mockImplementationOnce(async (_method, _uri, port) => {
    peer = port
    port.onmessage = ({ data }) => {
      recordRequest(data)
      port.postMessage({ id: 1, result: { ok: true } })
    }
  })
  const { promise: notification, resolve: recordNotification } = Promise.withResolvers()
  const dispose = await watch({ roots: [workspaceUri + '/with%20space'], exclude: [] }, recordNotification)
  try {
    expect(invokeAndTransfer).toHaveBeenCalledWith('Extensions.connectWorkspaceFileWatcher', workspaceUri, expect.any(MessagePort))
    expect(await request).toMatchObject({
      method: 'FileWatcher.watch',
      params: [1, { roots: ['file:///project/with%20space'], exclude: [] }],
    })
    peer?.postMessage({
      method: 'FileWatcher.handleEvent',
      params: [1, { eventName: 'create', uri: 'file:///project/with%20space/new.ts' }],
    })
    expect(await notification).toEqual({ eventName: 'create', uri: workspaceUri + '/with%20space/new.ts' })
  } finally {
    dispose()
    peer?.close()
  }
})

test('rejects SSH watcher roots from a different account on the same host', async () => {
  await expect(watch({ roots: ['remote-ssh://other@host/project'] }, jest.fn())).rejects.toThrow('active SSH workspace host')
})
