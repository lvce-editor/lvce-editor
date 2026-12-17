import { expect, test } from '@jest/globals'
import * as InProcessSharedProcess from '../src/parts/InProcessSharedProcess/InProcessSharedProcess.ts'
import * as IpcChildWithInProcessParentPort from '../src/parts/IpcChildWithInProcessParentPort/IpcChildWithInProcessParentPort.ts'

const waitForEvent = (emitter: any, type: string): Promise<any> => {
  return new Promise((resolve) => {
    emitter.once(type, resolve)
  })
}

test('isSharedProcessPath', () => {
  expect(InProcessSharedProcess.isSharedProcessPath('/app/packages/shared-process/src/sharedProcessMain.js')).toBe(true)
  expect(InProcessSharedProcess.isSharedProcessPath('C:\\app\\packages\\shared-process\\src\\sharedProcessMain.ts')).toBe(true)
  expect(InProcessSharedProcess.isSharedProcessPath('/app/packages/shared-process/node_modules/@lvce-editor/pty-host/dist/index.js')).toBe(false)
})

test('install keeps other utility processes', () => {
  const calls: any[] = []
  const utilityProcess: any = {
    fork(...args: any[]): any {
      calls.push(args)
      return 'utility-process'
    },
  }
  InProcessSharedProcess.install(utilityProcess, async () => {})
  expect(utilityProcess.fork('/app/packages/pty-host/index.js', ['--a'], { serviceName: 'pty' })).toBe('utility-process')
  expect(calls).toEqual([['/app/packages/pty-host/index.js', ['--a'], { serviceName: 'pty' }]])
})

test('forking the shared process starts it in process with utility process semantics', async () => {
  const started: any[] = []
  const utilityProcess: any = {
    fork(): any {
      throw new Error('should not fork a separate shared process')
    },
  }
  InProcessSharedProcess.install(utilityProcess, async (options) => {
    started.push(options.argv)
    const parentPort = IpcChildWithInProcessParentPort.listen(options)
    IpcChildWithInProcessParentPort.signal(parentPort)
    parentPort.on('message', (event: any) => {
      parentPort.postMessage({ echo: event.data, portCount: event.ports.length })
    })
  })
  const child = utilityProcess.fork('/app/packages/shared-process/src/sharedProcessMain.js', ['--ipc-type=electron-utility-process', '--x'])
  expect(child.pid).toBeUndefined()
  expect(await waitForEvent(child, 'message')).toBe('ready')
  expect(started).toEqual([[process.execPath, '/app/packages/shared-process/src/sharedProcessMain.js', '--ipc-type=electron-utility-process', '--x']])
  const transferred = { name: 'port' }
  child.postMessage({ method: 'test' }, [transferred])
  expect(await waitForEvent(child, 'message')).toEqual({ echo: { method: 'test' }, portCount: 1 })
  const exit = waitForEvent(child, 'exit')
  expect(child.kill()).toBe(true)
  expect(await exit).toBe(0)
})

test('a failing start is reported as exit before the ipc connection exists', async () => {
  const utilityProcess: any = {
    fork(): any {
      throw new Error('should not fork a separate shared process')
    },
  }
  const error = console.error
  console.error = (): void => {}
  try {
    InProcessSharedProcess.install(utilityProcess, async () => {
      throw new Error('startup failed')
    })
    const child = utilityProcess.fork('/app/packages/shared-process/src/sharedProcessMain.js')
    expect(await waitForEvent(child, 'exit')).toBe(1)
  } finally {
    console.error = error
  }
})

test('install runs selected helpers in worker threads when MessageChannelMain is given', () => {
  const calls: any[] = []
  const utilityProcess: any = {
    fork(...args: any[]): any {
      calls.push(args)
      return 'utility-process'
    },
  }
  InProcessSharedProcess.install(utilityProcess, async () => {}, { MessageChannelMain: class {} })
  // Not on the allowlist: keeps its utility process.
  expect(utilityProcess.fork('/app/node_modules/@lvce-editor/pty-host/dist/index.js', [], {})).toBe('utility-process')
  // Debugging flags need a real process.
  expect(utilityProcess.fork('/app/node_modules/@lvce-editor/file-system-process/dist/index.js', [], { execArgv: ['--inspect'] })).toBe(
    'utility-process',
  )
  expect(calls.length).toBe(2)
})

test('install runs the file system process and the file watcher process in process when MessageChannelMain is given', async () => {
  const calls: any[] = []
  const utilityProcess: any = {
    fork(...args: any[]): any {
      calls.push(args)
      return 'utility-process'
    },
  }
  InProcessSharedProcess.install(utilityProcess, async () => {}, { MessageChannelMain: class {} })
  const error = console.error
  console.error = (): void => {}
  try {
    const child = utilityProcess.fork(
      '/missing/node_modules/@lvce-editor/file-watcher-process/dist/index.js',
      ['--ipc-type=electron-utility-process'],
      {
        env: process.env,
      },
    )
    expect(child).not.toBe('utility-process')
    expect(child.pid).toBeUndefined()
    // The helper module doesn't exist, so it exits like a utility process which fails to start.
    expect(await new Promise((resolve) => child.once('exit', resolve))).toBe(1)
  } finally {
    console.error = error
  }
  // A different environment needs a worker of its own.
  const worker = utilityProcess.fork('/missing/node_modules/@lvce-editor/file-system-process/dist/index.js', [], { env: { X: '1' } })
  expect(worker).not.toBe('utility-process')
  worker.kill()
  expect(calls.length).toBe(0)
})
