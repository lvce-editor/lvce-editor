import { expect, test } from '@jest/globals'
import * as GetAbsolutePath from '../src/parts/GetAbsolutePath/GetAbsolutePath.ts'
import * as GetResponseInfo from '../src/parts/GetResponseInfo/GetResponseInfo.ts'
import * as HttpStatusCode from '../src/parts/HttpStatusCode/HttpStatusCode.ts'

const normalizePath = (path: string): string => path.replaceAll('\\', '/')
const staticIndexHtmlPattern = /\/static\/(?:chat|board)\/index\.html$/

test('maps /icons requests to renderer-worker vscode icons package', () => {
  const absolutePath = GetAbsolutePath.getAbsolutePath('/icons/chevron-right.svg')

  expect(normalizePath(absolutePath)).toContain('/@vscode/codicons/src/icons/chevron-right.svg')
})

test('maps /static/icons requests to renderer-worker vscode icons package', () => {
  const absolutePath = GetAbsolutePath.getAbsolutePath('/static/icons/chevron-right.svg')

  expect(normalizePath(absolutePath)).toContain('/@vscode/codicons/src/icons/chevron-right.svg')
})

test('falls back to static/icons for non-codicon assets', () => {
  const absolutePath = GetAbsolutePath.getAbsolutePath('/icons/squiggly-error.svg')

  expect(normalizePath(absolutePath)).toContain('/static/icons/squiggly-error.svg')
})

test.each(['/auth/callback', '/auth/callback/'])('maps oauth callback route %s to callback html', (pathName) => {
  const absolutePath = GetAbsolutePath.getAbsolutePath(pathName)

  expect(normalizePath(absolutePath)).toContain('/static/auth/callback.html')
})

test.each(['/board', '/board/', '/prefix/board', '/chat'])('maps app route %s to an index document', (pathName) => {
  const absolutePath = GetAbsolutePath.getAbsolutePath(pathName)

  expect(normalizePath(absolutePath)).toMatch(staticIndexHtmlPattern)
})

test.each(['/auth/../../secret', '/css/../../secret', '/css/%2e%2e/%2e%2e/secret', '/packages/../../secret.js'])(
  'prevents path traversal for %s',
  (pathName) => {
    const absolutePath = GetAbsolutePath.getAbsolutePath(pathName)

    expect(normalizePath(absolutePath)).toContain('/static/__invalid_path__')
  },
)

test('returns 404 for missing vscode icon in development', async () => {
  const response = await GetResponseInfo.getResponseInfo({
    isImmutable: false,
    request: {
      method: 'GET',
      url: '/icons/__missing__.svg',
    },
  })

  expect(response).toEqual({
    absolutePath: '',
    headers: {},
    status: HttpStatusCode.NotFound,
  })
})

test('returns 200 for the menu submenu chevron icon', async () => {
  const response = await GetResponseInfo.getResponseInfo({
    isImmutable: false,
    request: {
      method: 'GET',
      url: '/icons/chevron-right.svg',
    },
  })

  expect(response.status).toBe(HttpStatusCode.Ok)
})
