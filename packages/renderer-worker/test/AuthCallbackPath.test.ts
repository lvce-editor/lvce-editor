import { expect, test } from '@jest/globals'
import { getAppUrl, isAuthCallbackPath } from '../src/parts/AuthCallbackPath/AuthCallbackPath.ts'

test.each(['/auth/callback', '/auth/callback/', '/auth/callback.html', '/lvce-editor/auth/callback'])('%s is the auth callback page', (pathname) => {
  expect(isAuthCallbackPath(pathname)).toBe(true)
})

test.each(['/', '/index.html', '/callback', '/auth', '/auth/callback/other', '/my-auth/callback', '/auth/callback.js'])(
  '%s is not the auth callback page',
  (pathname) => {
    expect(isAuthCallbackPath(pathname)).toBe(false)
  },
)

test.each([
  ['https://app.example/auth/callback?code=code-1&state=state-1', 'https://app.example/'],
  ['https://app.example/lvce-editor/auth/callback.html#hash', 'https://app.example/lvce-editor/'],
])('getAppUrl returns the deployment base path of %s', (href, expected) => {
  expect(getAppUrl(href)).toBe(expected)
})
