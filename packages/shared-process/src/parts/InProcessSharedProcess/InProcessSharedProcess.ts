import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import * as InProcessHelper from '../InProcessHelper/InProcessHelper.ts'
import * as UtilityProcessWorker from '../UtilityProcessWorker/UtilityProcessWorker.ts'

// Experimental memory optimized build (`--memory-optimized`): the main process
// and the shared process are bundled into one file. Forking the shared process
// then starts it inside the main process instead of in a utility process. The
// returned object implements the parts of Electron's UtilityProcess (main
// process side) and `process.parentPort` (child side) which the IPC uses.

export interface InProcessStartOptions {
  readonly argv: readonly string[]
  readonly parentPort: any
}

type Start = (options: InProcessStartOptions) => Promise<void>

const sharedProcessPathRegex = /[\\/]shared-process[\\/]src[\\/]sharedProcessMain\.[jt]s$/

export const isSharedProcessPath = (path: string): boolean => {
  return sharedProcessPathRegex.test(path)
}

const startSharedProcess: Start = async (options) => {
  const Main = await import('../Main/Main.ts')
  await Main.main(options)
}

export const createInProcessUtilityProcess = ({ argv, start }: { argv: readonly string[]; start: Start }): any => {
  const child: any = new EventEmitter()
  const parentPort: any = new EventEmitter()
  let exited = false
  const exit = (code: number): void => {
    if (exited) {
      return
    }
    exited = true
    setImmediate(() => {
      parentPort.emit('close')
      child.emit('exit', code)
    })
  }
  // Messages are delivered asynchronously like across processes.
  child.postMessage = (message: unknown, transfer: readonly unknown[] = []): void => {
    if (exited) {
      return
    }
    setImmediate(() => {
      parentPort.emit('message', { data: message, ports: transfer })
    })
  }
  child.kill = (): boolean => {
    exit(0)
    return true
  }
  // There is no separate process id; the process explorer lists the main process.
  child.pid = undefined
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  parentPort.postMessage = (message: unknown): void => {
    if (exited) {
      return
    }
    setImmediate(() => {
      child.emit('message', message)
    })
  }
  parentPort.start = (): void => {}
  parentPort.close = (): void => {}
  // Start after the caller has attached its listeners, as with a real fork.
  setImmediate(async () => {
    try {
      await start({ argv, parentPort })
    } catch (error) {
      console.error(error)
      exit(1)
    }
  })
  return child
}

export interface InstallOptions {
  /**
   * Electron's `MessageChannelMain`. When set, selected helper processes run
   * in the main process or in worker threads.
   */
  readonly MessageChannelMain?: any
}

export const install = (utilityProcess: any, start: Start = startSharedProcess, { MessageChannelMain }: InstallOptions = {}): void => {
  const originalFork = utilityProcess.fork
  utilityProcess.fork = (path: string, args: readonly string[] = [], options?: any): any => {
    if (!isSharedProcessPath(path)) {
      if (MessageChannelMain && InProcessHelper.isInProcessPath(path, options)) {
        return createInProcessUtilityProcess({
          argv: [process.execPath, path, ...args],
          start: ({ argv, parentPort }) => InProcessHelper.load({ argv, parentPort, path }),
        })
      }
      if (MessageChannelMain && UtilityProcessWorker.isWorkerPath(path, options)) {
        return UtilityProcessWorker.create(path, args, options, MessageChannelMain)
      }
      return originalFork.call(utilityProcess, path, args, options)
    }
    // The utility process would see [execPath, modulePath, ...args] as argv.
    return createInProcessUtilityProcess({
      argv: [process.execPath, path, ...args],
      start,
    })
  }
}
