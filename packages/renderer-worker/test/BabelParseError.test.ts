import { expect, test } from '@jest/globals'
import { BabelParseError } from '../src/parts/BabelParseError/BabelParseError.js'

test('name', () => {
  const error = new SyntaxError('')
  // @ts-ignore
  error.loc = { column: 0, line: 0 }
  const babelParseError = new BabelParseError('', error)
  expect(babelParseError.name).toBe('BabelParseError')
})
