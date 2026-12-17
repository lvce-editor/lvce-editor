import { expect, test } from '@jest/globals'
import * as GetCommandKeyBinding from '../src/parts/GetCommandKeyBinding/GetCommandKeyBinding.js'

test('getCommandKeyBinding - empty', () => {
  const keyBindings = []
  const command = ''
  expect(GetCommandKeyBinding.getCommandKeyBinding(keyBindings, command)).toBe(undefined)
})

test('getCommandKeyBinding - match', () => {
  const keyBindings = [
    {
      command: 'test',
      key: 123,
    },
  ]
  const command = 'test'
  expect(GetCommandKeyBinding.getCommandKeyBinding(keyBindings, command)).toEqual({
    command: 'test',
    key: 123,
  })
})
