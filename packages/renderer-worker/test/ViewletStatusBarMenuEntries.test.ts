import { expect, test } from '@jest/globals'
import * as MenuEntryId from '../src/parts/MenuEntryId/MenuEntryId.js'
import * as MenuItemFlags from '../src/parts/MenuItemFlags/MenuItemFlags.js'
import * as ViewletStatusBarMenuEntries from '../src/parts/ViewletStatusBar/ViewletStatusBarMenuEntries.js'

test('getMenus', async () => {
  const menus = await ViewletStatusBarMenuEntries.getMenus()

  expect(menus).toHaveLength(1)
  expect(menus[0].id).toBe(MenuEntryId.StatusBar)
})

test('getMenuEntries', async () => {
  const menus = await ViewletStatusBarMenuEntries.getMenus()
  const result = menus[0].getMenuEntries(1)

  expect(result).toEqual([
    {
      command: 'Layout.hideStatusBar',
      flags: MenuItemFlags.None,
      id: 'hide-status-bar',
      label: 'Hide Status Bar',
    },
  ])
})

test('getMenuEntries includes item-specific context menu items and keeps the generic action', async () => {
  const menus = await ViewletStatusBarMenuEntries.getMenus()
  const result = menus[0].getMenuEntries(1, {
    contextMenuItems: [{ args: ['main'], command: 'git.checkout', id: 'switch-main', label: 'Switch to main branch' }],
  })

  expect(result).toEqual([
    { args: ['main'], command: 'git.checkout', flags: MenuItemFlags.None, id: 'switch-main', label: 'Switch to main branch' },
    { command: 'Layout.hideStatusBar', flags: MenuItemFlags.None, id: 'hide-status-bar', label: 'Hide Status Bar' },
  ])
})

test('getMenuEntries adds a checkable entry per status bar item between separators, keeping Hide Status Bar last', async () => {
  const menus = await ViewletStatusBarMenuEntries.getMenus()
  const result = menus[0].getMenuEntries(1, {
    contextMenuItems: [{ args: ['main'], command: 'git.checkout', id: 'switch-main', label: 'Switch to main branch' }],
    toggleItems: [
      { checked: true, id: 'git.showBranchPicker', label: 'main' },
      { checked: false, id: 'encoding', label: 'Encoding: UTF-8' },
    ],
  })

  expect(result).toEqual([
    { args: ['main'], command: 'git.checkout', flags: MenuItemFlags.None, id: 'switch-main', label: 'Switch to main branch' },
    { command: '', flags: MenuItemFlags.Separator, id: 'separator', label: '' },
    {
      args: ['git.showBranchPicker'],
      command: 'StatusBar.toggleItemVisibility',
      flags: MenuItemFlags.Checked,
      id: 'toggle-status-bar-item-git.showBranchPicker',
      label: 'main',
    },
    {
      args: ['encoding'],
      command: 'StatusBar.toggleItemVisibility',
      flags: MenuItemFlags.Unchecked,
      id: 'toggle-status-bar-item-encoding',
      label: 'Encoding: UTF-8',
    },
    { command: '', flags: MenuItemFlags.Separator, id: 'separator', label: '' },
    { command: 'Layout.hideStatusBar', flags: MenuItemFlags.None, id: 'hide-status-bar', label: 'Hide Status Bar' },
  ])
})
