import { beforeEach, expect, jest, test } from '@jest/globals'

jest.unstable_mockModule('../src/parts/AuthWorker/AuthWorker.js', () => {
  return {
    handleCallback: jest.fn(() => {
      throw new Error('not implemented')
    }),
    initialize: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

jest.unstable_mockModule('../src/parts/Preferences/Preferences.js', () => {
  return {
    get: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

jest.unstable_mockModule('../src/parts/Product/Product.js', () => {
  return {
    getBackendUrl: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

const AuthWorker = await import('../src/parts/AuthWorker/AuthWorker.js')
const Preferences = await import('../src/parts/Preferences/Preferences.js')
const Product = await import('../src/parts/Product/Product.js')
const StartupAuth = await import('../src/parts/StartupAuth/StartupAuth.js')

beforeEach(() => {
  jest.resetAllMocks()
})

test('initializeAuth uses configured backend url when available', async () => {
  const authState = {
    authAccessToken: 'token-1',
    authErrorMessage: '',
    userName: 'Test User',
    userState: 'loggedIn',
  }
  // @ts-ignore
  Preferences.get.mockReturnValue('https://configured.example')
  // @ts-ignore
  Product.getBackendUrl.mockReturnValue('https://default.example')
  // @ts-ignore
  AuthWorker.initialize.mockResolvedValue(authState)

  const result = await StartupAuth.initializeAuth(1, 'https://app.example/callback?code=code-1&state=state-1')

  expect(Preferences.get).toHaveBeenCalledTimes(1)
  expect(Preferences.get).toHaveBeenCalledWith('layout.backendUrl')
  expect(Product.getBackendUrl).toHaveBeenCalledTimes(0)
  expect(AuthWorker.initialize).toHaveBeenCalledTimes(1)
  expect(AuthWorker.initialize).toHaveBeenCalledWith('https://configured.example', 1, 'https://app.example/callback?code=code-1&state=state-1')
  expect(result).toEqual(authState)
})

test('initializeAuth falls back to product backend url', async () => {
  const authState = {
    authAccessToken: '',
    authErrorMessage: '',
    userName: '',
    userState: 'loggedOut',
  }
  // @ts-ignore
  Preferences.get.mockReturnValue('')
  // @ts-ignore
  Product.getBackendUrl.mockReturnValue('https://default.example')
  // @ts-ignore
  AuthWorker.initialize.mockResolvedValue(authState)

  const result = await StartupAuth.initializeAuth(2, 'https://app.example/')

  expect(Preferences.get).toHaveBeenCalledTimes(1)
  expect(Product.getBackendUrl).toHaveBeenCalledTimes(1)
  expect(AuthWorker.initialize).toHaveBeenCalledTimes(1)
  expect(AuthWorker.initialize).toHaveBeenCalledWith('https://default.example', 2, 'https://app.example/')
  expect(result).toEqual(authState)
})

test('initializeAuth returns a safe logged out state when auth initialization fails', async () => {
  // @ts-ignore
  Preferences.get.mockReturnValue('https://configured.example')
  // @ts-ignore
  AuthWorker.initialize.mockRejectedValue(new Error('ResponseBodyError: sensitive response payload'))

  const result = await StartupAuth.initializeAuth(1, 'https://app.example/')

  expect(result).toEqual({
    authAccessToken: '',
    authErrorMessage: 'Sign in could not be completed. Please try again.',
    userName: '',
    userState: 'loggedOut',
  })
  expect(result.authErrorMessage).not.toContain('sensitive response payload')
})

test('handleAuthCallback passes the callback url and backend url to the auth worker', async () => {
  const callbackResult = { type: 'redirect', url: 'https://app.example/' }
  // @ts-ignore
  Preferences.get.mockReturnValue('https://configured.example')
  // @ts-ignore
  AuthWorker.handleCallback.mockResolvedValue(callbackResult)

  expect(await StartupAuth.handleAuthCallback('https://app.example/auth/callback?code=code-1')).toBe(callbackResult)
  expect(AuthWorker.handleCallback).toHaveBeenCalledWith('https://configured.example', 'https://app.example/auth/callback?code=code-1')
})

test('handleAuthCallback returns a safe error when the auth worker fails', async () => {
  // @ts-ignore
  Preferences.get.mockReturnValue('https://configured.example')
  // @ts-ignore
  AuthWorker.handleCallback.mockRejectedValue(new Error('sensitive response payload'))

  expect(await StartupAuth.handleAuthCallback('https://app.example/prefix/auth/callback?code=code-1')).toEqual({
    message: 'Sign in could not be completed. Please try again.',
    returnUrl: 'https://app.example/prefix/',
    type: 'error',
  })
})
