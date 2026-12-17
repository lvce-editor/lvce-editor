import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/FileSystem/FileSystem.js', () => ({
  readFile: jest.fn(),
}))

const FileSystem = await import('../src/parts/FileSystem/FileSystem.js')
const UserKeyBindings = await import('../src/parts/UserKeyBindings/UserKeyBindings.js')

beforeEach(() => {
  jest.resetAllMocks()
})

test('getKeyBindings loads valid user entries from persisted keybindings', async () => {
  const userKeyBinding = { command: 'Explorer.focusNext', key: 29, source: 'User', when: 13 }
  jest
    .mocked(FileSystem.readFile)
    .mockResolvedValue(
      JSON.stringify([
        { command: 'Explorer.focusNext', key: 16, source: 'System', when: 13 },
        userKeyBinding,
        { command: '', key: 30, source: 'User' },
      ]),
    )

  await expect(UserKeyBindings.getKeyBindings()).resolves.toEqual([userKeyBinding])
  expect(FileSystem.readFile).toHaveBeenCalledWith('app://keybindings.json')
})

test.each(['{}', 'invalid json'])('getKeyBindings ignores invalid persisted content: %s', async (content) => {
  jest.mocked(FileSystem.readFile).mockResolvedValue(content)

  await expect(UserKeyBindings.getKeyBindings()).resolves.toEqual([])
})

test('getKeyBindings skips parsing empty persisted content', async () => {
  jest.mocked(FileSystem.readFile).mockResolvedValue('')
  const parse = jest.spyOn(JSON, 'parse')

  try {
    await expect(UserKeyBindings.getKeyBindings()).resolves.toEqual([])
    expect(parse).not.toHaveBeenCalled()
  } finally {
    parse.mockRestore()
  }
})

test('getKeyBindings ignores read errors', async () => {
  jest.mocked(FileSystem.readFile).mockRejectedValue(new Error('EACCES'))

  await expect(UserKeyBindings.getKeyBindings()).resolves.toEqual([])
})

test('accepts readable workflow shortcuts and preserves command arguments', async () => {
  jest.mocked(FileSystem.readFile).mockResolvedValue(
    JSON.stringify([
      { args: ['music'], command: 'SimpleBrowser.executeWorkflow', key: 'ctrl+shift+s' },
      { command: 'SimpleBrowser.executeWorkflow', key: 'unknown' },
    ]),
  )
  await expect(UserKeyBindings.getKeyBindings()).resolves.toEqual([
    { args: ['music'], command: 'SimpleBrowser.executeWorkflow', key: 3119, source: 'User' },
  ])
})
