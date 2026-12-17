import { expect, test } from '@jest/globals'
import * as MenuEntriesSelection from '../src/parts/MenuEntriesSelection/MenuEntriesSelection.js'
import * as MenuItemFlags from '../src/parts/MenuItemFlags/MenuItemFlags.js'

test('getMenuEntries', () => {
  expect(MenuEntriesSelection.getMenuEntries()).toContainEqual({
    command: 'Editor.selectAll',
    flags: MenuItemFlags.None,
    id: 'selectAll',
    label: 'Select All',
  })
})
