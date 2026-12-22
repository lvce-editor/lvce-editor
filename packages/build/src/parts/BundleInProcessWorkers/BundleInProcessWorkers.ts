import { build, transform } from 'esbuild'
import { readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path'

// Electron builds and experimental memory optimized builds
// (`--memory-optimized`): these workers are bundled into the renderer worker
// file and run in the renderer worker realm. They communicate with message ports exactly like separate workers,
// see packages/renderer-worker/src/parts/InProcessWorker/InProcessWorker.ts.
export const inProcessWorkers: readonly { readonly id: string; readonly preloadId?: string }[] = [
  { id: 'problemsViewWorker' },
  { id: 'sourceControl' },
  { id: 'titleBar' },
  { id: 'cacheWorker' },
  { id: 'mainArea', preloadId: 'mainAreaWorker' },
  { id: 'panel' },
  { id: 'activityBar', preloadId: 'activityBarWorker' },
  { id: 'extensionManagementWorker', preloadId: 'extensionManagementWorker' },
  { id: 'editor', preloadId: 'editorWorker' },
  { id: 'statusBar', preloadId: 'statusBarWorker' },
  { id: 'iconThemeWorker', preloadId: 'iconThemeWorker' },
  { id: 'explorer' },
  { id: 'fileSystemWorker', preloadId: 'fileSystemWorker' },
  { id: 'textMeasurementWorker' },
  { id: 'syntaxHighlightingWorker', preloadId: 'syntaxHighlightingWorker' },
  { id: 'clipBoard' },
]

// Only in memory optimized builds: builtin isolated extensions which run in the
// renderer worker realm instead of in a separate Worker. Only first-party extensions are allowed here: the
// extension shares the realm of the renderer worker and its worker content
// security policy does not apply.
export const inProcessExtensions: readonly { readonly id: string }[] = [{ id: 'builtin.git' }]

export const rendererWorkerProductionPath = '/packages/renderer-worker/dist/rendererWorkerMain.js'

const registryKey = 'lvceInProcessWorkers'

const RE_TRAILING_EXPORT = /\nexport\s*\{[^}]*\};?\s*$/
const RE_MODULE_SYNTAX = /^(?:import|export)\b(?!\s*\()/m

interface WorkerInfo {
  readonly id: string
  readonly productionPath: string
}

const toPosix = (path: string): string => {
  return path.split(sep).join('/')
}

/**
 * Keeps `import.meta.url` pointing to the location where the worker file is
 * deployed, although the code now runs from the renderer worker file.
 */
const getImportMetaUrlReplacement = ({ path, sourceDir, productionPath }: { path: string; sourceDir: string; productionPath: string }): string => {
  const relativeToSourceDir = relative(sourceDir, path)
  if (relativeToSourceDir.startsWith('..') || isAbsolute(relativeToSourceDir)) {
    throw new Error(`Unreviewed import.meta.url outside of worker directory: ${path}`)
  }
  const deployedPath = posix.join(posix.dirname(productionPath), toPosix(relativeToSourceDir))
  let relativeUrl = posix.relative(posix.dirname(rendererWorkerProductionPath), deployedPath)
  if (!relativeUrl.startsWith('.')) {
    relativeUrl = `./${relativeUrl}`
  }
  return `new URL(${JSON.stringify(relativeUrl)}, import.meta.url).href`
}

export const toWorkerFactory = (code: string, id: string): string => {
  const withoutExports = code.replace(RE_TRAILING_EXPORT, '\n')
  if (RE_MODULE_SYNTAX.test(withoutExports)) {
    throw new Error(`Cannot bundle ${id} into the renderer worker: unexpected module syntax`)
  }
  // The block keeps top level declarations of the worker (e.g. `let self`)
  // from conflicting with the parameters which replace the worker globals.
  return `async (globalThis, self) => {\n{\n${withoutExports}\n}\n}`
}

export const bundleInProcessWorker = async ({
  id,
  sourcePath,
  productionPath,
}: {
  id: string
  sourcePath: string
  productionPath: string
}): Promise<string> => {
  // The bundler reports real paths, also when node_modules contains symlinks.
  const absoluteSourcePath = await realpath(resolve(sourcePath))
  const sourceDir = dirname(absoluteSourcePath)
  const result = await build({
    entryPoints: [absoluteSourcePath],
    bundle: true,
    // Dynamic imports of chunks are inlined, so each worker is one module instance.
    splitting: false,
    format: 'esm',
    platform: 'browser',
    target: 'esnext',
    write: false,
    minify: false,
    logLevel: 'silent',
    plugins: [
      {
        name: 'in-process-worker-import-meta-url',
        setup(api) {
          api.onLoad({ filter: /\.m?js$/ }, async ({ path }) => {
            let contents = await readFile(path, 'utf8')
            if (contents.includes('import.meta.url')) {
              contents = contents.replaceAll('import.meta.url', getImportMetaUrlReplacement({ path, sourceDir, productionPath }))
            }
            return { contents, loader: 'js' }
          })
        },
      },
    ],
  })
  if (result.warnings.length > 0) {
    throw new Error(`Unreviewed bundler warnings for ${id}: ${JSON.stringify(result.warnings)}`)
  }
  const [outputFile] = result.outputFiles
  return toWorkerFactory(outputFile.text, id)
}

export const getInProcessWorkersPrelude = (entries: readonly { path: string; preloadId?: string; factory: string }[]): string => {
  const items = entries.map(({ path, preloadId, factory }) => {
    return `  {\n    path: ${JSON.stringify(path)},\n    preloadId: ${JSON.stringify(preloadId || '')},\n    create: ${factory},\n  },`
  })
  return `globalThis.${registryKey} = [\n${items.join('\n')}\n];\n`
}

/**
 * The renderer worker with bundled workers contains the code of many workers.
 * Minifying it lowers the memory that V8 needs for the source and the
 * compiled code. Names are kept, because some code reads `constructor.name`.
 */
export const minifyRendererWorker = async (code: string): Promise<string> => {
  const result = await transform(code, {
    format: 'esm',
    keepNames: true,
    logLevel: 'silent',
    minify: true,
    target: 'esnext',
  })
  if (result.warnings.length > 0) {
    throw new Error(`Unreviewed minifier warnings for the renderer worker: ${JSON.stringify(result.warnings)}`)
  }
  return result.code
}

/**
 * Returns the path of the browser entry of an isolated builtin extension,
 * relative to the extensions folder.
 */
export const getExtensionEntryPath = (id: string, manifest: any): string => {
  if (!manifest || manifest.id !== id || manifest.isolated !== true || typeof manifest.browser !== 'string') {
    throw new Error(`Cannot run ${id} in the renderer worker: expected an isolated extension with a browser entry`)
  }
  const entryPath = posix.normalize(manifest.browser)
  if (entryPath.startsWith('..') || posix.isAbsolute(entryPath)) {
    throw new Error(`Cannot run ${id} in the renderer worker: invalid browser entry ${manifest.browser}`)
  }
  return posix.join(id, entryPath)
}

export const bundleInProcessWorkers = async ({
  toRoot,
  workers,
  getWorkerSourcePath,
  extensionsPath,
  includeExtensions,
}: {
  toRoot: string
  workers: readonly WorkerInfo[]
  getWorkerSourcePath: (worker: any) => string
  /** Folder with the builtin extensions, e.g. `extensions` */
  extensionsPath: string
  /** Whether to also run `inProcessExtensions` in the renderer worker */
  includeExtensions: boolean
}): Promise<void> => {
  const entries: { path: string; preloadId?: string; factory: string }[] = []
  for (const { id, preloadId } of inProcessWorkers) {
    const worker = workers.find((item) => item.id === id)
    if (!worker) {
      throw new Error(`Unknown in-process worker ${id}`)
    }
    const sourcePath = getWorkerSourcePath(worker)
    if (!sourcePath) {
      throw new Error(`Missing worker artifact for in-process worker ${id}`)
    }
    const factory = await bundleInProcessWorker({ id, sourcePath, productionPath: worker.productionPath })
    entries.push({ path: worker.productionPath, preloadId, factory })
  }
  const extensions = includeExtensions ? inProcessExtensions : []
  for (const { id } of extensions) {
    const manifest = JSON.parse(await readFile(join(extensionsPath, id, 'extension.json'), 'utf8'))
    const entryPath = getExtensionEntryPath(id, manifest)
    const productionPath = `/extensions/${entryPath}`
    const factory = await bundleInProcessWorker({ id, sourcePath: join(extensionsPath, entryPath), productionPath })
    entries.push({ path: productionPath, factory })
  }
  const rendererWorkerPath = `${toRoot}${rendererWorkerProductionPath}`
  const rendererWorkerCode = await readFile(rendererWorkerPath, 'utf8')
  await writeFile(rendererWorkerPath, await minifyRendererWorker(getInProcessWorkersPrelude(entries) + rendererWorkerCode))
}

const defaultPreloadWorkers = [
  'rendererWorker',
  'editorWorker',
  'syntaxHighlightingWorker',
  'extensionManagementWorker',
  'fileSystemWorker',
  'activityBarWorker',
  'mainAreaWorker',
  'statusBarWorker',
  'iconThemeWorker',
]

const inProcessPreloadIds = new Set(inProcessWorkers.map((worker) => worker.preloadId).filter(Boolean))

export const getRemainingPreloadWorkers = (preloadWorkers: readonly string[] | undefined): string[] => {
  const ids = Array.isArray(preloadWorkers) ? preloadWorkers : defaultPreloadWorkers
  return ids.filter((id) => !inProcessPreloadIds.has(id))
}

const RE_CONFIG = /(<script id="Config" type="application\/json">)([\s\S]*?)(<\/script>)/

/**
 * The renderer process must not precreate workers which now run inside the
 * renderer worker, otherwise they would still use separate threads.
 */
export const removeInProcessPreloadWorkersFromHtml = (html: string): string => {
  const match = html.match(RE_CONFIG)
  if (!match) {
    throw new Error('Missing runtime configuration')
  }
  const config = JSON.parse(match[2])
  const preloadWorkers = getRemainingPreloadWorkers(config.preloadWorkers)
  const json = JSON.stringify(preloadWorkers)
  const configText = match[2]
  const newConfigText = /"preloadWorkers"\s*:\s*\[[^\]]*\]/.test(configText)
    ? configText.replace(/"preloadWorkers"\s*:\s*\[[^\]]*\]/, () => `"preloadWorkers": ${json}`)
    : configText.replace(/\{/, () => `{ "preloadWorkers": ${json},`)
  JSON.parse(newConfigText)
  return html.replace(RE_CONFIG, (_all, start, _config, end) => `${start}${newConfigText}${end}`)
}

export const removeInProcessPreloadWorkers = async (htmlPaths: readonly string[]): Promise<void> => {
  for (const path of htmlPaths) {
    const html = await readFile(path, 'utf8')
    await writeFile(path, removeInProcessPreloadWorkersFromHtml(html))
  }
}
