import { beforeEach, expect, jest, test } from '@jest/globals'
import * as ErrorCodes from '../src/parts/ErrorCodes/ErrorCodes.js'
import * as ExtensionManifestStatus from '../src/parts/ExtensionManifestStatus/ExtensionManifestStatus.js'

beforeEach(() => {
  jest.resetAllMocks()
  ExtensionMetaState.state.webExtensions = []
  LanguagesState.state.registeredLanguages = []
  LanguagesState.clearContributions()
  WebViews.removeMany(WebViews.get())
})

jest.unstable_mockModule('../src/parts/Command/Command.js', () => {
  return {
    execute: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})
jest.unstable_mockModule('../src/parts/Logger/Logger.js', () => {
  return {
    error: jest.fn(() => {}),
  }
})
jest.unstable_mockModule('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

const ExtensionMeta = await import('../src/parts/ExtensionMeta/ExtensionMeta.js')
const Command = await import('../src/parts/Command/Command.js')
const ExtensionManagementWorker = await import('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js')
const ExtensionMetaState = await import('../src/parts/ExtensionMetaState/ExtensionMetaState.js')
const Languages = await import('../src/parts/Languages/Languages.js')
const LanguagesState = await import('../src/parts/LanguagesState/LanguagesState.js')
const WebViews = await import('../src/parts/WebViews/WebViews.ts')
const Logger = await import('../src/parts/Logger/Logger.js')
const commandExecute = Command.execute as any
const extensionManagementInvoke = ExtensionManagementWorker.invoke as any

test('addWebExtension adds the manifest to extension management before notifying views', async () => {
  const manifest = {
    id: 'test.dynamic-extension',
    name: 'Dynamic Extension',
    path: 'https://example.com/dynamic-extension',
  }
  extensionManagementInvoke.mockImplementation(async (command) => {
    return command === 'Extensions.addWebExtension' ? manifest : undefined
  })
  commandExecute.mockImplementation(async () => undefined)

  await ExtensionMeta.addWebExtension(manifest.path)

  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith('Extensions.addExtension', manifest)
  expect(Command.execute).toHaveBeenCalledWith('Layout.handleExtensionsChanged')
  expect(extensionManagementInvoke.mock.invocationCallOrder[0]).toBeLessThan(commandExecute.mock.invocationCallOrder[0])
  expect(ExtensionMetaState.state.webExtensions).toEqual([
    {
      ...manifest,
      status: ExtensionManifestStatus.Resolved,
    },
  ])
})

test('addWebExtension does not notify views when no extension was added', async () => {
  extensionManagementInvoke.mockImplementation(async () => undefined)

  await ExtensionMeta.addWebExtension('https://example.com/dynamic-extension')

  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith('Extensions.addWebExtension', 'https://example.com/dynamic-extension')
  expect(Command.execute).not.toHaveBeenCalled()
})

const mockManifests = (manifests: Readonly<Record<string, any>>) => {
  extensionManagementInvoke.mockImplementation(async (command: string, path: string) => {
    return command === 'Extensions.addWebExtension' ? structuredClone(manifests[path]) : undefined
  })
  commandExecute.mockImplementation(async () => undefined)
}

test('removeWebExtension removes the manifest, languages and web views', async () => {
  mockManifests({
    '/one': { path: '/one', languages: [{ id: 'one', extensions: ['.one'], tokenize: 'one.js' }], webViews: [{ id: 'one' }] },
    '/two': { path: '/two', languages: [{ id: 'two', extensions: ['.two'] }], webViews: [{ id: 'two' }] },
  })
  await ExtensionMeta.addWebExtension('/one')
  await ExtensionMeta.addWebExtension('/two')
  expect(Languages.getLanguageId('/a.one')).toBe('one')

  await ExtensionMeta.removeWebExtension('/one')

  expect(ExtensionMetaState.state.webExtensions.map((manifest) => manifest.path)).toEqual(['/two'])
  expect(WebViews.get().map((webView) => webView.id)).toEqual(['two'])
  expect(Languages.getLanguageId('/a.one')).toBe('unknown')
  expect(LanguagesState.getTokenizeFunctionPath('one')).toBe('')
  expect(Languages.getLanguageId('/a.two')).toBe('two')
  expect(ExtensionManagementWorker.invoke).toHaveBeenLastCalledWith('Extensions.removeWebExtension', '/one')
})

test('removeWebExtension restores overwritten languages in any removal order', async () => {
  await Languages.addLanguages([{ id: 'builtin', extensions: ['.x'], fileNames: ['xfile'], firstLine: '^x', tokenize: '/builtin.js' }])
  mockManifests({
    '/one': { path: '/one', languages: [{ id: 'one', extensions: ['.x'], fileNames: ['xfile'], firstLine: '^one' }] },
    '/two': {
      path: '/two',
      languages: [
        { id: 'builtin', extensions: ['.y'], tokenize: 'two.js' },
        { id: 'two', extensions: ['.x'] },
      ],
    },
  })
  await ExtensionMeta.addWebExtension('/one')
  await ExtensionMeta.addWebExtension('/two')
  expect(LanguagesState.getTokenizeFunctionPath('builtin')).toBe('/two/two.js')

  await ExtensionMeta.removeWebExtension('/one')
  expect(Languages.getLanguageId('/a.x')).toBe('two')
  expect(Languages.getLanguageId('/xfile')).toBe('builtin')
  expect(Languages.getLanguageIdByFirstLine('one')).toBe('unknown')

  await ExtensionMeta.removeWebExtension('/two')
  expect(Languages.getLanguageId('/a.x')).toBe('builtin')
  expect(Languages.getLanguageId('/a.y')).toBe('unknown')
  expect(Languages.getLanguageIdByFirstLine('x')).toBe('builtin')
  expect(LanguagesState.getTokenizeFunctionPath('builtin')).toBe('/builtin.js')
})

test('removeWebExtension can be called twice and for an unknown path', async () => {
  mockManifests({ '/one': { path: '/one' } })
  await ExtensionMeta.addWebExtension('/one')

  await ExtensionMeta.removeWebExtension('/one')
  await ExtensionMeta.removeWebExtension('/one')
  await ExtensionMeta.removeWebExtension('/unknown')

  expect(ExtensionMetaState.state.webExtensions).toEqual([])
})

test('removeWebExtension cleans up the local state when extension management fails', async () => {
  mockManifests({ '/one': { path: '/one', webViews: [{ id: 'one' }] } })
  await ExtensionMeta.addWebExtension('/one')
  extensionManagementInvoke.mockImplementation(async () => {
    throw new Error('remove failed')
  })

  await expect(ExtensionMeta.removeWebExtension('/one')).rejects.toThrow('remove failed')

  expect(ExtensionMetaState.state.webExtensions).toEqual([])
  expect(WebViews.get()).toEqual([])
})

test('organizeExtensions', () => {
  expect(
    ExtensionMeta.organizeExtensions([
      {
        id: 'builtin.language-basics-css',
        name: 'Language Basics CSS',
        description: 'Provides syntax highlighting and bracket matching in CSS files.',
        languages: [
          {
            id: 'css',
            extensions: ['.css'],
            tokenize: 'src/tokenizeCss.js',
          },
        ],
        path: '/test/builtin.language-basics-css',
        status: ExtensionManifestStatus.Resolved,
      },
      {
        path: '/test/language-basics-markdown',
        status: ExtensionManifestStatus.Rejected,
        reason: {
          jse_shortmsg: 'Failed to load extension "language-basics-markdown": Failed to load extension manifest',
          jse_cause: {
            errno: -20,
            code: ErrorCodes.ENOTDIR,
            syscall: 'open',
            path: '/test/language-basics-markdown/extension.json',
          },
          jse_info: {},
          message:
            'Failed to load extension "language-basics-markdown": Failed to load extension manifest: ENOTDIR: not a directory, open \'/test/language-basics-markdown/extension.json\'',
          code: 'E_LOADING_EXTENSION_MANIFEST_FAilED',
          originalStack: "Error: ENOTDIR: not a directory, open '/test/language-basics-markdown/extension.json'",
        },
      },
    ]),
  ).toEqual({
    rejected: [
      {
        path: '/test/language-basics-markdown',
        reason: {
          code: 'E_LOADING_EXTENSION_MANIFEST_FAilED',
          jse_cause: {
            code: ErrorCodes.ENOTDIR,
            errno: -20,
            path: '/test/language-basics-markdown/extension.json',
            syscall: 'open',
          },
          jse_info: {},
          jse_shortmsg: 'Failed to load extension "language-basics-markdown": Failed to load extension manifest',
          message:
            'Failed to load extension "language-basics-markdown": Failed to load extension manifest: ENOTDIR: not a directory, open \'/test/language-basics-markdown/extension.json\'',
          originalStack: "Error: ENOTDIR: not a directory, open '/test/language-basics-markdown/extension.json'",
        },
        status: ExtensionManifestStatus.Rejected,
      },
    ],
    resolved: [
      {
        description: 'Provides syntax highlighting and bracket matching in CSS files.',
        id: 'builtin.language-basics-css',
        languages: [
          {
            extensions: ['.css'],
            id: 'css',
            tokenize: 'src/tokenizeCss.js',
          },
        ],
        name: 'Language Basics CSS',
        path: '/test/builtin.language-basics-css',
        status: ExtensionManifestStatus.Resolved,
      },
    ],
  })
})

test('handleRejectedExtension - ignore ENOTDIR error', async () => {
  // @ts-ignore
  Command.execute.mockImplementation(() => {})
  await ExtensionMeta.handleRejectedExtensions([
    {
      path: '/test/language-basics-markdown',
      status: ExtensionManifestStatus.Rejected,
      reason: {
        jse_shortmsg: 'Failed to load extension "language-basics-markdown": Failed to load extension manifest',
        jse_cause: {
          errno: -20,
          code: ErrorCodes.ENOTDIR,
          syscall: 'open',
          path: '/test/language-basics-markdown/extension.json',
        },
        jse_info: {},
        message:
          'Failed to load extension "language-basics-markdown": Failed to load extension manifest: ENOTDIR: not a directory, open \'/test/language-basics-markdown/extension.json\'',
        code: ErrorCodes.ENOTDIR,
        originalStack: "Error: ENOTDIR: not a directory, open '/test/language-basics-markdown/extension.json'",
      },
    },
  ])
  expect(Command.execute).not.toHaveBeenCalled()
})

test('handleRejectedExtension - ignore E_MANIFEST_NOT_FOUND error', async () => {
  // @ts-ignore
  Command.execute.mockImplementation(() => {})
  await ExtensionMeta.handleRejectedExtensions([
    {
      path: '/test/abc',
      status: ExtensionManifestStatus.Rejected,
      reason: {
        jse_shortmsg: 'Failed to load extension "abc": Failed to load extension manifest',
        jse_cause: {
          errno: -2,
          code: ErrorCodes.E_MANIFEST_NOT_FOUND,
          syscall: 'open',
          path: '/test/abc/extension.json',
        },
        jse_info: {},
        message: 'Failed to load extension "abc": Failed to load extension manifest: File not found \'/test/abc/extension.json\'',
        code: ErrorCodes.E_MANIFEST_NOT_FOUND,
        originalStack: "Error: File not found '/test/abc/extension.json'",
      },
    },
  ])
  expect(Command.execute).not.toHaveBeenCalled()
})

test('handleRejectedExtension - show error message for other error', async () => {
  // @ts-ignore
  Command.execute.mockImplementation(() => {})
  await ExtensionMeta.handleRejectedExtensions([
    {
      path: '/test/abc',
      status: ExtensionManifestStatus.Rejected,
      reason: {
        message: 'TypeError: x is not a function',
      },
    },
  ])
  expect(Logger.error).toHaveBeenCalledTimes(1)
  expect(Logger.error).toHaveBeenCalledWith('TypeError: x is not a function\n\n')
})

test('filterByMatchingEvent', () => {
  expect(
    ExtensionMeta.filterByMatchingEvent(
      [
        {
          activation: ['onCommand:xyz'],
        },
      ],
      'onCommand:xyz',
    ),
  ).toEqual([
    {
      activation: ['onCommand:xyz'],
    },
  ])
})

test('filterByMatchingEvent ignores disabled extensions', () => {
  expect(
    ExtensionMeta.filterByMatchingEvent(
      [
        {
          activation: ['onCommand:xyz'],
          disabled: true,
        },
      ],
      'onCommand:xyz',
    ),
  ).toEqual([])
})
