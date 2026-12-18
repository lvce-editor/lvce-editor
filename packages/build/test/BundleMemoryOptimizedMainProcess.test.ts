import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@jest/globals'
import * as BundleMemoryOptimizedMainProcess from '../src/parts/BundleMemoryOptimizedMainProcess/BundleMemoryOptimizedMainProcess.ts'

const write = async (path: string, content: string): Promise<void> => {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, content)
}

test('getEntryCode installs the fork hook before the main process runs', () => {
  expect(BundleMemoryOptimizedMainProcess.getEntryCode({ mainProcess: '/app/packages/main-process/dist/mainProcessMain.js' })).toBe(
    `import "lvce-install-in-process-shared-process"
import "/app/packages/main-process/dist/mainProcessMain.js"
`,
  )
})

test('bundleMemoryOptimizedMainProcess starts the shared process inside the main process', async () => {
  const app = await realpath(await mkdtemp(join(tmpdir(), 'lvce-memory-optimized-main-')))
  try {
    const sharedProcess = join(app, 'packages', 'shared-process')
    await write(join(app, 'package.json'), '{"type":"module"}')
    // Stand-in for Electron, resolved from the shared process dependencies like other packages.
    await write(join(sharedProcess, 'node_modules', 'electron', 'package.json'), '{"type":"module","main":"index.js"}')
    await write(
      join(sharedProcess, 'node_modules', 'electron', 'index.js'),
      `export const utilityProcess = { fork() { throw new Error('separate shared process') } }
export class MessageChannelMain {}
const switches = {}
const listeners = {}
export const app = {
  on(event, listener) { listeners[event] = listener },
  commandLine: {
    appendSwitch(name, value) { switches[name] = value },
    getSwitchValue(name) { return switches[name] || '' },
  },
}`,
    )
    await write(join(sharedProcess, 'node_modules', 'fixture-package', 'package.json'), '{"type":"module","main":"index.js"}')
    await write(join(sharedProcess, 'node_modules', 'fixture-package', 'index.js'), 'export const value = 42')
    await write(
      join(app, 'packages', 'main-process', 'dist', 'mainProcessMain.js'),
      `import { utilityProcess } from 'electron'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const __dirname$1 = dirname(fileURLToPath(import.meta.url))
import { app } from 'electron'
const child = utilityProcess.fork('/app/packages/shared-process/src/sharedProcessMain.js', ['--ipc-type=electron-utility-process'])
child.on('message', (message) => {
  console.log(JSON.stringify({ dirname: __dirname$1, message, jsFlags: app.commandLine.getSwitchValue('js-flags'), memoryReducer: globalThis.memoryReducer }))
})
`,
    )
    await write(
      join(sharedProcess, 'src', 'parts', 'InProcessSharedProcess', 'InProcessSharedProcess.js'),
      `import { EventEmitter } from 'node:events'
export const install = (utilityProcess, start, { MessageChannelMain }) => {
  utilityProcess.fork = (path, args) => {
    const child = new EventEmitter()
    const hasMessageChannelMain = typeof MessageChannelMain === 'function'
    setImmediate(() => start({ argv: args, parentPort: { postMessage: (message) => child.emit('message', { ...message, hasMessageChannelMain }) } }))
    return child
  }
}
`,
    )
    await write(
      join(sharedProcess, 'src', 'parts', 'MemoryOptimizedFlags', 'MemoryOptimizedFlags.js'),
      `export const apply = ({ commandLine, setFlagsFromString }) => {
  setFlagsFromString('--optimize-for-size')
  commandLine.appendSwitch('js-flags', '--optimize-for-size')
}
`,
    )
    await write(
      join(sharedProcess, 'src', 'parts', 'MainProcessMemoryReducer', 'MainProcessMemoryReducer.js'),
      `export const install = ({ app, getHeapStatistics, runInNewContext, setFlagsFromString }) => {
  globalThis.memoryReducer = [typeof app.on, typeof getHeapStatistics, typeof runInNewContext, typeof setFlagsFromString]
}
`,
    )
    await write(
      join(sharedProcess, 'src', 'parts', 'Main', 'Main.js'),
      `import { value } from 'fixture-package'
export const main = async ({ argv, parentPort }) => {
  const { lazy } = await import('../Lazy/Lazy.js')
  parentPort.postMessage({ argv, value, lazy })
}
export const loadOptional = () => import('../Optional/Optional.js')
`,
    )
    await write(join(sharedProcess, 'src', 'parts', 'Lazy', 'Lazy.js'), 'export const lazy = import.meta.url')
    // Loaded on demand only: its missing dependency must not prevent startup.
    await write(join(sharedProcess, 'src', 'parts', 'Optional', 'Optional.js'), "export * from 'missing-optional-package'")

    const mainPath = await BundleMemoryOptimizedMainProcess.bundleMemoryOptimizedMainProcess(app)
    expect(mainPath).toBe('packages/shared-process/dist-memory-optimized/mainProcessMain.js')
    expect(await readdir(join(sharedProcess, 'dist-memory-optimized'))).toContain('mainProcessMain.js')
    const output = JSON.parse(execFileSync(process.execPath, [join(app, mainPath)], { encoding: 'utf8' }))
    expect(output).toEqual({
      dirname: join(app, 'packages', 'main-process', 'dist'),
      message: {
        argv: ['--ipc-type=electron-utility-process'],
        value: 42,
        lazy: pathToFileURL(join(sharedProcess, 'src', 'parts', 'Lazy', 'Lazy.js')).href,
        hasMessageChannelMain: true,
      },
      jsFlags: '--optimize-for-size',
      memoryReducer: ['function', 'function', 'function', 'function'],
    })
  } finally {
    await rm(app, { recursive: true, force: true })
  }
})
