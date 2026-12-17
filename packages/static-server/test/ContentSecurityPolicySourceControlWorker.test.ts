import { expect, test } from '@jest/globals'
import * as GetHeaders from '../src/parts/GetHeaders/GetHeaders.ts'

test('source control worker can import its tree view module', () => {
  const headers = GetHeaders.getHeaders({
    absolutePath: '/test/sourceControlWorkerMain.js',
    applicationName: 'lvce',
    etag: 'test-etag',
    isForElectronProduction: false,
    isImmutable: false,
  })

  expect(headers['Content-Security-Policy']).toBe("default-src 'none'; script-src 'self';")
})
