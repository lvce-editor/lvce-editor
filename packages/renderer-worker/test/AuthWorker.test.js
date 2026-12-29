import { expect, jest, test } from '@jest/globals'

const invoke = jest.fn()

jest.unstable_mockModule('../src/parts/GetOrCreateWorker/GetOrCreateWorker.js', () => ({
  getOrCreateWorker: jest.fn(() => ({
    invoke,
  })),
}))

jest.unstable_mockModule('../src/parts/LaunchAuthWorker/LaunchAuthWorker.js', () => ({
  launchAuthWorker: jest.fn(),
}))

const AuthWorker = await import('../src/parts/AuthWorker/AuthWorker.js')

test('signIn forwards the standalone redirect option to the auth worker', async () => {
  await AuthWorker.signIn('https://example.com/', 1, true)

  expect(invoke).toHaveBeenCalledWith('Auth.login', {
    authUseRedirect: true,
    backendUrl: 'https://example.com/',
    platform: 1,
  })
})

test('handleCallback asks the auth worker what to do on the callback page', async () => {
  const result = { type: 'redirect', url: 'https://app.example/' }
  // @ts-ignore
  invoke.mockResolvedValue(result)

  expect(await AuthWorker.handleCallback('https://example.com/', 'https://app.example/auth/callback?code=code-1')).toBe(result)
  expect(invoke).toHaveBeenCalledWith('Auth.handleCallback', {
    backendUrl: 'https://example.com/',
    href: 'https://app.example/auth/callback?code=code-1',
  })
})
