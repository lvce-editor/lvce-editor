import { expect, test } from '@jest/globals'
import * as InputDeleteCharacterLeft from '../src/parts/InputDeleteCharacterLeft/InputDeleteCharacterLeft.js'

test('deleteCharacterLeft - empty string', () => {
  expect(InputDeleteCharacterLeft.deleteCharacterLeft('', 0)).toEqual({
    newCursorOffset: 0,
    newValue: '',
  })
})

test('deleteCharacterLeft', () => {
  expect(InputDeleteCharacterLeft.deleteCharacterLeft('abc', 3)).toEqual({
    newCursorOffset: 2,
    newValue: 'ab',
  })
})
