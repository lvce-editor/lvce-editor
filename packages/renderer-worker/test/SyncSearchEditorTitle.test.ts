import { expect, test } from '@jest/globals'
import { syncSearchEditorTitle } from '../src/parts/SyncSearchEditorTitle/SyncSearchEditorTitle.js'

interface RecordedWorker {
  readonly calls: (readonly unknown[])[]
  readonly invoke: (method: string, ...args: readonly unknown[]) => Promise<unknown>
}

const createWorker = (title: unknown): RecordedWorker => {
  const calls: (readonly unknown[])[] = []
  return {
    calls,
    invoke: async (method: string, ...args: readonly unknown[]): Promise<unknown> => {
      calls.push([method, ...args])
      return title
    },
  }
}

const createExecute = (): { readonly executed: (readonly unknown[])[]; readonly execute: (...args: readonly unknown[]) => Promise<void> } => {
  const executed: (readonly unknown[])[] = []
  return {
    execute: async (...args: readonly unknown[]): Promise<void> => {
      executed.push(args)
    },
    executed,
  }
}

test('forwards the search editor title to the main area tab', async () => {
  const worker = createWorker('Search: clipboard')
  const { execute, executed } = createExecute()
  await syncSearchEditorTitle({ isSearchEditor: true, uid: 7 }, worker, execute, () => undefined)
  expect(worker.calls).toStrictEqual([['TextSearch.getTitle', 7]])
  expect(executed).toStrictEqual([['Main.handleEditorTitleChange', 7, 'Search: clipboard']])
})

test('routes the title through the owning application', async () => {
  const worker = createWorker('Search')
  const { execute, executed } = createExecute()
  await syncSearchEditorTitle({ isSearchEditor: true, uid: 7 }, worker, execute, () => 'app-1')
  expect(executed).toStrictEqual([['Application.execute', 'app-1', 'Main.handleEditorTitleChange', 7, 'Search']])
})

test('does nothing for side bar search views', async () => {
  const worker = createWorker('Search: clipboard')
  const { execute, executed } = createExecute()
  await syncSearchEditorTitle({ isSearchEditor: false, uid: 3 }, worker, execute, () => undefined)
  expect(worker.calls).toStrictEqual([])
  expect(executed).toStrictEqual([])
})

test('does nothing when the worker reports no title', async () => {
  const worker = createWorker(undefined)
  const { execute, executed } = createExecute()
  await syncSearchEditorTitle({ isSearchEditor: true, uid: 7 }, worker, execute, () => undefined)
  expect(executed).toStrictEqual([])
})
