import * as Command from '../Command/Command.js'
import * as ElectronMenuItemFlags from '../ElectronMenuItemFlags/ElectronMenuItemFlags.js'
import * as ElectronMenuItemType from '../ElectronMenuItemType/ElectronMenuItemType.js'
import * as MenuEntries from '../MenuEntries/MenuEntries.js'
import * as MenuItemFlags from '../MenuItemFlags/MenuItemFlags.js'
import * as SharedProcess from '../SharedProcess/SharedProcess.js'

const convertMenuItem = (menuItem) => {
  const { flags, label, role } = menuItem
  switch (flags) {
    case MenuItemFlags.Separator:
      return {
        type: ElectronMenuItemFlags.Separator,
      }
    case MenuItemFlags.Disabled:
      return {
        enabled: false,
        label,
        ...(role ? { role } : {}),
      }
    case MenuItemFlags.Checked:
      return {
        checked: true,
        label,
        type: ElectronMenuItemType.Checkbox,
      }
    case MenuItemFlags.Unchecked:
      return {
        checked: false,
        label,
        type: ElectronMenuItemType.Checkbox,
      }
    default:
      return {
        label,
        ...(role ? { role } : {}),
      }
  }
}

const convertMenuItems = (menuItems) => {
  return menuItems.map(convertMenuItem)
}

const getItem = (items, label) => {
  for (const item of items) {
    if (item.label === label) {
      return item
    }
  }
  return undefined
}

/**
 * @deprecated
 */
export const openContextMenu = async (x, y, id, ...args) => {
  const entries = await MenuEntries.getMenuEntries(id, ...args)
  const electronMenuItems = convertMenuItems(entries)
  const event = await SharedProcess.invoke('ElectronContextMenu.openContextMenu', electronMenuItems, x, y)
  if (event.type === 'close') {
    return
  }
  const item = getItem(entries, event.data)
  if (!item || item.flags === MenuItemFlags.Disabled) {
    return
  }
  const commandArgs = item.args || []
  await Command.execute(item.command, ...commandArgs)
}

export const openContextMenu2 = async (x, y, uid, menuId, ...args) => {
  const entries = await MenuEntries.getMenuEntries2(uid, menuId, ...args)
  const electronMenuItems = convertMenuItems(entries)
  const event = await SharedProcess.invoke('ElectronContextMenu.openContextMenu', electronMenuItems, x, y)
  if (event.type === 'close') {
    return
  }
  const item = getItem(entries, event.data)
  if (!item || item.flags === MenuItemFlags.Disabled) {
    return
  }
  const commandArgs = item.args || []
  await Command.execute(item.command, ...commandArgs)
}

export const openBrowserContextMenu = async (x, y, entries, browserViewId) => {
  const event = await SharedProcess.invoke('ElectronContextMenu.openContextMenu', convertMenuItems(entries), x, y, browserViewId)
  if (event.type === 'close') return
  const item = getItem(entries, event.data)
  // Native editing actions have already executed against the captured WebContents.
  if (!item || item.role || item.flags === MenuItemFlags.Disabled || !item.command) return
  await Command.execute(item.command, ...(item.args || []))
}
