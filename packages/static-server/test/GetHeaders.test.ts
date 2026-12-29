import { expect, test } from '@jest/globals'
import { getHeaders } from '../src/parts/GetHeaders/GetHeaders.ts'

test.each([
  '/repo/packages/renderer-worker/node_modules/@lvce-editor/process-explorer-worker/index.js',
  String.raw`D:\repo\packages\renderer-worker\node_modules\@lvce-editor\process-explorer-worker\index.js`,
])('Process Explorer worker receives isolation headers for %s', (absolutePath) => {
  const headers = getHeaders({ absolutePath, etag: 'test', isForElectronProduction: false, isImmutable: false })
  expect(headers['Cross-Origin-Embedder-Policy']).toBe('require-corp')
  expect(headers['Content-Security-Policy']).toBeDefined()
  expect(headers['Content-Type']).toBe('text/javascript')
})

test.each([
  '/repo/packages/extension-host-worker-tests/fixtures/extensions/sample/main.js',
  String.raw`D:\repo\packages\extension-host-worker-tests\fixtures\extensions\sample\main.js`,
])('extension worker receives isolation headers for %s', (absolutePath) => {
  const headers = getHeaders({ absolutePath, etag: 'test', isForElectronProduction: false, isImmutable: false })
  expect(headers['Cross-Origin-Embedder-Policy']).toBe('require-corp')
  expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin')
  expect(headers['Cross-Origin-Resource-Policy']).toBe('same-origin')
  expect(headers['Content-Type']).toBe('text/javascript')
})

test('unknown extensions use the binary MIME type', () => {
  const headers = getHeaders({
    absolutePath: '/repo/packages/e2e/fixture.unknown',
    etag: 'test',
    isForElectronProduction: false,
    isImmutable: false,
  })
  expect(headers['Content-Type']).toBe('application/octet-stream')
})

test.each(['/repo/static/auth/callback.html', String.raw`D:\repo\static\auth\callback.html`])(
  'auth callback page receives the headers of the index page for %s',
  (absolutePath) => {
    const options = { etag: 'test', isForElectronProduction: false, isImmutable: true }
    expect(getHeaders({ ...options, absolutePath })).toEqual(getHeaders({ ...options, absolutePath: '/repo/static/index.html' }))
  },
)
