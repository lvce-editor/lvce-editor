import * as InProcessWorker from '../InProcessWorker/InProcessWorker.ts'
import * as IpcState from '../IpcState/IpcState.js'
import * as RuntimeConfig from '../RuntimeConfig/RuntimeConfig.ts'

export const shouldUsePreloadedWorker = (workerId: string): boolean => {
  if (!IpcState.getConfig()) {
    return false
  }
  if (InProcessWorker.isPreloadDisabled(workerId)) {
    return false
  }
  const { preloadWorkers } = RuntimeConfig.runtimeConfig
  return !Array.isArray(preloadWorkers) || preloadWorkers.includes(workerId)
}
