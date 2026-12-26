import { existsSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import * as BundleBuiltinSettings from '../BundleBuiltinSettings/BundleBuiltinSettings.ts'
import * as BundleInProcessWorkers from '../BundleInProcessWorkers/BundleInProcessWorkers.ts'
import * as BundleRendererProcessCached from '../BundleRendererProcessCached/BundleRendererProcessCached.ts'
import * as BundleRendererWorkerCached from '../BundleRendererWorkerCached/BundleRendererWorkerCached.ts'
import * as Copy from '../Copy/Copy.ts'
import * as CopyWorkerArtifacts from '../CopyWorkerArtifacts/CopyWorkerArtifacts.ts'
import * as JsonFile from '../JsonFile/JsonFile.ts'
import * as Logger from '../Logger/Logger.ts'
import * as Path from '../Path/Path.ts'
import * as PatchDialogWorkerProductName from '../PatchDialogWorkerProductName/PatchDialogWorkerProductName.ts'
import * as RemoveSourceMaps from '../RemoveSourceMaps/RemoveSourceMaps.ts'
import * as ValidateRendererProcessArtifacts from '../ValidateRendererProcessArtifacts/ValidateRendererProcessArtifacts.ts'

export const workersJsonPath = 'packages/renderer-worker/src/parts/Workers/Workers.json'

const stripLeadingSlash = (path) => {
  return path.startsWith('/') ? path.slice(1) : path
}

export const shouldCopyWorkerEntryOnly = ({ platform, workerId }) => {
  return platform === 'electron' && workerId === 'editor'
}

/**
 * The Electron app has no download cost for unused worker code, so it always
 * runs these workers inside the renderer worker to need fewer threads. Web and
 * server builds keep separate workers unless `--memory-optimized` is used.
 */
export const shouldBundleInProcessWorkers = ({ platform, memoryOptimized }) => {
  return platform === 'electron' || memoryOptimized
}

export const getWorkerSourcePath = (defaultPath) => {
  const sourcePath = stripLeadingSlash(defaultPath)
  if (existsSync(Path.absolute(sourcePath))) {
    return sourcePath
  }
  const hoistedPath = sourcePath.replace(/^packages\/renderer-worker\/node_modules\//, 'node_modules/')
  if (existsSync(Path.absolute(hoistedPath))) {
    return hoistedPath
  }
  return ''
}

const copyWorkers = async ({ product, toRoot, platform, workers }) => {
  for (const worker of workers) {
    if (worker.id === 'rendererWorker') {
      continue
    }
    const { defaultPath, productionPath } = worker
    if (!defaultPath || !productionPath) {
      continue
    }
    const from = getWorkerSourcePath(defaultPath)
    if (!from) {
      Logger.info(`[bundleWorkers] skipped missing worker artifact for ${worker.id}: ${defaultPath}`)
      continue
    }
    await CopyWorkerArtifacts.copyWorkerArtifacts({
      from,
      to: Path.join(toRoot, stripLeadingSlash(productionPath)),
      entryOnly: shouldCopyWorkerEntryOnly({ platform, workerId: worker.id }),
    })
    if (worker.id === 'editor') {
      // The editor entry dynamically imports chunks which import its exports.
      // Keep these modules available when static export combines the entry.
      for (const file of await readdir(Path.absolute(dirname(from)))) {
        if (file.endsWith('.js') && file !== worker.fileName) {
          await Copy.copyFile({ from: Path.join(dirname(from), file), to: Path.join(toRoot, dirname(stripLeadingSlash(productionPath)), file) })
        }
      }
    }
    if (worker.id === 'dialogWorker') {
      await PatchDialogWorkerProductName.patchDialogWorkerProductName({ product, toRoot })
    }
  }
}

export const bundleWorkers = async ({ commitHash, platform, assetDir, version, date, product, toRoot, iconThemeEtag, memoryOptimized = false }) => {
  const workers = await JsonFile.readJson(workersJsonPath)
  const rendererProcessCachePath = await BundleRendererProcessCached.bundleRendererProcessCached({
    commitHash,
    platform,
    assetDir,
  })
  await Copy.copy({
    from: rendererProcessCachePath,
    to: `${toRoot}/packages/renderer-process`,
    ignore: ['static'],
  })
  ValidateRendererProcessArtifacts.validateRendererProcessArtifacts({
    rendererProcessPath: `${toRoot}/packages/renderer-process`,
  })
  const rendererWorkerCachePath = await BundleRendererWorkerCached.bundleRendererWorkerCached({
    commitHash,
    platform,
    version,
    date,
    product,
    iconThemeEtag,
  })
  await Copy.copy({
    from: rendererWorkerCachePath,
    to: `${toRoot}/packages/renderer-worker`,
    ignore: ['static'],
  })

  await copyWorkers({ platform, product, toRoot, workers })
  if (shouldBundleInProcessWorkers({ platform, memoryOptimized })) {
    console.time('bundleInProcessWorkers')
    await BundleInProcessWorkers.bundleInProcessWorkers({
      toRoot,
      workers,
      extensionsPath: Path.absolute('extensions'),
      includeExtensions: memoryOptimized,
      getWorkerSourcePath: (worker) => {
        const sourcePath = getWorkerSourcePath(worker.defaultPath)
        return sourcePath ? Path.absolute(sourcePath) : ''
      },
    })
    console.timeEnd('bundleInProcessWorkers')
  }
  await BundleBuiltinSettings.bundleBuiltinSettings({ toRoot, workers })

  await Copy.copy({
    from: 'packages/shared-process/node_modules/@lvce-editor/preview-process/files/previewInjectedCode.js',
    to: `${toRoot}/js/preview-injected.js`,
  })

  await Copy.copyFile({
    from: 'packages/shared-process/node_modules/@lvce-editor/preload/src/index.js',
    to: Path.join(`${toRoot}/packages/preload`, 'dist', 'index.js'),
  })

  // Worker dist folders (e.g. packages/about-view-worker/dist) can ship sourceMappingURL
  // comments whose .map files are absent; DevTools then requests them and the CSP blocks them.
  await RemoveSourceMaps.removeSourceMappingUrls(`${toRoot}/packages`)
}
