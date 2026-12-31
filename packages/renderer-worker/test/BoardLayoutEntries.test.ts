import { beforeEach, expect, jest, test } from '@jest/globals'

const getCommands = jest.fn<(...args: unknown[]) => Promise<unknown>>()

jest.unstable_mockModule('../src/parts/ExtensionHost/ExtensionHostCommands.js', () => ({ getCommands }))
jest.unstable_mockModule('../src/parts/GetAutoUpdateType/GetAutoUpdateType.js', () => ({ getAutoUpdateType: async () => 0 }))
jest.unstable_mockModule('../src/parts/MenuEntriesState/MenuEntriesState.js', () => ({ getAll: () => [] }))

const MenuEntries = await import('../src/parts/MenuEntries/MenuEntries.js')
const MenuEntriesRegistryState = await import('../src/parts/MenuEntriesRegistryState/MenuEntriesRegistryState.js')
const MenuItemFlags = await import('../src/parts/MenuItemFlags/MenuItemFlags.js')
const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')
const ViewletStates = await import('../src/parts/ViewletStates/ViewletStates.js')

const leaveBoardLayout = { id: 'Layout.leaveBoardLayout', label: 'View: Open IDE Layout' }
const menuId = 9998

beforeEach(() => {
  getCommands.mockReset()
  ViewletStates.reset()
})

test.each([
  ['Chat without a palette scope', { id: 'chat2.showIdeLayout' }, []],
  ['Chat with its own palette scope', { id: 'chat2.showIdeLayout', paletteScope: 'chat' }, [leaveBoardLayout]],
  ['the standalone Boards extension', { id: 'boards.showIdeLayout' }, []],
  ['no extension', { id: 'other.command' }, [leaveBoardLayout]],
])('the board layout offers one IDE command with %s', async (_name, command, expected) => {
  getCommands.mockResolvedValue({ commands: [command] })
  for (const sideBarView of ['boards.views.board', 'chat2.views.board']) {
    const state = { ...ViewletLayout.create(1), aiNativeLayout: true, sideBarView }
    expect(await ViewletLayout.getAllQuickPickMenuEntries(state)).toEqual(expected)
  }
})

test('the layout menu opens boards with the command of the installed extension', async () => {
  const entry = {
    args: ['chat2.showBoardLayout'],
    command: 'ExtensionHost.executeCommand',
    flags: MenuItemFlags.None,
    id: 'boardLayout',
    label: 'Board',
  }
  MenuEntriesRegistryState.register(menuId, { getMenuEntries: () => [entry] }, 'ActivityBar')
  const state = { uid: 1 }
  ViewletStates.set(1, { factory: {}, moduleId: 'ActivityBar', renderedState: state, state })

  getCommands.mockResolvedValue([{ id: 'boards.showBoardLayout' }])
  expect(await MenuEntries.getMenuEntries2(1, menuId)).toEqual([{ ...entry, args: ['boards.showBoardLayout'] }])
  getCommands.mockResolvedValue([{ id: 'chat2.showBoardLayout' }])
  expect(await MenuEntries.getMenuEntries2(1, menuId)).toEqual([entry])
  getCommands.mockResolvedValue([])
  expect(await MenuEntries.getMenuEntries2(1, menuId)).toEqual([{ ...entry, flags: MenuItemFlags.Disabled }])
})

test('reports the view which fills the window', () => {
  const state = { ...ViewletLayout.create(1), sideBarView: 'boards.views.board', secondarySideBarView: 'chat2.views.chat' }
  expect(ViewletLayout.getSideBarFocusModeView(state)).toBe('')
  expect(ViewletLayout.getSideBarFocusModeView({ ...state, sideBarFocusMode: true, sideBarFocusModeTarget: 'primary' })).toBe('boards.views.board')
  expect(ViewletLayout.getSideBarFocusModeView({ ...state, sideBarFocusMode: true, sideBarFocusModeTarget: 'secondary' })).toBe('chat2.views.chat')
})
