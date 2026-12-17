import { beforeEach, expect, jest, test } from '@jest/globals'
import * as ExtensionHostActivationEvent from '../src/parts/ExtensionHostActivationEvent/ExtensionHostActivationEvent.js'

beforeEach(() => {
  jest.resetAllMocks()
})

jest.unstable_mockModule('../src/parts/ExtensionHost/ExtensionHostEditor.js', () => {
  return {
    execute: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})
const ExtensionHostEditor = await import('../src/parts/ExtensionHost/ExtensionHostEditor.js')

const ExtensionHostImplementation = await import('../src/parts/ExtensionHost/ExtensionHostImplementation.js')

test('executeImplementationProvider - no implementations found', async () => {
  // @ts-ignore
  ExtensionHostEditor.execute.mockImplementation(async () => {
    return []
  })
  const editor = { id: 1, languageId: 'test' }
  expect(await ExtensionHostImplementation.executeImplementationProvider(editor, 0)).toEqual([])
  expect(ExtensionHostEditor.execute).toHaveBeenCalledTimes(1)
  expect(ExtensionHostEditor.execute).toHaveBeenCalledWith({
    args: [0],
    combineResults: expect.any(Function),
    editor,
    event: ExtensionHostActivationEvent.OnImplementation,
    method: 'ExtensionHostImplementation.executeImplementationProvider',
    noProviderFoundMessage: 'No implementation provider found',
    noProviderFoundResult: [],
  })
})

test('executeImplementationProvider - single implementation found', async () => {
  // @ts-ignore
  ExtensionHostEditor.execute.mockImplementation(async () => {
    return [
      {
        endOffset: 0,
        lineText: '',
        startOffset: 0,
        uri: '/test/index.js',
      },
    ]
  })
  expect(await ExtensionHostImplementation.executeImplementationProvider({ id: 1, uri: '' }, 0)).toEqual([
    {
      endOffset: 0,
      lineText: '',
      startOffset: 0,
      uri: '/test/index.js',
    },
  ])
})

test('executeImplementationProvider - error - implementationProvider throws error', async () => {
  // @ts-ignore
  ExtensionHostEditor.execute.mockImplementation(async () => {
    throw new Error('Failed to execute implementation provider: TypeError: x is not a function')
  })
  await expect(ExtensionHostImplementation.executeImplementationProvider({ id: 1, uri: '' }, 0)).rejects.toThrow(
    new Error('Failed to execute implementation provider: TypeError: x is not a function'),
  )
})
