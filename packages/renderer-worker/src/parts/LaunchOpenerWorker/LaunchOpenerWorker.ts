import * as GetConfiguredWorkerUrl from '../GetConfiguredWorkerUrl/GetConfiguredWorkerUrl.ts'
import * as HandleIpc from '../HandleIpc/HandleIpc.js'
import * as IpcParent from '../IpcParent/IpcParent.js'
import * as IpcParentType from '../IpcParentType/IpcParentType.js'
import * as JsonRpc from '../JsonRpc/JsonRpc.js'
import { openerWorkerUrl } from '../OpenerWorkerUrl/OpenerWorkerUrl.js'
import * as Platform from '../Platform/Platform.js'

export const launchOpenerWorker = async () => {
  const configuredWorkerUrl = GetConfiguredWorkerUrl.getConfiguredWorkerUrl('develop.openerWorkerPath', openerWorkerUrl)
  const ipc = await IpcParent.create({
    method: IpcParentType.ModuleWorkerAndWorkaroundForChromeDevtoolsBug,
    name: 'Opener Worker',
    url: configuredWorkerUrl,
  })
  HandleIpc.handleIpc(ipc)
  await JsonRpc.invoke(ipc, 'Open.initialize', Platform.getPlatform())
  return ipc
}
