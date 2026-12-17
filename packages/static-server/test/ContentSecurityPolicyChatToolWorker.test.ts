import { expect, test } from '@jest/globals'
import * as GetHeaders from '../src/parts/GetHeaders/GetHeaders.ts'

test('chat tool worker allows same-origin connections', () => {
  const headers = GetHeaders.getHeaders({
    absolutePath: '/test/chatToolWorkerMain.js',
    applicationName: 'lvce',
    etag: 'test-etag',
    isForElectronProduction: false,
    isImmutable: false,
  })

  expect(headers['Content-Security-Policy']).toContain(`connect-src 'self'`)
})
