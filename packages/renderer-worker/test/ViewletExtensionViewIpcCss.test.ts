import { expect, test } from '@jest/globals'
import { Css } from '../src/parts/ViewletExtensionView/ViewletExtensionView.ipc.ts'

test('loads editor error styles for the standard file not found ui', () => {
  expect(Css).toContain('/css/parts/ViewletEditorError.css')
})

test('loads mask icon styles for the error icon', () => {
  expect(Css).toContain('/css/parts/MaskIcon.css')
})

test('loads the styles of the notice for disabled extensions', () => {
  expect(Css).toContain('/css/parts/Button.css')
  expect(Css).toContain('/css/parts/ViewletExtensionView.css')
})
