import { afterAll, beforeAll, expect, test } from '@jest/globals'
import { EventEmitter } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import * as UtilityProcessWorker from '../src/parts/UtilityProcessWorker/UtilityProcessWorker.ts'

// In-memory stand-in for Electron's MessageChannelMain.
class FakeMessagePortMain extends EventEmitter {
  other: FakeMessagePortMain | undefined
  closed = false
  postMessage(data: unknown, ports: readonly unknown[] = []): void {
    const { other } = this
    setImmediate(() => other?.emit('message', { data, ports }))
  }
  start(): void {}
  close(): void {
    if (this.closed) {
      return
    }
    this.closed = true
    this.emit('close')
    this.other?.close()
  }
}

class FakeMessageChannelMain {
  port1 = new FakeMessagePortMain()
  port2 = new FakeMessagePortMain()
  constructor() {
    this.port1.other = this.port2
    this.port2.other = this.port1
  }
}

const waitForEvent = (emitter: any, type: string): Promise<any> => {
  return new Promise((resolve) => {
    emitter.once(type, resolve)
  })
}

let root = ''
let helperPath = ''

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'lvce-utility-process-worker-'))
  helperPath = join(root, 'helper.mjs')
  await writeFile(
    helperPath,
    `const info = () => ({ argv: process.argv.slice(2), env: process.env.LVCE_TEST })
process.parentPort.on('message', (event) => {
  if (event.ports.length === 0) {
    process.parentPort.postMessage({ echo: event.data, ...info() })
    return
  }
  const [port] = event.ports
  port.on('message', (portEvent) => {
    if (portEvent.ports.length > 0) {
      portEvent.ports[0].postMessage('nested')
      return
    }
    port.postMessage({ echo: portEvent.data, ...info() })
  })
  port.start()
})
`,
  )
})

afterAll(async () => {
  await rm(root, { force: true, recursive: true })
})

test('isWorkerPath', () => {
  expect(UtilityProcessWorker.isWorkerPath('/app/packages/shared-process/node_modules/@lvce-editor/file-system-process/dist/index.js')).toBe(true)
  expect(UtilityProcessWorker.isWorkerPath('C:\\app\\node_modules\\@lvce-editor\\file-watcher-process\\dist\\index.js')).toBe(true)
  expect(UtilityProcessWorker.isWorkerPath('/app/node_modules/@lvce-editor/search-process/dist/index.js')).toBe(true)
  expect(UtilityProcessWorker.isWorkerPath('/app/extensions/builtin.git/node/gitProcess.js')).toBe(true)
  expect(UtilityProcessWorker.isWorkerPath('/app/node_modules/@lvce-editor/pty-host/dist/index.js')).toBe(false)
  expect(UtilityProcessWorker.isWorkerPath('/app/node_modules/@lvce-editor/extension-host-helper-process/dist/index.js')).toBe(false)
  expect(UtilityProcessWorker.isWorkerPath('/app/node_modules/@lvce-editor/file-system-process/dist/index.js', { execArgv: ['--inspect'] })).toBe(
    false,
  )
})

test('create runs the helper in a worker thread with utility process semantics', async () => {
  const child = UtilityProcessWorker.create(
    helperPath,
    ['--ipc-type=electron-utility-process'],
    { env: { ...process.env, LVCE_TEST: 'x' } },
    FakeMessageChannelMain,
  )
  try {
    expect(child.pid).toBeUndefined()
    child.postMessage('hello')
    expect(await waitForEvent(child, 'message')).toEqual({ argv: ['--ipc-type=electron-utility-process'], echo: 'hello', env: 'x' })

    const { port1, port2 } = new FakeMessageChannelMain()
    child.postMessage('port', [port2])
    port1.postMessage('ping')
    const event = await waitForEvent(port1, 'message')
    expect(event.data).toEqual({ argv: ['--ipc-type=electron-utility-process'], echo: 'ping', env: 'x' })

    // Ports transferred over a bridged port are bridged as well.
    const nested = new FakeMessageChannelMain()
    port1.postMessage('nested', [nested.port2])
    expect((await waitForEvent(nested.port1, 'message')).data).toBe('nested')
  } finally {
    const exit = waitForEvent(child, 'exit')
    expect(child.kill()).toBe(true)
    expect(await exit).toBe(1)
  }
})

test('a helper which fails to load ends the worker', async () => {
  const error = console.error
  console.error = (): void => {}
  try {
    const child = UtilityProcessWorker.create(join(root, 'missing.mjs'), [], undefined, FakeMessageChannelMain)
    expect(await waitForEvent(child, 'exit')).toBe(1)
  } finally {
    console.error = error
  }
})

// Like the real helpers, captures the globals while the module is evaluated.
const sharedHelperSource = `const { parentPort, argv } = { parentPort: process.parentPort, argv: process.argv.slice(2) }
const name = import.meta.url.includes('file-system-process') ? 'file-system' : 'file-watcher'
const instance = new URL(import.meta.url).search
parentPort.on('message', (event) => {
  parentPort.postMessage({ argv, echo: event.data, instance, name })
})
`

const writeSharedHelpers = async (): Promise<{ fileSystemPath: string; fileWatcherPath: string }> => {
  const fileSystemPath = join(root, 'node_modules', '@lvce-editor', 'file-system-process', 'dist', 'index.js')
  const fileWatcherPath = join(root, 'node_modules', '@lvce-editor', 'file-watcher-process', 'dist', 'index.js')
  for (const path of [fileSystemPath, fileWatcherPath]) {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, sharedHelperSource)
  }
  await writeFile(join(root, 'node_modules', '@lvce-editor', 'package.json'), '{"type":"module"}')
  return { fileSystemPath, fileWatcherPath }
}

test('isSharedWorkerPath', () => {
  const path = '/app/node_modules/@lvce-editor/file-watcher-process/dist/index.js'
  expect(UtilityProcessWorker.isSharedWorkerPath(path)).toBe(true)
  expect(UtilityProcessWorker.isSharedWorkerPath(path, { env: process.env })).toBe(true)
  expect(UtilityProcessWorker.isSharedWorkerPath(path, { env: { ...process.env, X: '1' } })).toBe(false)
  expect(UtilityProcessWorker.isSharedWorkerPath('/app/node_modules/@lvce-editor/search-process/dist/index.js')).toBe(false)
  expect(UtilityProcessWorker.isSharedWorkerPath('/app/extensions/builtin.git/node/gitProcess.js')).toBe(false)
})

test('helpers in the shared worker keep their own parent port and argv', async () => {
  const { fileSystemPath, fileWatcherPath } = await writeSharedHelpers()
  const fileSystem = UtilityProcessWorker.create(fileSystemPath, ['--ipc-type=electron-utility-process', '--a'], {}, FakeMessageChannelMain)
  const fileWatcher = UtilityProcessWorker.create(fileWatcherPath, ['--ipc-type=electron-utility-process', '--b'], {}, FakeMessageChannelMain)
  expect(fileSystem.pid).toBeUndefined()
  fileWatcher.postMessage('to-watcher')
  fileSystem.postMessage('to-file-system')
  const [fileSystemMessage, fileWatcherMessage] = await Promise.all([waitForEvent(fileSystem, 'message'), waitForEvent(fileWatcher, 'message')])
  expect(fileSystemMessage).toMatchObject({ argv: ['--ipc-type=electron-utility-process', '--a'], echo: 'to-file-system', name: 'file-system' })
  expect(fileWatcherMessage).toMatchObject({ argv: ['--ipc-type=electron-utility-process', '--b'], echo: 'to-watcher', name: 'file-watcher' })

  // Killing one helper keeps the other one running.
  const fileSystemExit = waitForEvent(fileSystem, 'exit')
  expect(fileSystem.kill()).toBe(true)
  expect(await fileSystemExit).toBe(1)
  fileWatcher.postMessage('still-running')
  expect(await waitForEvent(fileWatcher, 'message')).toMatchObject({ echo: 'still-running' })

  // A restarted helper gets a new module instance.
  const restarted = UtilityProcessWorker.create(fileSystemPath, ['--ipc-type=electron-utility-process'], undefined, FakeMessageChannelMain)
  restarted.postMessage('again')
  const restartedMessage = await waitForEvent(restarted, 'message')
  expect(restartedMessage.instance).not.toBe(fileSystemMessage.instance)

  const exits = Promise.all([waitForEvent(fileWatcher, 'exit'), waitForEvent(restarted, 'exit')])
  fileWatcher.kill()
  restarted.kill()
  expect(await exits).toEqual([1, 1])
})

test('a shared helper which fails to load ends only that helper', async () => {
  const { fileWatcherPath } = await writeSharedHelpers()
  const brokenPath = join(root, 'broken', 'node_modules', '@lvce-editor', 'file-system-process', 'dist', 'index.js')
  await mkdir(dirname(brokenPath), { recursive: true })
  await writeFile(join(root, 'broken', 'node_modules', '@lvce-editor', 'package.json'), '{"type":"module"}')
  await writeFile(brokenPath, "throw new Error('broken helper')\n")
  const error = console.error
  console.error = (): void => {}
  try {
    const fileWatcher = UtilityProcessWorker.create(fileWatcherPath, [], undefined, FakeMessageChannelMain)
    const broken = UtilityProcessWorker.create(brokenPath, [], undefined, FakeMessageChannelMain)
    expect(await waitForEvent(broken, 'exit')).toBe(1)
    fileWatcher.postMessage('alive')
    expect(await waitForEvent(fileWatcher, 'message')).toMatchObject({ echo: 'alive' })
    const exit = waitForEvent(fileWatcher, 'exit')
    fileWatcher.kill()
    expect(await exit).toBe(1)
  } finally {
    console.error = error
  }
})
