import { beforeEach, expect, jest, test } from '@jest/globals'

const handleAuthCallback = jest.fn<(href: string) => Promise<unknown>>()
const hydrate = jest.fn<() => Promise<void>>()
const invoke = jest.fn<(method: string, commands: any) => Promise<void>>()
const loadCssStyleSheets = jest.fn<(css: readonly string[]) => Promise<void>>()

jest.unstable_mockModule('../src/parts/StartupAuth/StartupAuth.js', () => ({ handleAuthCallback }))
jest.unstable_mockModule('../src/parts/ColorTheme/ColorTheme.js', () => ({ hydrate }))
jest.unstable_mockModule('../src/parts/Css/Css.js', () => ({ loadCssStyleSheets }))
jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke }))

const AuthCallback = await import('../src/parts/AuthCallback/AuthCallback.ts')

const href = 'https://app.example/auth/callback?code=code-1&state=state-1'

beforeEach(() => {
  jest.resetAllMocks()
})

test('replaces the callback page after a successful login', async () => {
  handleAuthCallback.mockResolvedValue({ type: 'redirect', url: 'https://app.example/settings' })

  await AuthCallback.handleAuthCallback(href)

  expect(handleAuthCallback).toHaveBeenCalledWith(href)
  expect(invoke).toHaveBeenCalledTimes(1)
  expect(invoke).toHaveBeenCalledWith('Open.replaceUrl', 'https://app.example/settings')
})

const expectError = () => {
  expect(invoke).toHaveBeenCalledTimes(1)
  const [method, commands] = invoke.mock.calls[0]
  expect(method).toBe('Viewlet.executeCommands')
  expect(commands.map((command) => command[0])).toEqual(['Viewlet.createFunctionalRoot', 'Viewlet.setDom2', 'Viewlet.appendToBody'])
  expect(commands[1][2]).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ role: 'alert' }),
      expect.objectContaining({ text: 'Login denied.' }),
      expect.objectContaining({ href: 'https://app.example/' }),
    ]),
  )
}

test('shows an error with a link back to the app', async () => {
  handleAuthCallback.mockResolvedValue({ message: 'Login denied.', returnUrl: 'https://app.example/', type: 'error' })

  await AuthCallback.handleAuthCallback(href)

  expect(hydrate).toHaveBeenCalledTimes(1)
  expect(loadCssStyleSheets).toHaveBeenCalledWith(['/css/parts/Button.css', '/css/parts/AuthCallbackError.css'])
  expectError()
})

test('shows the error when styles cannot be loaded', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  hydrate.mockRejectedValue(new Error('theme not found'))
  handleAuthCallback.mockResolvedValue({ message: 'Login denied.', returnUrl: 'https://app.example/', type: 'error' })

  await AuthCallback.handleAuthCallback(href)

  expect(warn).toHaveBeenCalledTimes(1)
  expectError()
})
