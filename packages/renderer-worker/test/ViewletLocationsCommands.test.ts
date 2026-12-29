import { beforeEach, expect, jest, test } from '@jest/globals'

beforeEach(() => {
  jest.resetAllMocks()
  jest.resetModules()
})

test('right clicking a row focuses it and opens the menu once, even after commands are loaded again', async () => {
  const show2 = jest.fn(async (..._args: unknown[]): Promise<void> => {})
  jest.unstable_mockModule('../src/parts/ContextMenu/ContextMenu.js', () => {
    return { show2 }
  })
  jest.unstable_mockModule('../src/parts/ReferencesWorker/ReferencesWorker.js', () => {
    return {
      dispose: jest.fn(),
      invoke: jest.fn(async (method: string) => {
        if (method === 'References.getCommandIds') {
          return ['handleContextMenu', 'clear']
        }
        return { focusedIndex: 2 }
      }),
    }
  })
  jest.unstable_mockModule('../src/parts/WrapReferencesCommand/WrapReferencesCommand.ts', () => {
    return {
      wrapReferencesCommand: (key: string) => {
        return async (state: { uid: number }, ...args: unknown[]) => {
          return { ...state, focusedIndex: 2, key, args }
        }
      },
    }
  })
  const ViewletLocationsCommands = await import('../src/parts/ViewletLocations/ViewletLocationsCommands.js')
  await ViewletLocationsCommands.getCommands()
  await ViewletLocationsCommands.getCommands()

  const state = { uid: 4 }
  const result = await ViewletLocationsCommands.Commands.handleContextMenu(state, '2', 10, 20)

  expect(show2).toHaveBeenCalledTimes(1)
  expect(show2).toHaveBeenCalledWith(4, expect.any(Number), 10, 20, '2')
  expect(result).toMatchObject({ focusedIndex: 2, uid: 4 })
})
