import workers from '../../../../renderer-worker/src/parts/Workers/Workers.json' with { type: 'json' }
import * as FileSystem from '../FileSystem/FileSystem.ts'
import * as Path from '../Path/Path.ts'

interface Worker {
  readonly defaultPath: string
  readonly fileName: string
  readonly settingName: string
}

export interface LinkedWorkerPreference {
  readonly path: string
  readonly settingName: string
}

const rendererProcessPackageName = '@lvce-editor/renderer-process'

const rendererProcessSettingName = 'develop.rendererProcessPath'

const getPackageName = (worker: Worker): string => {
  const marker = '/node_modules/'
  const index = worker.defaultPath.indexOf(marker)
  if (index === -1) {
    return ''
  }
  const packagePath = worker.defaultPath.slice(index + marker.length)
  const parts = packagePath.split('/')
  return packagePath.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

const isRendererProcessWorker = (worker: Worker): boolean => {
  return getPackageName(worker) === rendererProcessPackageName
}

const rendererProcessWorkers = (workers as readonly Worker[]).filter(isRendererProcessWorker)

const workersByPackageName = new Map(
  (workers as readonly Worker[]).filter((worker) => !isRendererProcessWorker(worker)).map((worker) => [getPackageName(worker), worker]),
)

const getRendererProcessPreferences = async (mainPath: string): Promise<readonly LinkedWorkerPreference[]> => {
  const preferences: LinkedWorkerPreference[] = [
    {
      path: mainPath,
      settingName: rendererProcessSettingName,
    },
  ]
  const distPath = Path.dirname(mainPath)
  for (const worker of rendererProcessWorkers) {
    const workerPath = Path.join(distPath, worker.fileName)
    if (await FileSystem.exists(workerPath)) {
      preferences.push({
        path: workerPath,
        settingName: worker.settingName,
      })
    }
  }
  return preferences
}

export const getLinkedWorkerPreferences = async (path: string): Promise<readonly LinkedWorkerPreference[]> => {
  try {
    const packageJson = await FileSystem.readJson(Path.join(path, 'package.json'))
    if (typeof packageJson?.main !== 'string') {
      return []
    }
    const mainPath = Path.join(path, packageJson.main)
    if (packageJson.name === rendererProcessPackageName) {
      return await getRendererProcessPreferences(mainPath)
    }
    const worker = workersByPackageName.get(packageJson.name)
    if (!worker) {
      return []
    }
    return [
      {
        path: mainPath,
        settingName: worker.settingName,
      },
    ]
  } catch {
    return []
  }
}
