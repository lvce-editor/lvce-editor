/* eslint-disable jest/no-restricted-jest-methods -- Layout tests use an ESM module mock for the editor worker. */
import { beforeEach, expect, jest, test } from '@jest/globals'

const editorWorkerInvoke = jest.fn<(method: string, ...params: readonly unknown[]) => Promise<unknown>>(async () => undefined)
const editorWorkerIsCreated = jest.fn<() => boolean>(() => true)
jest.unstable_mockModule('../src/parts/EditorWorker/EditorWorker.ts', () => ({ invoke: editorWorkerInvoke, isCreated: editorWorkerIsCreated }))

const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')

beforeEach(() => {
  editorWorkerInvoke.mockReset()
  editorWorkerInvoke.mockResolvedValue(undefined)
  editorWorkerIsCreated.mockReset()
  editorWorkerIsCreated.mockReturnValue(true)
})

test('handleExtensionsChanged asks the editor worker to refresh code lenses', async () => {
  await ViewletLayout.handleExtensionsChanged(ViewletLayout.create(1), 'builtin.version-lens', true)

  expect(editorWorkerInvoke).toHaveBeenCalledWith('Editor.refreshCodeLensAll')
})

test('a failed code lens refresh does not fail the extension layout update', async () => {
  editorWorkerInvoke.mockRejectedValue(new Error('Editor command not found: Editor.refreshCodeLensAll'))

  const result = await ViewletLayout.handleExtensionsChanged(ViewletLayout.create(1))

  expect(result).toBeDefined()
  expect(editorWorkerInvoke).toHaveBeenCalledWith('Editor.refreshCodeLensAll')
})

test('handleExtensionsChanged does not start the editor worker when it was never created', async () => {
  editorWorkerIsCreated.mockReturnValue(false)

  const result = await ViewletLayout.handleExtensionsChanged(ViewletLayout.create(1))

  expect(result).toBeDefined()
  expect(editorWorkerInvoke).not.toHaveBeenCalled()
})
