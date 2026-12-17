import { beforeAll, beforeEach, expect, jest, test } from '@jest/globals'
import * as RendererProcessIpcParentType from '../src/parts/RendererProcessIpcParentType/RendererProcessIpcParentType.js'

beforeAll(() => {
  // @ts-ignore
  globalThis.MessagePort = class {}
  globalThis.MessageChannel = class {
    port1: MessagePort
    port2: MessagePort

    constructor() {
      this.port1 = new MessagePort()
      this.port2 = new MessagePort()
    }
  }
})

beforeEach(() => {
  jest.resetAllMocks()
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invokeAndTransfer: jest.fn(),
  }
})

jest.unstable_mockModule('../src/parts/IpcTrace/IpcTrace.js', () => {
  return {
    maybeCreateProxy: async ({ port }) => port,
  }
})

const RendererProcess = await import('../src/parts/RendererProcess/RendererProcess.js')
const IpcParentWithModuleWorkerAndWorkaroundForChromeDevtoolsBug =
  await import('../src/parts/IpcParentWithModuleWorkerAndWorkaroundForChromeDevtoolsBug/IpcParentWithModuleWorkerAndWorkaroundForChromeDevtoolsBug.js')

test('create', async () => {
  // @ts-ignore
  RendererProcess.invokeAndTransfer.mockImplementation(() => {
    return undefined
  })
  const ipc = await IpcParentWithModuleWorkerAndWorkaroundForChromeDevtoolsBug.create({
    id: 0,
    name: 'test worker',
    parentName: 'Parent Worker',
    port: undefined,
    url: 'https://example.com/worker.js',
  })
  expect(ipc).toBeInstanceOf(MessagePort)
  expect(RendererProcess.invokeAndTransfer).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invokeAndTransfer).toHaveBeenCalledWith('IpcParent.create', {
    id: 0,
    method: RendererProcessIpcParentType.ModuleWorkerWithMessagePort,
    name: 'test worker',
    parentName: 'Parent Worker',
    port: new MessagePort(),
    raw: true,
    url: 'https://example.com/worker.js',
  })
})

test('create - forwards rpc id', async () => {
  // @ts-ignore
  RendererProcess.invokeAndTransfer.mockImplementation(() => {
    return undefined
  })
  const ipc = await IpcParentWithModuleWorkerAndWorkaroundForChromeDevtoolsBug.create({
    id: 0,
    name: 'test worker',
    port: undefined,
    rpcId: 'MainArea',
    url: 'https://example.com/worker.js',
  })
  expect(ipc).toBeInstanceOf(MessagePort)
  expect(RendererProcess.invokeAndTransfer).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invokeAndTransfer).toHaveBeenCalledWith('IpcParent.create', {
    id: 0,
    method: RendererProcessIpcParentType.ModuleWorkerWithMessagePort,
    name: 'test worker',
    port: new MessagePort(),
    raw: true,
    rpcId: 'MainArea',
    url: 'https://example.com/worker.js',
  })
})
