import { expect, jest, test } from '@jest/globals'
import { revealInExplorerWithDependencies } from '../src/parts/RevealInExplorer/RevealInExplorer.ts'

test.each([
  { expectedUri: '/workspace/src/file.ts', root: 'file:///workspace', uri: '/workspace/src/file.ts' },
  {
    expectedUri: 'file:///workspace/node_modules/@lvce-editor/api/CompletionProvider.d.ts',
    root: 'file:///workspace',
    uri: 'file:///workspace/node_modules/%40lvce-editor/api/CompletionProvider.d.ts',
  },
  {
    expectedUri: 'file:///work%40space/node_modules/@lvce-editor/api/CompletionProvider.d.ts',
    root: 'file:///work%40space',
    uri: 'file:///work%40space/node_modules/%40lvce-editor/api/CompletionProvider.d.ts',
  },
  {
    expectedUri: 'remote-ssh://host/workspace/node_modules/%40lvce-editor/api/CompletionProvider.d.ts',
    root: 'remote-ssh://host/workspace',
    uri: 'remote-ssh://host/workspace/node_modules/%40lvce-editor/api/CompletionProvider.d.ts',
  },
] as const)('shows the Explorer sidebar before revealing $uri in the newest Explorer view', async ({ expectedUri, root, uri }) => {
  const invocations: (readonly unknown[])[] = []
  const dependencies = {
    executeCommand: jest.fn(async (...args: readonly unknown[]): Promise<void> => {
      invocations.push(args)
    }),
    executeViewletCommand: jest.fn(async (...args: readonly unknown[]): Promise<void> => {
      invocations.push(args)
    }),
    getAllStates: jest.fn(() => ({
      explorerNew: { parentUid: 4, uid: 12 },
      explorerOld: { parentUid: 4, uid: 8 },
      layout: { uid: 2 },
      sideBar: { currentViewletId: 'Explorer', uid: 4 },
    })),
    getWorkspaceUri: (): string => root,
  }

  await revealInExplorerWithDependencies(uri, dependencies)

  expect(invocations).toEqual([
    ['Layout.showSideBar', 'Explorer'],
    [12, 'revealItem', expectedUri],
  ])
})

test('throws when the Explorer sidebar cannot be found', async () => {
  const dependencies = {
    executeCommand: jest.fn(async (): Promise<void> => {}),
    executeViewletCommand: jest.fn(async (): Promise<void> => {}),
    getAllStates: jest.fn(() => ({})),
    getWorkspaceUri: (): string => '',
  }

  await expect(revealInExplorerWithDependencies('/workspace/src/file.ts', dependencies)).rejects.toThrow('Explorer sidebar not found')
})

test('throws when the Explorer view cannot be found', async () => {
  const dependencies = {
    executeCommand: jest.fn(async (): Promise<void> => {}),
    executeViewletCommand: jest.fn(async (): Promise<void> => {}),
    getAllStates: jest.fn(() => ({
      sideBar: { currentViewletId: 'Explorer', uid: 4 },
    })),
    getWorkspaceUri: (): string => '',
  }

  await expect(revealInExplorerWithDependencies('/workspace/src/file.ts', dependencies)).rejects.toThrow('Explorer view not found')
})
