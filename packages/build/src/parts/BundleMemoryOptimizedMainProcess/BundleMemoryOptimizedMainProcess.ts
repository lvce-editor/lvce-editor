import { build } from 'esbuild'
import { mkdir, readFile, realpath } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'

// Experimental memory optimized build (`--memory-optimized`): bundles the
// main process and the shared process into one file. When the main process
// forks the shared process, the shared process starts inside the main process
// instead (see packages/shared-process/src/parts/InProcessSharedProcess).
//
// The main process and the startup module graph of the shared process are in
// the entry file. Modules which the shared process loads on demand stay in
// lazily loaded chunks next to it, so that they and their npm dependencies are
// only loaded when needed, as in the separate shared process.
//
// The file is placed inside the shared process package so that the external
// npm dependencies of the shared process resolve exactly as before. It is
// at the same depth as the main process file, so paths relative to the main
// process file (e.g. the application root) are unchanged as well.
export const memoryOptimizedMainProcessDir = 'packages/shared-process/dist-memory-optimized'

export const memoryOptimizedMainProcessPath = `${memoryOptimizedMainProcessDir}/mainProcessMain.js`

const mainProcessPath = 'packages/main-process/dist/mainProcessMain.js'

const inProcessSharedProcessPath = 'packages/shared-process/src/parts/InProcessSharedProcess/InProcessSharedProcess.js'

const sharedProcessMainPath = 'packages/shared-process/src/parts/Main/Main.js'

const memoryOptimizedFlagsPath = 'packages/shared-process/src/parts/MemoryOptimizedFlags/MemoryOptimizedFlags.js'

const mainProcessMemoryReducerPath = 'packages/shared-process/src/parts/MainProcessMemoryReducer/MainProcessMemoryReducer.js'

const entryModuleId = 'lvce-memory-optimized-main-process'

const installModuleId = 'lvce-install-in-process-shared-process'

const toImportPath = (path: string): string => {
  return path.split(sep).join('/')
}

// Imports are evaluated in order: the fork hook is installed before the
// main process code runs.
export const getEntryCode = ({ mainProcess }: { mainProcess: string }): string => {
  return `import ${JSON.stringify(installModuleId)}
import ${JSON.stringify(toImportPath(mainProcess))}
`
}

export const getInstallCode = ({
  inProcessSharedProcess,
  sharedProcessMain,
  memoryOptimizedFlags,
  mainProcessMemoryReducer,
}: {
  inProcessSharedProcess: string
  sharedProcessMain: string
  memoryOptimizedFlags: string
  mainProcessMemoryReducer: string
}): string => {
  return `import { app, MessageChannelMain, utilityProcess } from 'electron'
import { getHeapStatistics, setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import * as InProcessSharedProcess from ${JSON.stringify(toImportPath(inProcessSharedProcess))}
import * as MainProcessMemoryReducer from ${JSON.stringify(toImportPath(mainProcessMemoryReducer))}
import * as MemoryOptimizedFlags from ${JSON.stringify(toImportPath(memoryOptimizedFlags))}
import * as SharedProcessMain from ${JSON.stringify(toImportPath(sharedProcessMain))}

MemoryOptimizedFlags.apply({ commandLine: app.commandLine, setFlagsFromString })
MainProcessMemoryReducer.install({ app, getHeapStatistics, runInNewContext, setFlagsFromString })
InProcessSharedProcess.install(utilityProcess, (options) => SharedProcessMain.main(options), { MessageChannelMain })
`
}

/**
 * Keeps `import.meta.url` pointing to the original file location, so that paths
 * computed from it stay the same after the files are combined.
 */
export const getImportMetaUrlReplacement = (outdir: string, path: string): string => {
  const originalRelative = relative(outdir, path).split(sep).join('/')
  return `new URL(${JSON.stringify(originalRelative)}, import.meta.url).href`
}

export const bundleMemoryOptimizedMainProcess = async (appPath: string): Promise<string> => {
  const root = await realpath(resolve(appPath))
  const outfile = join(root, memoryOptimizedMainProcessPath)
  const outdir = dirname(outfile)
  // The bundler resolves the entry imports from this directory, so it must exist.
  await mkdir(outdir, { recursive: true })
  const result = await build({
    entryPoints: [{ in: entryModuleId, out: 'mainProcessMain' }],
    outdir,
    entryNames: '[name]',
    chunkNames: '[name]-[hash]',
    bundle: true,
    splitting: true,
    platform: 'node',
    format: 'esm',
    target: 'esnext',
    packages: 'external',
    external: ['electron'],
    minify: false,
    keepNames: true,
    treeShaking: false,
    logLevel: 'silent',
    plugins: [
      {
        name: 'preserve-original-module-url',
        setup(api) {
          api.onResolve({ filter: new RegExp(`^(${entryModuleId}|${installModuleId})$`) }, ({ path }) => {
            return { path, namespace: path }
          })
          api.onLoad({ filter: /.*/, namespace: entryModuleId }, () => {
            return {
              contents: getEntryCode({
                mainProcess: join(root, mainProcessPath),
              }),
              resolveDir: outdir,
              loader: 'js',
            }
          })
          api.onLoad({ filter: /.*/, namespace: installModuleId }, () => {
            return {
              contents: getInstallCode({
                inProcessSharedProcess: join(root, inProcessSharedProcessPath),
                sharedProcessMain: join(root, sharedProcessMainPath),
                memoryOptimizedFlags: join(root, memoryOptimizedFlagsPath),
                mainProcessMemoryReducer: join(root, mainProcessMemoryReducerPath),
              }),
              resolveDir: outdir,
              loader: 'js',
            }
          })
          api.onLoad({ filter: /\.js$/ }, async ({ path }) => {
            let contents = await readFile(path, 'utf8')
            if (contents.includes('import.meta.url')) {
              contents = contents.replaceAll('import.meta.url', getImportMetaUrlReplacement(outdir, path))
            }
            return { contents, loader: 'js' }
          })
        },
      },
    ],
  })
  if (result.warnings.length > 0) {
    throw new Error(`Unreviewed memory optimized main process bundler warnings: ${JSON.stringify(result.warnings)}`)
  }
  return memoryOptimizedMainProcessPath
}
