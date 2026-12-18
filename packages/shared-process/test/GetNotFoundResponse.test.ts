import { expect, test } from '@jest/globals'
import * as GetNotFoundResponse from '../src/parts/GetNotFoundResponse/GetNotFoundResponse.ts'

test('getNotFoundResponse - includes cross-origin isolation headers', () => {
  expect(GetNotFoundResponse.getNotFoundResponse()).toEqual({
    body: 'not-found',
    init: {
      headers: {
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
      status: 404,
      statusText: 'not-found',
    },
  })
})
