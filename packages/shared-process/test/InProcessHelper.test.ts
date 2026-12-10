import { afterAll, beforeAll, expect, test } from '@jest/globals'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import * as InProcessHelper from '../src/parts/InProcessHelper/InProcessHelper.ts'

const execFileAsync = promisify(execFile)

const importRegex = /^import (".*")$/gm

let root = ''

// Like the real helpers, reads the globals only while the module is evaluated.
const helperSource = `const parentPort = process.parentPort
const argv = process.argv.slice(2)
const instance = new URL(import.meta.url).search
parentPort.on('message', (event) => {
  parentPort.postMessage({ argv, echo: event.data, instance })
})
`

const writeHelper = async (name: string, source: string): Promise<string> => {
  const path = join(root, name, 'node_modules', '@lvce-editor', 'file-system-process', 'dist', 'index.js')
  await mkdir(dirname(path), { recursive: true })
  await writeFile(join(root, name, 'node_modules', '@lvce-editor', 'package.json'), '{"type":"module"}')
  await writeFile(path, source)
  return path
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'lvce-in-process-helper-'))
})

afterAll(async () => {
  await rm(root, { force: true, recursive: true })
})

test('isInProcessPath', () => {
  expect(InProcessHelper.isInProcessPath('/app/packages/shared-process/node_modules/@lvce-editor/file-system-process/dist/index.js')).toBe(true)
  expect(InProcessHelper.isInProcessPath('C:\\app\\node_modules\\@lvce-editor\\file-watcher-process\\dist\\index.js')).toBe(true)
  expect(InProcessHelper.isInProcessPath('/app/node_modules/@lvce-editor/file-watcher-process/dist/index.js', { env: process.env })).toBe(true)
  // Helpers which read globals later or need their own process stay out of process.
  expect(InProcessHelper.isInProcessPath('/app/node_modules/@lvce-editor/search-process/dist/index.js')).toBe(false)
  expect(InProcessHelper.isInProcessPath('/app/extensions/builtin.git/node/gitProcess.js')).toBe(false)
  expect(InProcessHelper.isInProcessPath('/app/node_modules/@lvce-editor/pty-host/dist/index.js')).toBe(false)
  // A different environment or debugging flags need a separate worker or process.
  expect(InProcessHelper.isInProcessPath('/app/node_modules/@lvce-editor/file-watcher-process/dist/index.js', { env: { ...process.env, X: '1' } })).toBe(
    false,
  )
  expect(InProcessHelper.isInProcessPath('/app/node_modules/@lvce-editor/file-system-process/dist/index.js', { execArgv: ['--inspect'] })).toBe(false)
})

test('getEntryUrl imports the helper between the modules which set and restore the globals', async () => {
  const url = InProcessHelper.getEntryUrl('/app/node_modules/@lvce-editor/file-system-process/dist/index.js', 7)
  expect(url.startsWith('data:text/javascript,')).toBe(true)
  const code = decodeURIComponent(url.slice('data:text/javascript,'.length))
  const imports = Array.from(code.matchAll(importRegex), (match) => JSON.parse(match[1]))
  expect(imports.length).toBe(3)
  expect(decodeURIComponent(imports[0])).toContain('.enter(7)')
  expect(imports[1]).toBe('file:///app/node_modules/@lvce-editor/file-system-process/dist/index.js?lvceHelper=7')
  expect(decodeURIComponent(imports[2])).toContain('.leave(7)')
})

// Jest's module loader does not evaluate imports of data: URL modules in
// order, so the real loading is tested in a separate Node process.
const runScenario = async (scenario: string): Promise<any> => {
  const scriptPath = join(root, `scenario-${Math.random().toString(36).slice(2)}.mjs`)
  const modulePath = join(import.meta.dirname, '..', 'src', 'parts', 'InProcessHelper', 'InProcessHelper.ts')
  await writeFile(
    scriptPath,
    `import { EventEmitter } from 'node:events'
import * as InProcessHelper from ${JSON.stringify(pathToFileURL(modulePath).href)}
const createParentPort = () => {
  const parentPort = new EventEmitter()
  parentPort.postMessage = (message) => parentPort.emit('reply', message)
  return parentPort
}
const reply = (parentPort, data) => {
  const promise = new Promise((resolve) => parentPort.once('reply', resolve))
  parentPort.emit('message', { data, ports: [] })
  return promise
}
const argv = process.argv
const result = {}
${scenario}
process.stdout.write(JSON.stringify(result))
`,
  )
  const { stdout } = await execFileAsync(process.execPath, ['--disable-warning=ExperimentalWarning', scriptPath], { env: { ...process.env, NODE_OPTIONS: '' } })
  return JSON.parse(stdout)
}

test('helpers see their own parent port and argv only while they are evaluated', async () => {
  const path = await writeHelper('a', helperSource)
  const result = await runScenario(`const path = ${JSON.stringify(path)}
const fileSystemPort = createParentPort()
const otherPort = createParentPort()
await Promise.all([
  InProcessHelper.load({ argv: [process.execPath, path, '--ipc-type=electron-utility-process', '--a'], parentPort: fileSystemPort, path }),
  InProcessHelper.load({ argv: [process.execPath, path, '--b'], parentPort: otherPort, path }),
])
result.argvRestored = process.argv === argv
result.hasParentPort = Object.hasOwn(process, 'parentPort')
result.fileSystem = await reply(fileSystemPort, 'hello')
result.other = await reply(otherPort, 'other')
`)
  expect(result.argvRestored).toBe(true)
  expect(result.hasParentPort).toBe(false)
  expect(result.fileSystem).toMatchObject({ argv: ['--ipc-type=electron-utility-process', '--a'], echo: 'hello' })
  expect(result.other).toMatchObject({ argv: ['--b'], echo: 'other' })
  // Each load, e.g. a restart, gets a new module instance.
  expect(result.fileSystem.instance).not.toBe(result.other.instance)
})

test('a helper which fails to evaluate rejects and restores the globals', async () => {
  const brokenPath = await writeHelper('broken', "process.parentPort.on('message', () => {})\nthrow new Error('broken helper')\n")
  const path = await writeHelper('after-broken', helperSource)
  const result = await runScenario(`try {
  await InProcessHelper.load({ argv: [process.execPath, ${JSON.stringify(brokenPath)}], parentPort: createParentPort(), path: ${JSON.stringify(brokenPath)} })
} catch (error) {
  result.error = error.message
}
result.argvRestored = process.argv === argv
result.hasParentPort = Object.hasOwn(process, 'parentPort')
// Later helpers still load.
const parentPort = createParentPort()
await InProcessHelper.load({ argv: [process.execPath, ${JSON.stringify(path)}, '--c'], parentPort, path: ${JSON.stringify(path)} })
result.reply = await reply(parentPort, 'x')
`)
  expect(result.error).toBe('broken helper')
  expect(result.argvRestored).toBe(true)
  expect(result.hasParentPort).toBe(false)
  expect(result.reply).toMatchObject({ argv: ['--c'], echo: 'x' })
})
