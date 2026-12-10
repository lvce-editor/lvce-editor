import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { MessageChannel, Worker } from 'node:worker_threads'

// Experimental memory optimized build (`--memory-optimized`): some helper
// processes which the main process would fork as Electron utility processes
// run in Node worker threads of the main process instead. A worker thread
// keeps its own module instances, globals, `process.argv` and `process.env`,
// and an uncaught error only ends the worker, but it needs much less memory
// than a separate Chromium utility process.
//
// The worker sees the same API as a utility process: `process.parentPort`
// receives `{ data, ports }` message events and transferred Electron
// `MessagePortMain` objects are bridged to Node message ports.
//
// Helpers which only read `process.parentPort` and `process.argv` while their
// module is evaluated share one worker thread, which saves the memory of a
// separate Node environment per helper.

const workerPathRegexes: readonly RegExp[] = [
  /[\\/]node_modules[\\/]@lvce-editor[\\/]file-system-process[\\/]dist[\\/]index\.js$/,
  /[\\/]node_modules[\\/]@lvce-editor[\\/]file-watcher-process[\\/]dist[\\/]index\.js$/,
  /[\\/]node_modules[\\/]@lvce-editor[\\/]search-process[\\/]dist[\\/]index\.js$/,
  /[\\/]extensions[\\/]builtin\.git[\\/]node[\\/]gitProcess\.js$/,
]

// These helpers read `process.parentPort` and `process.argv` only
// synchronously while their module is evaluated, so the globals can be set for
// each of them in turn. Helpers with top level await or later reads of these
// globals need a worker of their own.
const sharedWorkerPathRegexes: readonly RegExp[] = [
  /[\\/]node_modules[\\/]@lvce-editor[\\/]file-system-process[\\/]dist[\\/]index\.js$/,
  /[\\/]node_modules[\\/]@lvce-editor[\\/]file-watcher-process[\\/]dist[\\/]index\.js$/,
]

/**
 * Only helpers which are known to work in a worker thread are moved. Others,
 * e.g. processes with native modules or third party extension code, keep
 * their utility process.
 */
export const isWorkerPath = (path: string, options?: any): boolean => {
  if (options && Array.isArray(options.execArgv) && options.execArgv.length > 0) {
    return false
  }
  return workerPathRegexes.some((regex) => regex.test(path))
}

/**
 * Helpers share a worker only when they use the environment of the main
 * process, because all modules in a worker see the same `process.env`.
 */
export const isSharedWorkerPath = (path: string, options?: any): boolean => {
  if (options?.env && options.env !== process.env) {
    return false
  }
  return sharedWorkerPathRegexes.some((regex) => regex.test(path))
}

export const portsKey = '__lvceMemoryOptimizedPorts'

const isPortsMessage = (message: any): boolean => {
  return Boolean(message) && typeof message === 'object' && message[portsKey] === true
}

/**
 * Runs in the worker before the helper module. Installs a replacement for
 * the `process.parentPort` of a utility process.
 */
const bootstrapPrelude = `'use strict'
const { EventEmitter } = require('node:events')
const { parentPort: realParentPort, workerData } = require('node:worker_threads')
const { pathToFileURL } = require('node:url')
const portsKey = ${JSON.stringify(portsKey)}
const isPortsMessage = (message) => Boolean(message) && typeof message === 'object' && message[portsKey] === true
class MessagePortMain extends EventEmitter {
  constructor(port) {
    super()
    this._port = port
    port.on('message', (message) => this.emit('message', toEvent(message)))
    port.on('close', () => this.emit('close'))
  }
  postMessage(data, transfer) {
    send(this._port, data, transfer)
  }
  start() {
    this._port.start()
  }
  close() {
    this._port.close()
  }
}
const toEvent = (message) => {
  if (isPortsMessage(message)) {
    return { data: message.data, ports: message.ports.map((port) => new MessagePortMain(port)) }
  }
  return { data: message, ports: [] }
}
const send = (target, data, transfer) => {
  if (!transfer || transfer.length === 0) {
    target.postMessage(data)
    return
  }
  const ports = transfer.map((port) => port._port)
  target.postMessage({ [portsKey]: true, data, ports }, ports)
}
`

export const workerBootstrap = `${bootstrapPrelude}
const parentPort = new EventEmitter()
realParentPort.on('message', (message) => parentPort.emit('message', toEvent(message)))
parentPort.postMessage = (data) => realParentPort.postMessage(data)
parentPort.start = () => {}
parentPort.close = () => realParentPort.close()
process.parentPort = parentPort
import(pathToFileURL(workerData.path).href).catch((error) => {
  process.nextTick(() => {
    throw error
  })
})
`

/**
 * Runs in the shared worker. Each `load` message carries the helper path, its
 * argv and a message port which replaces the utility process parent port.
 * Helpers are loaded one after another so that each module sees its own
 * globals while it is evaluated. A query string gives a restarted helper a new
 * module instance.
 */
export const sharedWorkerBootstrap = `${bootstrapPrelude}
const execPath = process.argv[0]
let queue = Promise.resolve()
const load = async ({ argv, id, path, port }) => {
  const parentPort = new EventEmitter()
  port.on('message', (message) => parentPort.emit('message', toEvent(message)))
  parentPort.postMessage = (data, transfer) => send(port, data, transfer)
  parentPort.start = () => {}
  parentPort.close = () => port.close()
  process.parentPort = parentPort
  process.argv = [execPath, path, ...argv]
  const url = pathToFileURL(path)
  url.search = 'lvceHelper=' + id
  try {
    await import(url.href)
  } catch (error) {
    console.error(error)
    port.close()
    realParentPort.postMessage({ code: 1, id, type: 'exit' })
  }
}
realParentPort.on('message', (message) => {
  queue = queue.then(() => load(message))
})
`

/**
 * Connects an Electron `MessagePortMain` with a Node message port, in both
 * directions. Ports transferred in messages are bridged as well.
 */
export const bridgePorts = (mainPort: any, nodePort: any, MessageChannelMain: any): void => {
  mainPort.on('message', (event: any) => {
    const ports = (event.ports || []).map((port: any) => toNodePort(port, MessageChannelMain))
    if (ports.length === 0) {
      nodePort.postMessage(event.data)
      return
    }
    nodePort.postMessage({ data: event.data, ports, [portsKey]: true }, ports)
  })
  nodePort.on('message', (message: any) => {
    if (isPortsMessage(message)) {
      mainPort.postMessage(
        message.data,
        message.ports.map((port: any) => toMainPort(port, MessageChannelMain)),
      )
      return
    }
    mainPort.postMessage(message)
  })
  let closed = false
  const close = (): void => {
    if (closed) {
      return
    }
    closed = true
    mainPort.close()
    nodePort.close()
  }
  mainPort.on('close', close)
  nodePort.on('close', close)
  mainPort.start()
}

export const toNodePort = (mainPort: any, MessageChannelMain: any): any => {
  const { port1, port2 } = new MessageChannel()
  bridgePorts(mainPort, port2, MessageChannelMain)
  return port1
}

const toMainPort = (nodePort: any, MessageChannelMain: any): any => {
  const { port1, port2 } = new MessageChannelMain()
  bridgePorts(port2, nodePort, MessageChannelMain)
  return port1
}

const createChild = (): any => {
  const child: any = new EventEmitter()
  // There is no separate process id; the process explorer lists the main process.
  child.pid = undefined
  return child
}

const toTransferMessage = (message: unknown, transfer: readonly unknown[], MessageChannelMain: any): { message: unknown; ports: any[] } => {
  const ports = transfer.map((port) => toNodePort(port, MessageChannelMain))
  return { message: { data: message, ports, [portsKey]: true }, ports }
}

interface SharedWorker {
  readonly children: Map<number, (code: number) => void>
  readonly worker: Worker
}

const sharedWorkerState: { nextId: number; sharedWorker: SharedWorker | undefined } = {
  nextId: 0,
  sharedWorker: undefined,
}

const getSharedWorker = (): SharedWorker => {
  if (sharedWorkerState.sharedWorker) {
    return sharedWorkerState.sharedWorker
  }
  // Without `stdout`/`stderr` options, output of the worker goes to the
  // output of the main process, like the piped output of a utility process.
  const worker = new Worker(sharedWorkerBootstrap, {
    eval: true,
    name: 'Helper Processes',
  })
  const sharedWorker: SharedWorker = { children: new Map(), worker }
  worker.on('message', (message: any) => {
    if (message && message.type === 'exit') {
      sharedWorker.children.get(message.id)?.(message.code)
    }
  })
  worker.on('error', (error) => {
    console.error(error)
  })
  worker.on('exit', (code) => {
    if (sharedWorkerState.sharedWorker === sharedWorker) {
      sharedWorkerState.sharedWorker = undefined
    }
    for (const exit of [...sharedWorker.children.values()]) {
      exit(code)
    }
  })
  sharedWorkerState.sharedWorker = sharedWorker
  return sharedWorker
}

/**
 * Loads the helper into the shared worker. Killing the helper closes its
 * port; the worker ends when no helper uses it anymore.
 */
const createShared = (path: string, args: readonly string[], MessageChannelMain: any): any => {
  const sharedWorker = getSharedWorker()
  const id = ++sharedWorkerState.nextId
  const { port1, port2 } = new MessageChannel()
  const child = createChild()
  // The output of all helpers in the worker goes to the main process output directly.
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  let exited = false
  const exit = (code: number): void => {
    if (exited) {
      return
    }
    exited = true
    sharedWorker.children.delete(id)
    port1.close()
    child.stdout.end()
    child.stderr.end()
    if (sharedWorker.children.size === 0) {
      if (sharedWorkerState.sharedWorker === sharedWorker) {
        sharedWorkerState.sharedWorker = undefined
      }
      void sharedWorker.worker.terminate()
    }
    child.emit('exit', code)
  }
  sharedWorker.children.set(id, exit)
  port1.on('message', (message) => {
    child.emit('message', message)
  })
  child.postMessage = (message: unknown, transfer: readonly unknown[] = []): void => {
    if (transfer.length === 0) {
      port1.postMessage(message)
      return
    }
    const transferMessage = toTransferMessage(message, transfer, MessageChannelMain)
    port1.postMessage(transferMessage.message, transferMessage.ports)
  }
  child.kill = (): boolean => {
    exit(1)
    return true
  }
  sharedWorker.worker.postMessage({ argv: [...args], id, path, port: port2, type: 'load' }, [port2])
  return child
}

const createDedicated = (path: string, args: readonly string[], options: any, MessageChannelMain: any): any => {
  const worker = new Worker(workerBootstrap, {
    argv: [...args],
    env: options?.env || process.env,
    eval: true,
    name: options?.serviceName,
    stderr: true,
    stdout: true,
    workerData: { path },
  })
  const child = createChild()
  child.stdout = worker.stdout
  child.stderr = worker.stderr
  child.postMessage = (message: unknown, transfer: readonly unknown[] = []): void => {
    if (transfer.length === 0) {
      worker.postMessage(message)
      return
    }
    const transferMessage = toTransferMessage(message, transfer, MessageChannelMain)
    worker.postMessage(transferMessage.message, transferMessage.ports)
  }
  child.kill = (): boolean => {
    void worker.terminate()
    return true
  }
  worker.on('message', (message) => {
    child.emit('message', message)
  })
  worker.on('error', (error) => {
    console.error(error)
  })
  worker.on('exit', (code) => {
    child.emit('exit', code)
  })
  return child
}

/**
 * Starts the helper in a worker thread and returns an object with the parts
 * of Electron's `UtilityProcess` which the IPC uses.
 */
export const create = (path: string, args: readonly string[], options: any, MessageChannelMain: any): any => {
  if (isSharedWorkerPath(path, options)) {
    return createShared(path, args, MessageChannelMain)
  }
  return createDedicated(path, args, options, MessageChannelMain)
}
