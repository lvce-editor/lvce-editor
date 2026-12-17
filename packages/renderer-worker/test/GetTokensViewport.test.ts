import { beforeEach, expect, jest, test } from '@jest/globals'

beforeEach(() => {
  jest.resetAllMocks()
})

jest.unstable_mockModule('../src/parts/Tokenizer/Tokenizer.js', () => {
  return {
    getTokenizer: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

const GetTokensViewport = await import('../src/parts/GetTokensViewport/GetTokensViewport.js')
const Tokenizer = await import('../src/parts/Tokenizer/Tokenizer.js')
const TokenizePlainText = await import('../src/parts/TokenizePlainText/TokenizePlainText.js')

test('getTokensViewport', () => {
  const editor = {
    invalidStartIndex: 0,
    lineCache: [],
    lines: ['1', '2', '3'],
    tokenizer: TokenizePlainText,
  }
  const startLineIndex = 0
  const endLineIndex = 3
  // @ts-ignore
  Tokenizer.getTokenizer.mockImplementation(() => {
    return TokenizePlainText
  })
  expect(GetTokensViewport.getTokensViewport(editor, startLineIndex, endLineIndex)).toEqual({
    embeddedResults: [],
    tokenizersToLoad: [],
    tokens: [
      {
        state: 1,
        tokens: [1, 1],
      },
      {
        state: 1,
        tokens: [1, 1],
      },
      {
        state: 1,
        tokens: [1, 1],
      },
    ],
  })
})

test.skip('getTokensViewport - determine embedded languages', () => {
  const defaultTokenizer = {
    hasArrayReturn: true,
    initialLineState: {},
    tokenizeLine(line) {
      switch (line) {
        case 'A':
          return {
            embeddedLanguage: 'a',
            embeddedLanguageEnd: 1,
            embeddedLanguageStart: 0,
            state: 1,
            tokens: [0, 1],
          }
        case 'B':
          return {
            embeddedLanguage: 'b',
            embeddedLanguageEnd: 1,
            embeddedLanguageStart: 0,
            state: 1,
            tokens: [0, 1],
          }
        case 'C':
          return {
            embeddedLanguage: 'c',
            embeddedLanguageEnd: 1,
            embeddedLanguageStart: 0,
            state: 1,
            tokens: [0, 1],
          }
        default:
          throw new Error(`unexpected line ${line}`)
      }
    },
    TokenMap: {
      0: 'A',
      1: 'Embedded',
    },
  }
  const editor = {
    invalidStartIndex: 0,
    lineCache: [],
    lines: ['A', 'B', 'C'],
    tokenizer: defaultTokenizer,
  }
  const startLineIndex = 0
  const endLineIndex = 3
  // @ts-ignore
  Tokenizer.getTokenizer.mockImplementation(() => {
    return TokenizePlainText
  })
  expect(GetTokensViewport.getTokensViewport(editor, startLineIndex, endLineIndex)).toEqual({
    embeddedResults: [
      {
        isFull: false,
        result: {},
        TokenMap: [],
      },
      {
        isFull: false,
        result: {},
        TokenMap: [],
      },
      {
        isFull: false,
        result: {},
        TokenMap: [],
      },
    ],
    tokenizersToLoad: ['a', 'b', 'c'],
    tokens: [
      {
        embeddedLanguage: 'a',
        embeddedLanguageEnd: 1,
        embeddedLanguageStart: 0,
        embeddedResultIndex: 0,
        state: 1,
        tokens: [0, 1],
      },
      {
        embeddedLanguage: 'b',
        embeddedLanguageEnd: 1,
        embeddedLanguageStart: 0,
        embeddedResultIndex: 1,
        state: 1,
        tokens: [0, 1],
      },
      {
        embeddedLanguage: 'c',
        embeddedLanguageEnd: 1,
        embeddedLanguageStart: 0,
        embeddedResultIndex: 2,
        state: 1,
        tokens: [0, 1],
      },
    ],
  })
})

test.skip('getTokensViewport - tokenize with embedded language', () => {
  const defaultTokenizer = {
    hasArrayReturn: true,
    initialLineState: {},
    tokenizeLine(line) {
      switch (line) {
        case 'A':
          return {
            embeddedLanguage: 'a',
            embeddedLanguageEnd: 1,
            embeddedLanguageStart: 0,
            state: 1,
            tokens: [0, 1],
          }
        default:
          throw new Error(`unexpected line ${line}`)
      }
    },
    TokenMap: {
      0: 'A',
      1: 'Embedded',
    },
  }
  const editor = {
    invalidStartIndex: 0,
    lineCache: [],
    lines: ['A'],
    tokenizer: defaultTokenizer,
  }
  const startLineIndex = 0
  const endLineIndex = 1
  const testTokenizer = {
    hasArrayReturn: true,
    tokenizeLine: jest.fn((line) => {
      switch (line) {
        case 'A':
          return {
            state: 1,
            tokens: [0, 1],
          }
        default:
          throw new Error('unexpected line')
      }
    }),
    TokenMap: {
      0: 'A',
    },
  }
  // @ts-ignore
  Tokenizer.getTokenizer.mockImplementation((languageId) => {
    switch (languageId) {
      case 'a':
        return testTokenizer
      default:
        throw new Error('unexpected language id')
    }
  })
  expect(GetTokensViewport.getTokensViewport(editor, startLineIndex, endLineIndex)).toEqual({
    embeddedResults: [
      {
        isFull: true,
        result: {
          state: 1,
          tokens: [0, 1],
        },
        TokenMap: {
          0: 'A',
        },
      },
    ],
    tokenizersToLoad: [],
    tokens: [
      {
        embeddedLanguage: 'a',
        embeddedLanguageEnd: 1,
        embeddedLanguageStart: 0,
        embeddedResultIndex: 0,
        state: 1,
        tokens: [0, 1],
      },
    ],
  })
  expect(testTokenizer.tokenizeLine).toHaveBeenCalledTimes(1)
  // @ts-ignore
  expect(testTokenizer.tokenizeLine).toHaveBeenCalledWith('A', undefined)
})

test.skip('getTokensViewport - tokenize with embedded language and empty lines', () => {
  const defaultTokenizer = {
    hasArrayReturn: true,
    initialLineState: {},
    tokenizeLine(line) {
      switch (line) {
        case '':
        case 'B':
          return {
            embeddedLanguage: 'b',
            embeddedLanguageEnd: line.length,
            embeddedLanguageStart: 0,
            state: 1,
            tokens: [0, line.length],
          }
        case 'A':
          return {
            state: 1,
            tokens: [0, line.length],
          }
        default:
          throw new Error(`unexpected line ${line}`)
      }
    },
    TokenMap: {
      0: 'A',
      1: 'Embedded',
    },
  }
  const editor = {
    invalidStartIndex: 0,
    lineCache: [],
    lines: ['A', 'B', '', 'B', 'A'],
    tokenizer: defaultTokenizer,
  }
  const startLineIndex = 0
  const endLineIndex = 4
  const tokenizerB = {
    hasArrayReturn: true,
    initialLineState: {},
    tokenizeLine: jest.fn((line) => {
      switch (line) {
        case '':
          return {
            state: 1,
            tokens: [0],
          }
        case 'B':
          return {
            state: 1,
            // @ts-ignore
            tokens: [0, line.length],
          }
        default:
          throw new Error('unexpected line')
      }
    }),
    TokenMap: {
      0: 'B',
    },
  }
  // @ts-ignore
  Tokenizer.getTokenizer.mockImplementation((languageId) => {
    switch (languageId) {
      case 'b':
        return tokenizerB
      default:
        throw new Error('unexpected language id')
    }
  })
  expect(GetTokensViewport.getTokensViewport(editor, startLineIndex, endLineIndex)).toEqual({
    embeddedResults: [
      {
        isFull: true,
        result: {
          state: 1,
          tokens: [0, 1],
        },
        TokenMap: {
          0: 'B',
        },
      },
      {
        isFull: true,
        result: {
          tokens: [],
        },
        TokenMap: [],
      },
      {
        isFull: true,
        result: {
          state: 1,
          tokens: [0, 1],
        },
        TokenMap: {
          0: 'B',
        },
      },
    ],
    tokenizersToLoad: [],
    tokens: [
      {
        state: 1,
        tokens: [0, 1],
      },
      {
        embeddedLanguage: 'b',
        embeddedLanguageEnd: 1,
        embeddedLanguageStart: 0,
        embeddedResultIndex: 0,
        state: 1,
        tokens: [0, 1],
      },
      {
        embeddedLanguage: 'b',
        embeddedLanguageEnd: 0,
        embeddedLanguageStart: 0,
        embeddedResultIndex: 1,
        state: 1,
        tokens: [0, 0],
      },
      {
        embeddedLanguage: 'b',
        embeddedLanguageEnd: 1,
        embeddedLanguageStart: 0,
        embeddedResultIndex: 2,
        state: 1,
        tokens: [0, 1],
      },
    ],
  })
  expect(tokenizerB.tokenizeLine).toHaveBeenCalledTimes(2)
  // @ts-ignore
  expect(tokenizerB.tokenizeLine).toHaveBeenNthCalledWith(1, 'B', {})
  // @ts-ignore
  expect(tokenizerB.tokenizeLine).toHaveBeenNthCalledWith(2, 'B', {
    state: 1,
    tokens: [0, 1],
  })
})
