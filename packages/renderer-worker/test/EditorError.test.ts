// TODO what happens if editorError is outside of viewport (should not happen)

import { beforeEach, expect, jest, test } from '@jest/globals'

beforeEach(() => {
  jest.resetAllMocks()
})

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

const RendererProcess = await import('../src/parts/RendererProcess/RendererProcess.js')
const EditorError = await import('../src/parts/EditorError/EditorError.js')

test('show', async () => {
  const editor = {
    columnWidth: 8,
    cursor: {
      columnIndex: 0,
      rowIndex: 0,
    },
    lines: [''],
    rowHeight: 20,
    x: 0,
    y: 0,
  }
  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  await EditorError.show(editor, 'No Definition found', /* rowIndex */ 2, /* columnIndex */ 2)
  expect(RendererProcess.invoke).toHaveBeenCalledTimes(1)
  expect(RendererProcess.invoke).toHaveBeenCalledWith('EditorError.show', 'No Definition found', 16, 60)
})
