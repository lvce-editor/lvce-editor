import * as MenuEntryId from '../MenuEntryId/MenuEntryId.js'
import * as MenuEntrySeparator from '../MenuEntrySeparator/MenuEntrySeparator.js'
import * as MenuItemFlags from '../MenuItemFlags/MenuItemFlags.js'

/**
 * @typedef {object} StatusBarContextMenuItem
 * @property {string} command
 * @property {string} id
 * @property {string} label
 * @property {readonly unknown[]} [args]
 */

/**
 * @typedef {object} StatusBarToggleItem
 * @property {boolean} checked
 * @property {string} id
 * @property {string} label
 */

export const menus = [
  {
    id: MenuEntryId.StatusBar,
    /**
     * @param {number} uid
     * @param {{ contextMenuItems?: readonly StatusBarContextMenuItem[], toggleItems?: readonly StatusBarToggleItem[] }} [props]
     */
    getMenuEntries(uid, { contextMenuItems = [], toggleItems = [] } = {}) {
      const contributedEntries = contextMenuItems.map((item) => ({
        ...item,
        flags: MenuItemFlags.None,
      }))
      // One checkable entry per status bar item; checking it shows the item again.
      const toggleEntries = toggleItems.map((item) => ({
        args: [item.id],
        command: 'StatusBar.toggleItemVisibility',
        flags: item.checked ? MenuItemFlags.Checked : MenuItemFlags.Unchecked,
        id: `toggle-status-bar-item-${item.id}`,
        label: item.label,
      }))
      const separatorBeforeToggles = contributedEntries.length > 0 && toggleEntries.length > 0 ? [MenuEntrySeparator.menuEntrySeparator] : []
      const separatorBeforeHide = toggleEntries.length > 0 ? [MenuEntrySeparator.menuEntrySeparator] : []
      return [
        ...contributedEntries,
        ...separatorBeforeToggles,
        ...toggleEntries,
        ...separatorBeforeHide,
        {
          command: 'Layout.hideStatusBar',
          flags: MenuItemFlags.None,
          id: 'hide-status-bar',
          label: 'Hide Status Bar',
        },
      ]
    },
  },
]

export const getMenus = async () => {
  return menus
}
