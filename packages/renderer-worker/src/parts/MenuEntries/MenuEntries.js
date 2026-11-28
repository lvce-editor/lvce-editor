import * as AssetDir from '../AssetDir/AssetDir.js'
import * as ExtensionHostCommands from '../ExtensionHost/ExtensionHostCommands.js'
import * as MenuEntriesRegistryState from '../MenuEntriesRegistryState/MenuEntriesRegistryState.js'
import * as MenuItemFlags from '../MenuItemFlags/MenuItemFlags.js'
import * as Platform from '../Platform/Platform.js'
import { VError } from '../VError/VError.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

const getModule = (id) => {
  const module = MenuEntriesRegistryState.get(id)
  if (module) {
    return module
  }
  throw new Error(`menu entries for ${id} not found`)
}

export const getMenuEntries = async (id, ...args) => {
  try {
    const module = await getModule(id)
    // @ts-ignore
    const inject = module.inject || []
    const viewletStates = inject.map(ViewletStates.getState)
    return module.getMenuEntries(...viewletStates, ...args)
  } catch (error) {
    throw new VError(error, `Failed to load menu entries for id ${id}`)
  }
}

export const getMenuEntries2 = async (uid, menuId, ...args) => {
  try {
    const instance = ViewletStates.getByUid(uid)
    const module = MenuEntriesRegistryState.getForModuleId(menuId, instance?.moduleId)
    if (!module) {
      throw new Error(`menu entries for ${menuId} not found`)
    }
    // @ts-ignore
    const result = module.getMenuEntries(uid, ...args)
    if (instance?.moduleId !== ViewletModuleId.ActivityBar) {
      return result
    }
    const entries = await result
    if (!entries.some((entry) => entry.command === 'ExtensionHost.executeCommand')) {
      return entries
    }
    const commands = await ExtensionHostCommands.getCommands(AssetDir.assetDir, Platform.getPlatform())
    const commandIds = new Set(commands.map(({ id }) => id))
    return entries.map((entry) =>
      entry.command === 'ExtensionHost.executeCommand' && !commandIds.has(entry.args?.[0]) ? { ...entry, flags: MenuItemFlags.Disabled } : entry,
    )
  } catch (error) {
    throw new VError(error, `Failed to load menu entries for id ${menuId}`)
  }
}
