import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@jest/globals'
import * as BundleInProcessWorkers from '../src/parts/BundleInProcessWorkers/BundleInProcessWorkers.ts'

const evaluateFactory = (factory: string, rendererWorkerUrl: string): any => {
  return new Function('rendererWorkerUrl', `return ${factory.replaceAll('import.meta.url', 'rendererWorkerUrl')}`)(rendererWorkerUrl)
}

test('the merged workers match the card scope', () => {
  expect(BundleInProcessWorkers.inProcessWorkers.map((worker) => worker.id)).toEqual([
    'problemsViewWorker',
    'sourceControl',
    'titleBar',
    'cacheWorker',
    'mainArea',
    'panel',
    'activityBar',
    'extensionManagementWorker',
    'editor',
    'statusBar',
    'iconThemeWorker',
    'explorer',
    'fileSystemWorker',
    'textMeasurementWorker',
    'syntaxHighlightingWorker',
    'clipBoard',
  ])
})

test('toWorkerFactory removes the trailing exports and rejects other module syntax', () => {
  const factory = BundleInProcessWorkers.toWorkerFactory('const a = 1;\nexport {\n  a\n};\n', 'test')
  expect(factory).toBe('async (globalThis, self) => {\n{\nconst a = 1;\n\n}\n}')
  expect(() => BundleInProcessWorkers.toWorkerFactory("import x from 'x'\nx()\n", 'test')).toThrow('unexpected module syntax')
  expect(BundleInProcessWorkers.toWorkerFactory("const load = () => import('./x.js')\n", 'test')).toContain('import(')
})

test('bundleInProcessWorker inlines chunks and keeps the deployed import.meta.url', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lvce-in-process-worker-'))
  try {
    const dist = join(root, 'node_modules', '@lvce-editor', 'test-worker', 'dist')
    await mkdir(dist, { recursive: true })
    await writeFile(join(dist, 'chunk.js'), 'export const value = 42\n')
    await writeFile(
      join(dist, 'testWorkerMain.js'),
      `export const state = { value: 0 }
const { value } = await import('./chunk.js')
let self = 'shadowed'
state.value = value
globalThis.postMessage({ value, url: import.meta.url, self })
`,
    )
    const factory = await BundleInProcessWorkers.bundleInProcessWorker({
      id: 'testWorker',
      sourcePath: join(dist, 'testWorkerMain.js'),
      productionPath: '/packages/test-worker/dist/testWorkerMain.js',
    })
    expect(factory).not.toContain('export {')
    expect(factory).toContain('new URL("../../test-worker/dist/testWorkerMain.js", import.meta.url).href')
    const messages: any[] = []
    const scope = {
      postMessage(message: any): void {
        messages.push(message)
      },
    }
    await evaluateFactory(factory, 'http://localhost/abc/packages/renderer-worker/dist/rendererWorkerMain.js')(scope, scope)
    expect(messages).toEqual([{ value: 42, url: 'http://localhost/abc/packages/test-worker/dist/testWorkerMain.js', self: 'shadowed' }])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('bundleInProcessWorkers prepends the worker registry to the minified renderer worker', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lvce-in-process-workers-'))
  try {
    const toRoot = join(root, 'out')
    await mkdir(join(toRoot, 'packages', 'renderer-worker', 'dist'), { recursive: true })
    await writeFile(join(toRoot, 'packages', 'renderer-worker', 'dist', 'rendererWorkerMain.js'), 'console.log("renderer worker")\n')
    const workers: { id: string; productionPath: string }[] = []
    for (const { id } of BundleInProcessWorkers.inProcessWorkers) {
      const dist = join(root, id)
      await mkdir(dist, { recursive: true })
      await writeFile(join(dist, 'main.js'), `globalThis.postMessage(${JSON.stringify(id)})\n`)
      workers.push({ id, productionPath: `/packages/${id}/dist/main.js` })
    }
    const extensionsPath = join(root, 'extensions')
    await mkdir(join(extensionsPath, 'builtin.git', 'dist'), { recursive: true })
    await writeFile(
      join(extensionsPath, 'builtin.git', 'extension.json'),
      JSON.stringify({ id: 'builtin.git', browser: 'dist/gitMain.js', isolated: true }),
    )
    await writeFile(
      join(extensionsPath, 'builtin.git', 'dist', 'gitMain.js'),
      `const activate = async () => {
  globalThis.postMessage(new URL('../git-worker/dist/gitWorkerMain.js', import.meta.url).href)
}
await activate()
export { activate }
`,
    )
    await BundleInProcessWorkers.bundleInProcessWorkers({
      toRoot,
      workers,
      extensionsPath,
      includeExtensions: true,
      getWorkerSourcePath: (worker) => join(root, worker.id, 'main.js'),
    })
    const content = await readFile(join(toRoot, 'packages', 'renderer-worker', 'dist', 'rendererWorkerMain.js'), 'utf8')
    const scope: any = {}
    const logs: string[] = []
    const rendererWorkerUrl = 'http://localhost/abc/packages/renderer-worker/dist/rendererWorkerMain.js'
    new Function('globalThis', 'console', content.replaceAll('import.meta.url', JSON.stringify(rendererWorkerUrl)))(scope, {
      log: (message: string) => logs.push(message),
    })
    expect(logs).toEqual(['renderer worker'])
    expect(scope.lvceInProcessWorkers.map(({ path, preloadId }: any) => ({ path, preloadId }))).toEqual([
      ...BundleInProcessWorkers.inProcessWorkers.map(({ id, preloadId }) => ({ path: `/packages/${id}/dist/main.js`, preloadId: preloadId || '' })),
      { path: '/extensions/builtin.git/dist/gitMain.js', preloadId: '' },
    ])
    const messages: string[] = []
    const workerScope = { postMessage: (message: string) => messages.push(message) }
    await scope.lvceInProcessWorkers[0].create(workerScope, workerScope)
    expect(messages).toEqual(['problemsViewWorker'])
    // Relative urls of the extension resolve to the deployed extension files.
    const gitMessages: string[] = []
    const gitScope = { postMessage: (message: string) => gitMessages.push(message) }
    await scope.lvceInProcessWorkers.at(-1).create(gitScope, gitScope)
    expect(gitMessages).toEqual(['http://localhost/abc/extensions/builtin.git/git-worker/dist/gitWorkerMain.js'])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('bundleInProcessWorkers keeps extensions separate without includeExtensions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lvce-in-process-workers-'))
  try {
    const rendererWorkerPath = join(root, 'packages', 'renderer-worker', 'dist', 'rendererWorkerMain.js')
    await mkdir(join(root, 'packages', 'renderer-worker', 'dist'), { recursive: true })
    await writeFile(rendererWorkerPath, '')
    const workerPath = join(root, 'worker.js')
    await writeFile(workerPath, 'globalThis.postMessage("ready")\n')
    await BundleInProcessWorkers.bundleInProcessWorkers({
      toRoot: root,
      workers: BundleInProcessWorkers.inProcessWorkers.map(({ id }) => ({ id, productionPath: `/packages/${id}/dist/main.js` })),
      extensionsPath: '/does-not-exist/extensions',
      includeExtensions: false,
      getWorkerSourcePath: () => workerPath,
    })
    const scope: any = {}
    new Function('globalThis', await readFile(rendererWorkerPath, 'utf8'))(scope)
    expect(scope.lvceInProcessWorkers.map(({ path }: any) => path)).toEqual(
      BundleInProcessWorkers.inProcessWorkers.map(({ id }) => `/packages/${id}/dist/main.js`),
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('bundleInProcessWorkers fails for missing worker artifacts', async () => {
  await expect(
    BundleInProcessWorkers.bundleInProcessWorkers({
      toRoot: '/does-not-exist',
      workers: BundleInProcessWorkers.inProcessWorkers.map(({ id }) => ({ id, productionPath: `/packages/${id}/main.js` })),
      extensionsPath: '/does-not-exist/extensions',
      includeExtensions: true,
      getWorkerSourcePath: () => '',
    }),
  ).rejects.toThrow('Missing worker artifact for in-process worker problemsViewWorker')
})

test('only first-party isolated builtin extensions run in the renderer worker', () => {
  expect(BundleInProcessWorkers.inProcessExtensions.map((extension) => extension.id)).toEqual(['builtin.git'])
})

test('getExtensionEntryPath', () => {
  expect(BundleInProcessWorkers.getExtensionEntryPath('builtin.git', { id: 'builtin.git', browser: 'dist/gitMain.js', isolated: true })).toBe(
    'builtin.git/dist/gitMain.js',
  )
  expect(
    BundleInProcessWorkers.getExtensionEntryPath('builtin.git', { id: 'builtin.git', browser: './dist/../dist/gitMain.js', isolated: true }),
  ).toBe('builtin.git/dist/gitMain.js')
  // Extensions which are not isolated run in the extension host worker.
  expect(() => BundleInProcessWorkers.getExtensionEntryPath('builtin.git', { id: 'builtin.git', browser: 'dist/gitMain.js' })).toThrow(
    'expected an isolated extension',
  )
  expect(() => BundleInProcessWorkers.getExtensionEntryPath('builtin.git', { id: 'other', browser: 'dist/gitMain.js', isolated: true })).toThrow(
    'expected an isolated extension',
  )
  expect(() => BundleInProcessWorkers.getExtensionEntryPath('builtin.git', { id: 'builtin.git', browser: '../x.js', isolated: true })).toThrow(
    'invalid browser entry',
  )
})

test('getRemainingPreloadWorkers keeps workers which still run in their own thread', () => {
  expect(BundleInProcessWorkers.getRemainingPreloadWorkers(undefined)).toEqual(['rendererWorker'])
  expect(BundleInProcessWorkers.getRemainingPreloadWorkers(['rendererWorker', 'mainAreaWorker', 'customWorker'])).toEqual([
    'rendererWorker',
    'customWorker',
  ])
})

test('removeInProcessPreloadWorkersFromHtml updates the runtime configuration', () => {
  const html = `<html>
  <head>
    <script id="Config" type="application/json">
      {
        "assetDir": "/abc",
        "preloadWorkers": ["rendererWorker", "editorWorker", "customWorker"]
      }
    </script>
  </head>
</html>`
  const result = BundleInProcessWorkers.removeInProcessPreloadWorkersFromHtml(html)
  const config = JSON.parse(result.match(/<script id="Config" type="application\/json">([\s\S]*?)<\/script>/)![1])
  expect(config).toEqual({ assetDir: '/abc', preloadWorkers: ['rendererWorker', 'customWorker'] })
  const withoutList = BundleInProcessWorkers.removeInProcessPreloadWorkersFromHtml(
    '<script id="Config" type="application/json">{"assetDir":"/abc"}</script>',
  )
  expect(JSON.parse(withoutList.match(/>(.*)</)![1]).preloadWorkers).toEqual(['rendererWorker'])
  expect(() => BundleInProcessWorkers.removeInProcessPreloadWorkersFromHtml('<html></html>')).toThrow('Missing runtime configuration')
})

test('minifyRendererWorker keeps names of classes and functions', async () => {
  const code = await BundleInProcessWorkers.minifyRendererWorker(
    'class CommandNotFoundError extends Error {}\nconst handleMessage = () => {}\nglobalThis.result = [new CommandNotFoundError().constructor.name, handleMessage.name]\n',
  )
  const scope: any = {}
  new Function('globalThis', code)(scope)
  expect(scope.result).toEqual(['CommandNotFoundError', 'handleMessage'])
  expect(code).not.toContain('class CommandNotFoundError extends Error {}')
})
