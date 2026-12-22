import { beforeEach, expect, jest, test } from '@jest/globals'

const { wrapExplorerCommandWithDependencies } = await import('../src/parts/WrapExplorerCommand/WrapExplorerCommand.ts')

const invoke = jest.fn<(command: string, ...args: readonly unknown[]) => Promise<unknown>>()

beforeEach(() => {
  jest.resetAllMocks()
})

test('calls the explorer command and the combined render at most twice', async () => {
  invoke.mockImplementation(async (command: string) => {
    if (command === 'Explorer.renderWithHeader') {
      return { changed: false, commands: [] }
    }
    return undefined
  })
  const state = {
    actionsDom: [['refresh']],
    commands: [],
    title: 'workspace',
    uid: 7,
  }

  await wrapExplorerCommandWithDependencies('handleWorkspaceChange', { invoke })(state, '/workspace')

  expect(invoke).toHaveBeenCalledTimes(2)
  expect(invoke).toHaveBeenNthCalledWith(1, 'Explorer.handleWorkspaceChange', 7, '/workspace')
  expect(invoke).toHaveBeenNthCalledWith(2, 'Explorer.renderWithHeader', 7)
})

test('returns the existing state when nothing changed', async () => {
  invoke.mockImplementation(async (command: string) => {
    if (command === 'Explorer.renderWithHeader') {
      return { changed: false, commands: [] }
    }
    return undefined
  })
  const state = {
    actionsDom: [['refresh'], ['collapseAll']],
    commands: [],
    title: 'workspace',
    uid: 7,
  }

  const result = await wrapExplorerCommandWithDependencies('refresh', { invoke })(state)

  expect(result).toBe(state)
})

test('applies a changed actions DOM when the title is omitted', async () => {
  const actionsDom = [['newFile'], ['refresh']]
  invoke.mockImplementation(async (command: string) => {
    if (command === 'Explorer.renderWithHeader') {
      return { actionsDom, changed: true, commands: [] }
    }
    return undefined
  })
  const state = {
    actionsDom: [['refresh']],
    commands: [],
    title: 'workspace',
    uid: 7,
  }

  const result = await wrapExplorerCommandWithDependencies('handleWorkspaceChange', { invoke })(state, '/workspace')

  expect(result).toStrictEqual({ ...state, actionsDom })
})

test('applies a changed title and returns render commands', async () => {
  const commands = [['Viewlet.setPatches', 7, []]]
  invoke.mockImplementation(async (command: string) => {
    if (command === 'Explorer.renderWithHeader') {
      return { changed: true, commands, title: 'renamed' }
    }
    return undefined
  })
  const state = {
    actionsDom: [['refresh']],
    commands: [],
    title: 'workspace',
    uid: 7,
  }

  const result = await wrapExplorerCommandWithDependencies('refresh', { invoke })(state)

  expect(result).toStrictEqual({ ...state, commands, title: 'renamed' })
})
