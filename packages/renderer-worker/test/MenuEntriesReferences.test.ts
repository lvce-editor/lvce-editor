import { beforeEach, expect, jest, test } from '@jest/globals'

beforeEach(() => {
  jest.resetAllMocks()
  jest.resetModules()
})

const mockRowType = (type: number | undefined) => {
  const invoke = jest.fn(async (..._args: unknown[]): Promise<unknown> => {
    return type === undefined ? undefined : { type, uri: '', name: '' }
  })
  jest.unstable_mockModule('../src/parts/ReferencesWorker/ReferencesWorker.js', () => {
    return { invoke, dispose: jest.fn() }
  })
  return invoke
}

test('menu entries for a file row offer a toggle, then collapse all and clear', async () => {
  const invoke = mockRowType(2)
  const MenuEntriesReferences = await import('../src/parts/MenuEntriesReferences/MenuEntriesReferences.js')

  const entries = await MenuEntriesReferences.getMenuEntries(7, '3')

  expect(invoke).toHaveBeenCalledWith('References.getDisplayReference', 7, 3)
  expect(entries.map((entry: { id: string }) => entry.id)).toStrictEqual(['referencesToggleFile', 'referencesCollapseAll', 'referencesClear'])
  expect(entries[0]).toMatchObject({ args: [7, 'handleClickReference', 3], command: 'Viewlet.executeViewletCommand', label: 'Collapse' })
  expect(entries[1]).toMatchObject({ args: [7, 'handleClickAction', 'collapseAll'] })
  expect(entries[2]).toMatchObject({ args: [7, 'handleClickAction', 'clear'] })
})

test('menu entries for a collapsed file row offer expand', async () => {
  mockRowType(3)
  const MenuEntriesReferences = await import('../src/parts/MenuEntriesReferences/MenuEntriesReferences.js')

  const entries = await MenuEntriesReferences.getMenuEntries(7, '0')

  expect(entries[0]).toMatchObject({ label: 'Expand' })
})

test('menu entries for a reference row offer open', async () => {
  mockRowType(1)
  const MenuEntriesReferences = await import('../src/parts/MenuEntriesReferences/MenuEntriesReferences.js')

  const entries = await MenuEntriesReferences.getMenuEntries(7, '1')

  expect(entries[0]).toMatchObject({ args: [7, 'handleClickReference', 1], id: 'referencesOpen', label: 'Open' })
  expect(entries).toHaveLength(3)
})

test('menu entries without a row only offer the header actions', async () => {
  const invoke = mockRowType(undefined)
  const MenuEntriesReferences = await import('../src/parts/MenuEntriesReferences/MenuEntriesReferences.js')

  expect(await MenuEntriesReferences.getMenuEntries(7, undefined)).toHaveLength(2)
  expect(invoke).not.toHaveBeenCalled()

  expect(await MenuEntriesReferences.getMenuEntries(7, '9')).toHaveLength(2)
  expect(invoke).toHaveBeenCalledWith('References.getDisplayReference', 7, 9)
})
