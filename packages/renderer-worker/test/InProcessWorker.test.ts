import { afterEach, expect, test } from '@jest/globals'
import * as InProcessWorker from '../src/parts/InProcessWorker/InProcessWorker.ts'

afterEach(() => {
  Reflect.deleteProperty(globalThis, InProcessWorker.registryKey)
})

// Mirrors the module worker handshake of @lvce-editor/rpc.
const createWorkerEntry = (path: string, preloadId = '') => {
  return {
    path,
    preloadId,
    async create(scope: any, self: any) {
      if (self !== scope || scope.globalThis !== scope || scope.self !== scope) {
        throw new Error('worker globals are not isolated')
      }
      scope.workerState = path
      const { promise, resolve } = Promise.withResolvers<any>()
      scope.addEventListener('message', resolve, { once: true })
      scope.postMessage('ready')
      const event = await promise
      const [type, port] = event.data.params
      scope.postMessage({ jsonrpc: '2.0', id: event.data.id, result: null })
      port.onmessage = (event: any) => {
        port.postMessage({ received: event.data, workerState: scope.workerState, hasTimeout: typeof scope.setTimeout(() => {}, 0) !== 'undefined' })
      }
      return type
    },
  }
}

test('getEntry returns undefined without the memory optimized registry', () => {
  expect(InProcessWorker.getEntry('/abc/packages/panel-worker/dist/panelWorkerMain.js')).toBeUndefined()
  expect(InProcessWorker.isPreloadDisabled('mainAreaWorker')).toBe(false)
})

test('getEntry matches the worker production path suffix', () => {
  const entry = createWorkerEntry('/packages/panel-worker/dist/panelWorkerMain.js')
  Reflect.set(globalThis, InProcessWorker.registryKey, [entry])
  expect(InProcessWorker.getEntry('http://localhost:3000/abc/packages/panel-worker/dist/panelWorkerMain.js?v=1')).toBe(entry)
  expect(InProcessWorker.getEntry('/remote/home/test/panel-worker/dist/panelWorkerMain.js')).toBeUndefined()
  expect(InProcessWorker.getEntry('')).toBeUndefined()
})

test('isPreloadDisabled reports workers which are bundled into the renderer worker', () => {
  Reflect.set(globalThis, InProcessWorker.registryKey, [createWorkerEntry('/packages/main-area-worker/dist/mainAreaWorkerMain.js', 'mainAreaWorker')])
  expect(InProcessWorker.isPreloadDisabled('mainAreaWorker')).toBe(true)
  expect(InProcessWorker.isPreloadDisabled('statusBarWorker')).toBe(false)
})

test('launch connects the in-process worker to the message port and isolates global writes', async () => {
  const first = createWorkerEntry('/a.js')
  const second = createWorkerEntry('/b.js')
  const channel1 = new MessageChannel()
  const channel2 = new MessageChannel()
  try {
    await InProcessWorker.launch({ entry: first, name: 'First Worker', port: channel1.port2 })
    await InProcessWorker.launch({ entry: second, name: 'Second Worker', port: channel2.port2 })
    const response1 = new Promise<any>((resolve) => {
      channel1.port1.onmessage = (event) => resolve(event.data)
    })
    const response2 = new Promise<any>((resolve) => {
      channel2.port1.onmessage = (event) => resolve(event.data)
    })
    channel1.port1.postMessage('hello')
    channel2.port1.postMessage('world')
    expect(await response1).toEqual({ received: 'hello', workerState: '/a.js', hasTimeout: true })
    expect(await response2).toEqual({ received: 'world', workerState: '/b.js', hasTimeout: true })
    expect(Reflect.get(globalThis, 'workerState')).toBeUndefined()
  } finally {
    channel1.port1.close()
    channel2.port1.close()
  }
})

test('launch supports workers which reply on the global via event.target', async () => {
  const entry = {
    path: '/global.js',
    create(scope: any) {
      scope.addEventListener('message', (event: any) => {
        const [, port] = event.data.params
        port.onmessage = (portEvent: any) => {
          port.postMessage(portEvent.data + '!')
        }
        event.target.postMessage({ jsonrpc: '2.0', id: event.data.id, result: null })
      })
      scope.postMessage('ready')
    },
  }
  const { port1, port2 } = new MessageChannel()
  try {
    await InProcessWorker.launch({ entry, name: 'Global Worker', port: port2 })
    const response = new Promise<any>((resolve) => {
      port1.onmessage = (event) => resolve(event.data)
    })
    port1.postMessage('hello')
    expect(await response).toBe('hello!')
  } finally {
    port1.close()
  }
})

test('launch delivers messages asynchronously like a separate worker', async () => {
  // Like @lvce-editor/rpc: the message listener is attached one microtask after `ready`.
  const entry = {
    path: '/late.js',
    async create(scope: any) {
      scope.postMessage('ready')
      await Promise.resolve()
      await Promise.resolve()
      scope.addEventListener('message', (event: any) => {
        event.target.postMessage({ jsonrpc: '2.0', id: event.data.id, result: null })
      })
    },
  }
  const { port1, port2 } = new MessageChannel()
  try {
    await InProcessWorker.launch({ entry, name: 'Late Worker', port: port2 })
  } finally {
    port1.close()
  }
})

test('launch rejects when the worker fails before it is ready', async () => {
  const entry = {
    path: '/broken.js',
    async create() {
      throw new Error('worker failed')
    },
  }
  const { port2 } = new MessageChannel()
  try {
    await expect(InProcessWorker.launch({ entry, name: 'Broken Worker', port: port2 })).rejects.toThrow('worker failed')
  } finally {
    port2.close()
  }
})
