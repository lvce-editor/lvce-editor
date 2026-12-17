import { expect, test } from '@jest/globals'
import * as GetHeaders from '../src/parts/GetHeaders/GetHeaders.ts'

test('terminal worker allows authenticated loopback websocket connections', () => {
  const headers = GetHeaders.getHeaders({
    absolutePath: '/test/terminalWorkerMain.js',
    applicationName: 'lvce',
    etag: 'test-etag',
    isForElectronProduction: false,
    isImmutable: false,
  })

  expect(headers['Content-Security-Policy']).toContain(`connect-src 'self' https: wss:`)
  expect(headers['Content-Security-Policy']).toContain(`ws://127.0.0.1:* ws://localhost:*`)
})

test('text search worker allows authenticated loopback websocket connections', () => {
  const headers = GetHeaders.getHeaders({
    absolutePath: '/test/textSearchWorkerMain.js',
    applicationName: 'lvce',
    etag: 'test-etag',
    isForElectronProduction: false,
    isImmutable: false,
  })

  expect(headers['Content-Security-Policy']).toContain(`connect-src 'self' https: wss:`)
  expect(headers['Content-Security-Policy']).toContain(`ws://127.0.0.1:* ws://localhost:*`)
})

test('file system worker allows authenticated loopback websocket connections', () => {
  const headers = GetHeaders.getHeaders({
    absolutePath: '/test/fileSystemWorkerMain.js',
    applicationName: 'lvce',
    etag: 'test-etag',
    isForElectronProduction: false,
    isImmutable: false,
  })

  expect(headers['Content-Security-Policy']).toContain(`connect-src 'self'`)
  expect(headers['Content-Security-Policy']).toContain(`ws://127.0.0.1:* ws://localhost:*`)
})

test('process explorer worker allows authenticated loopback websocket connections', () => {
  const headers = GetHeaders.getHeaders({
    absolutePath: '/test/process-explorer-worker/index.js',
    applicationName: 'lvce',
    etag: 'test-etag',
    isForElectronProduction: false,
    isImmutable: false,
  })

  expect(headers['Content-Security-Policy']).toContain(`connect-src 'self' https: wss:`)
  expect(headers['Content-Security-Policy']).toContain(`ws://127.0.0.1:* ws://localhost:*`)
})
