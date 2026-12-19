import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/DiffViewWorker/DiffViewWorker.js', () => {
  return {
    invoke: jest.fn(),
  }
})

jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => {
  return {
    getState: jest.fn(() => ({ uid: 1, uri: 'diff://a<->b' })),
  }
})

const DiffViewWorker = await import('../src/parts/DiffViewWorker/DiffViewWorker.js')
const { wrapDiffViewCommand } = await import('../src/parts/WrapDiffViewCommand/WrapDiffViewCommand.ts')

const actionsDom = [{ childCount: 0, type: 4 }]

beforeEach(() => {
  jest.mocked(DiffViewWorker.invoke).mockReset()
})

test('wrapDiffViewCommand updates the header actions with the rendered state', async () => {
  jest.mocked(DiffViewWorker.invoke).mockImplementation(async (method: string) => {
    switch (method) {
      case 'DiffView.diff2':
        return [1]
      case 'DiffView.render2':
        return [['Viewlet.commitPending', 1, 2]]
      case 'DiffView.renderActions2':
        return actionsDom
      default:
        return undefined
    }
  })
  const toggleWhitespace = wrapDiffViewCommand('toggleWhitespace')

  const result = await toggleWhitespace({ uid: 1 })

  expect(DiffViewWorker.invoke).toHaveBeenCalledWith('DiffView.toggleWhitespace', 1)
  expect(DiffViewWorker.invoke).toHaveBeenCalledWith('DiffView.renderActions2', 1)
  expect(result).toEqual({ actionsDom, commands: [['Viewlet.commitPending', 1, 2]], uid: 1, uri: 'diff://a<->b' })
})

test('wrapDiffViewCommand keeps working with diff view workers without header actions', async () => {
  jest.mocked(DiffViewWorker.invoke).mockImplementation(async (method: string) => {
    switch (method) {
      case 'DiffView.diff2':
        return [1]
      case 'DiffView.render2':
        return [['Viewlet.commitPending', 1, 2]]
      case 'DiffView.renderActions2':
        throw new Error('command DiffView.renderActions2 not found')
      default:
        return undefined
    }
  })
  const toggleWhitespace = wrapDiffViewCommand('toggleWhitespace')

  const result = await toggleWhitespace({ uid: 1 })

  expect(result).toEqual({ commands: [['Viewlet.commitPending', 1, 2]], uid: 1, uri: 'diff://a<->b' })
})
