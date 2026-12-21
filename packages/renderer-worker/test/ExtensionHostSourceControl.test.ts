/* eslint-disable jest/no-restricted-jest-methods */
import { beforeEach, expect, jest, test } from '@jest/globals'

beforeEach(() => {
  jest.resetAllMocks()
})

jest.unstable_mockModule('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js', () => {
  return {
    invoke: jest.fn(() => {
      throw new Error('not implemented')
    }),
  }
})

const ExtensionHostSourceControl = await import('../src/parts/ExtensionHost/ExtensionHostSourceControl.js')
const ExtensionManagementWorker = await import('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js')
const extensionManagementInvoke = ExtensionManagementWorker.invoke as any

test('acceptInput', async () => {
  // @ts-ignore
  extensionManagementInvoke.mockImplementation(async () => {
    return { found: true, result: undefined }
  })
  expect(await ExtensionHostSourceControl.acceptInput('git', 'message')).toBeUndefined()
  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith(
    'Extensions.executeSourceControlProvider',
    'git',
    'executeSourceControlAcceptInput',
    'message',
  )
})

test('acceptInput - error', async () => {
  // @ts-ignore
  extensionManagementInvoke.mockImplementation(async () => {
    throw new TypeError('x is not a function')
  })
  await expect(ExtensionHostSourceControl.acceptInput()).rejects.toThrow(new TypeError('x is not a function'))
})

test('getChangedFiles - no provider', async () => {
  extensionManagementInvoke.mockResolvedValue({ found: false })
  await expect(ExtensionHostSourceControl.getChangedFiles('missing')).rejects.toThrow(new Error('No source control provider found'))
})

test('getEnabledProviderIds', async () => {
  extensionManagementInvoke.mockResolvedValue(['git'])
  await expect(ExtensionHostSourceControl.getEnabledProviderIds('file', '/workspace')).resolves.toEqual(['git'])
  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith('Extensions.getEnabledSourceControlProviderIds', 'file', '/workspace')
})

test('getDefaultCommitMessage forwards the workspace path', async () => {
  extensionManagementInvoke.mockResolvedValue({ found: true, result: "Merge branch 'feature'" })
  await expect(ExtensionHostSourceControl.getDefaultCommitMessage('git', '/workspace')).resolves.toBe("Merge branch 'feature'")
  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith(
    'Extensions.executeSourceControlProvider',
    'git',
    'executeSourceControlGetDefaultCommitMessage',
    '/workspace',
  )
})

// TODO test getChangedFiles

test('getFileBefore reads the HEAD version without a ref', async () => {
  extensionManagementInvoke.mockResolvedValue({ found: true, result: 'head content' })
  await expect(ExtensionHostSourceControl.getFileBefore('git', 'src/a.ts')).resolves.toBe('head content')
  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith(
    'Extensions.executeSourceControlProvider',
    'git',
    'executeSourceControlGetFileBefore',
    'src/a.ts',
  )
})

test('getFileBefore forwards the requested version to the provider', async () => {
  extensionManagementInvoke.mockResolvedValue({ found: true, result: 'index content' })
  await expect(ExtensionHostSourceControl.getFileBefore('git', 'src/a.ts', 'INDEX')).resolves.toBe('index content')
  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith(
    'Extensions.executeSourceControlProvider',
    'git',
    'executeSourceControlGetFileBefore',
    'src/a.ts',
    'INDEX',
  )
})

test('getProgress forwards the query to the isolated provider', async () => {
  extensionManagementInvoke.mockResolvedValue({ found: true, result: true })
  await expect(ExtensionHostSourceControl.getProgress('git')).resolves.toBe(true)
  expect(ExtensionManagementWorker.invoke).toHaveBeenCalledWith('Extensions.executeSourceControlProvider', 'git', 'executeSourceControlGetProgress')
})
