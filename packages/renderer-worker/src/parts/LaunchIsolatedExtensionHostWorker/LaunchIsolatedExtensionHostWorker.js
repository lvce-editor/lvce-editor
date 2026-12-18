import * as ContentSecurityPolicy from '../ContentSecurityPolicy/ContentSecurityPolicy.js'
import * as GetExtensionWorkerMemoryUsage from '../GetExtensionWorkerMemoryUsage/GetExtensionWorkerMemoryUsage.js'
import * as Id from '../Id/Id.js'
import * as InProcessWorker from '../InProcessWorker/InProcessWorker.ts'
import * as IpcTrace from '../IpcTrace/IpcTrace.js'
import * as Platform from '../Platform/Platform.js'
import * as PlatformType from '../PlatformType/PlatformType.js'
import * as RendererProcess from '../RendererProcess/RendererProcess.js'
import * as RendererProcessIpcParentType from '../RendererProcessIpcParentType/RendererProcessIpcParentType.js'

const workers = new Map()

const assertCurrent = (extensionId, worker) => {
  if (workers.get(extensionId) !== worker) {
    throw new Error(`Extension worker launch canceled: ${extensionId}`)
  }
}

export const launchIsolatedExtensionHostWorker = async (port, extensionId, url, workerName = '', contentSecurityPolicy = '') => {
  if (workers.has(extensionId)) {
    throw new Error(`Extension worker already exists: ${extensionId}`)
  }
  const suffix = extensionId ? `: ${extensionId}` : ''
  const fallbackName = Platform.getPlatform() === PlatformType.Electron ? `Extension API (Electron)${suffix}` : `Extension API${suffix}`
  const name = workerName || fallbackName
  const id = Id.create()
  /** @type {{ id: number, url: string, starting: boolean, inProcess: boolean, port: any }} */
  const worker = { id, url, starting: false, inProcess: false, port: undefined }
  workers.set(extensionId, worker)
  try {
    if (contentSecurityPolicy) {
      const pathName = new URL(url, 'http://localhost').pathname
      await ContentSecurityPolicy.set(pathName, contentSecurityPolicy)
    }
    assertCurrent(extensionId, worker)
    const workerPort = await IpcTrace.maybeCreateProxy({
      id,
      name,
      port,
      traceId: extensionId,
    })
    if (workers.get(extensionId) !== worker) {
      workerPort.close?.()
      assertCurrent(extensionId, worker)
    }
    // Only defined in the experimental memory optimized build, for selected
    // builtin extensions. They run in this realm instead of a separate worker.
    const inProcessWorker = InProcessWorker.getEntry(url)
    if (inProcessWorker) {
      worker.inProcess = true
      worker.port = workerPort
      await InProcessWorker.launch({ entry: inProcessWorker, name, port: workerPort })
      assertCurrent(extensionId, worker)
      return
    }
    worker.starting = true
    await RendererProcess.invokeAndTransfer('IpcParent.create', {
      method: RendererProcessIpcParentType.ModuleWorkerWithMessagePort,
      name,
      parentName: 'Extension Management Worker',
      port: workerPort,
      raw: true,
      url,
      id,
    })
    assertCurrent(extensionId, worker)
  } catch (error) {
    if (workers.get(extensionId) === worker) {
      workers.delete(extensionId)
    }
    port.close?.()
    if (worker.starting) {
      // Creation can finish after disposal; only terminate this launch's numeric
      // id, never a replacement that happens to share the extension id.
      await RendererProcess.invoke('IpcParent.dispose', id)
    }
    throw error
  }
}

export const getMemoryUsage = async (extensionId) => {
  const worker = workers.get(extensionId)
  const workerUrl = worker?.url
  // An extension in this realm has no memory measurement of its own.
  if (typeof workerUrl !== 'string' || worker.inProcess) {
    return 0
  }
  const measurement = await RendererProcess.invoke('Performance.measureUserAgentSpecificMemory')
  return GetExtensionWorkerMemoryUsage.getExtensionWorkerMemoryUsage(measurement, workerUrl)
}

export const disposeIsolatedExtensionHostWorker = async (extensionId) => {
  const worker = workers.get(extensionId)
  if (!worker) {
    return
  }
  workers.delete(extensionId)
  if (worker.inProcess) {
    // The code of an extension in this realm can't be terminated, closing its
    // port disconnects it.
    worker.port?.close?.()
    return
  }
  if (worker.starting) {
    await RendererProcess.invoke('IpcParent.dispose', worker.id)
  }
}

export const clear = () => {
  workers.clear()
}
