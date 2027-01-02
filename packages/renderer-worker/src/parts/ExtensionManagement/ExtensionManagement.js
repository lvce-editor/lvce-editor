import * as AssetDir from '../AssetDir/AssetDir.js'
import * as Command from '../Command/Command.js'
import * as ContextMenu from '../ContextMenu/ContextMenu.js'
import * as ExtensionManagementWorker from '../ExtensionManagementWorker/ExtensionManagementWorker.js'
import * as GlobalEventBus from '../GlobalEventBus/GlobalEventBus.js'
import * as ExtensionManifestStatus from '../ExtensionManifestStatus/ExtensionManifestStatus.js'
import * as ExtensionViewContext from '../ExtensionViewContext/ExtensionViewContext.js'
import * as GetActiveEditor from '../GetActiveEditor/GetActiveEditor.js'
import * as IconTheme from '../IconTheme/IconTheme.js'
import * as InstallExtension from '../InstallExtension/InstallExtension.js'
import * as MenuEntryId from '../MenuEntryId/MenuEntryId.js'
import * as Platform from '../Platform/Platform.js'
import * as PlatformType from '../PlatformType/PlatformType.js'
import * as SharedProcess from '../SharedProcess/SharedProcess.js'
import * as Workspace from '../Workspace/Workspace.js'

export const handleExtensionStatusUpdate = async () => {
  // TODO inform all viewlets
}

export const activateByEvent = (event, assetDir = AssetDir.assetDir, platform = Platform.getPlatform()) => {
  return ExtensionManagementWorker.invoke('Extensions.activateByEvent', event, assetDir, platform)
}

export const doInvalidateExtensionsCache = async () => {
  try {
    await ExtensionManagementWorker.invoke('Extensions.invalidateExtensionsCache')
  } catch {
    // ignore
  }
}

export const handleExtensionsCacheInvalidated = async (extensionId, disabled) => {
  try {
    const hasExtensionState = typeof extensionId === 'string' && typeof disabled === 'boolean'
    await Command.execute('KeyBindings.hydrate')
    await IconTheme.reload()
    await Command.execute('ColorTheme.reload')
    if (hasExtensionState) {
      await Command.execute('Layout.handleExtensionsChanged', extensionId, disabled)
    } else {
      await Command.execute('Layout.handleExtensionsChanged')
    }
  } catch {
    // ignore
  }
  try {
    await GetActiveEditor.updateAllDiagnostics()
  } catch {
    // Older editor workers do not expose a command for refreshing all diagnostics.
  }
}

// Sent by the extension management worker only when the state actually changes.
export const handleVsCodeCompatibilityChanged = async (active) => {
  await GlobalEventBus.emitEvent('extensionManagement.vscodeCompatibilityChanged', active === true)
}

// Reads the state without starting the worker: while it is not running, no VS Code compatibility is active.
export const getVsCodeCompatibility = async () => {
  if (!ExtensionManagementWorker.isCreated()) {
    return false
  }
  return ExtensionManagementWorker.invoke('Extensions.getVsCodeCompatibility')
}

export const handleViewContextChange = (uid, viewId, context) => {
  ExtensionViewContext.handleViewContextChange(uid, viewId, context)
}

export const showViewContextMenu = async (uid, viewId, menuId, x, y) => {
  await ContextMenu.show2(uid, MenuEntryId.ExtensionView, x, y, {
    menuId,
    viewId,
  })
}

export const install = async (id) => {
  await InstallExtension.install(id)
  doInvalidateExtensionsCache()
}

export const uninstall = async (id) => {
  await SharedProcess.invoke(/* ExtensionManagement.uninstall */ 'ExtensionManagement.uninstall', /* id */ id)
  doInvalidateExtensionsCache()
}

export const disable = async (id) => {
  try {
    if (Workspace.isTest()) {
      disabledIds = [...disabledIds, id]
    } else {
      await SharedProcess.invoke(/* ExtensionManagement.disable */ 'ExtensionManagement.disable', /* id */ id)
    }
    await doInvalidateExtensionsCache()
    return undefined
  } catch (error) {
    return error
  }
}

export const enable = async (id) => {
  try {
    if (Workspace.isTest()) {
      disabledIds = disabledIds.filter((existing) => existing !== id)
    } else {
      await SharedProcess.invoke(/* ExtensionManagement.enable */ 'ExtensionManagement.enable', /* id */ id)
    }
    await doInvalidateExtensionsCache()
    return undefined
  } catch (error) {
    return error
  }
}

export const enableExtension = (id) => {
  return ExtensionManagementWorker.invoke('Extensions.enable2', id, Platform.getPlatform())
}

export const getAllExtensions = async () => {
  if (Platform.getPlatform() === PlatformType.Web) {
    return []
  }
  return SharedProcess.invoke(/* ExtensionManagement.getAllExtensions */ 'ExtensionManagement.getAllExtensions')
}

export const getExtension = async (id) => {
  const allExtensions = await getAllExtensions()
  for (const extension of allExtensions) {
    if (extension.id === id) {
      return extension
    }
  }
  return undefined
}

let disabledIds = []

export const getExtension2 = async (id) => {
  const extension = await ExtensionManagementWorker.invoke('Extensions.getExtension', id, AssetDir.assetDir, Platform.getPlatform())
  if (disabledIds.includes(id)) {
    return {
      ...extension,
      disabled: true,
    }
  }
  // console.log({ extension, disabledIds, platform: Platform.getPlatform() })
  return extension
}

const isFulfilled = (result) => {
  return result.status === ExtensionManifestStatus.Resolved
}

const getValue = (result) => {
  return result.value
}

export const getWorkingExtensions = async () => {
  const allExtensions = await getAllExtensions()
  // @ts-ignore
  const fullFilledExtensions = allExtensions.filter(isFulfilled).map(getValue)
}

export const getExtensionsEtag = async () => {
  const etag = await SharedProcess.invoke('ExtensionManagement.getExtensionsEtag')
  return etag
}

export const getRunningExtensions = async () => {
  return ExtensionManagementWorker.invoke('Extensions.getRunningExtensions', AssetDir.assetDir, Platform.getPlatform())
}
