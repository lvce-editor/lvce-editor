import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/Command/Command.js', () => ({ execute: jest.fn() }))
jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => ({ getInstance: jest.fn() }))

const Command = await import('../src/parts/Command/Command.js')
const ViewletStates = await import('../src/parts/ViewletStates/ViewletStates.js')
const ReopenWithTextEditor = await import('../src/parts/ReopenWithTextEditor/ReopenWithTextEditor.ts')

const layout = {
  groups: [{ tabs: [{ editorUid: 1 }] }, { tabs: [{ editorUid: 2 }, { editorUid: 3 }] }],
}

beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(ViewletStates.getInstance).mockReturnValue({ factory: { getComponentState: async () => ({ layout }) }, state: {} })
})

test('selects the tab of the editor before reopening it', async () => {
  await ReopenWithTextEditor.reopenWithTextEditor(3)

  expect(jest.mocked(Command.execute).mock.calls).toEqual([
    ['Main.selectTab', 1, 1],
    ['Main.reopenEditorWith', 'editor'],
  ])
})

test('targets the application that owns the editor', async () => {
  await ReopenWithTextEditor.reopenWithTextEditor(1, 'app')

  expect(ViewletStates.getInstance).toHaveBeenCalledWith('Main', 'app')
  expect(jest.mocked(Command.execute).mock.calls).toEqual([
    ['Application.execute', 'app', 'Main.selectTab', 0, 0],
    ['Application.execute', 'app', 'Main.reopenEditorWith', 'editor'],
  ])
})

test('does not reopen another editor when the tab is gone', async () => {
  await ReopenWithTextEditor.reopenWithTextEditor(4)

  expect(Command.execute).not.toHaveBeenCalled()
})
