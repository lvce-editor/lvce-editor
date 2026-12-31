import * as AssetDir from '../AssetDir/AssetDir.js'
import { getBoardLayoutCommand, isBoardLayoutCommand, isBoardView } from '../BoardLayout/BoardLayout.js'
import * as ExtensionHostCommands from '../ExtensionHost/ExtensionHostCommands.js'
import * as ExtensionManagement from '../ExtensionManagement/ExtensionManagement.js'
import * as I18NString from '../I18NString/I18NString.js'
import * as MenuEntriesRegistryState from '../MenuEntriesRegistryState/MenuEntriesRegistryState.js'
import * as MenuEntryId from '../MenuEntryId/MenuEntryId.js'
import * as MenuItemFlags from '../MenuItemFlags/MenuItemFlags.js'
import * as Platform from '../Platform/Platform.js'
import { VError } from '../VError/VError.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'

const chatExtensionId = 'builtin.chat-view-2'
const chatLayoutCommand = 'chat2.showAiNativeLayout'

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
    // The simple-browser-view worker owns the browser chrome theme; its host state is mirrored after each render.
    if (MenuEntryId.isSimpleBrowserChromeMenu(menuId) && instance?.state.hostState?.chromeTheme === 'light') {
      const [first, ...rest] = await result
      return first ? [{ ...first, useLightBrowserTheme: true }, ...rest] : []
    }
    if (instance?.moduleId !== ViewletModuleId.ActivityBar) {
      return result
    }
    const entries = await result
    if (!entries.some((entry) => entry.command === 'ExtensionHost.executeCommand')) {
      return entries
    }
    const commands = await ExtensionHostCommands.getCommands(AssetDir.assetDir, Platform.getPlatform())
    const commandIds = new Set(commands.map(({ id }) => id))
    const layout = ViewletStates.getInstance(ViewletModuleId.Layout, instance.state.applicationId)?.state
    const inBoardLayout = layout?.aiNativeLayout && isBoardView(layout.sideBarView)
    const availableEntries = entries.map((entry) => {
      if (entry.command !== 'ExtensionHost.executeCommand') {
        return entry
      }
      const command = entry.args?.[0]
      if (inBoardLayout && command === 'chat2.showIdeLayout') {
        return { ...entry, args: [], command: 'Layout.leaveBoardLayout' }
      }
      if (isBoardLayoutCommand(command)) {
        const boardCommand = getBoardLayoutCommand([...commandIds])
        return boardCommand ? { ...entry, args: [boardCommand] } : { ...entry, flags: MenuItemFlags.Disabled }
      }
      return commandIds.has(command) ? entry : { ...entry, flags: MenuItemFlags.Disabled }
    })
    if (availableEntries.some((entry) => entry.args?.[0] === chatLayoutCommand && entry.flags === MenuItemFlags.Disabled)) {
      const extension = await ExtensionManagement.getExtension2(chatExtensionId)
      if (extension?.disabled) {
        return [
          ...availableEntries,
          {
            args: [chatExtensionId],
            command: 'ExtensionManagement.enableExtension',
            flags: MenuItemFlags.None,
            id: 'enableChat2',
            label: I18NString.i18nString('Enable Chat 2'),
          },
        ]
      }
    }
    return availableEntries
  } catch (error) {
    throw new VError(error, `Failed to load menu entries for id ${menuId}`)
  }
}
