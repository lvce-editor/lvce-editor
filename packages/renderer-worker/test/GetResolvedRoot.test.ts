import { beforeEach, expect, jest, test } from '@jest/globals'
import * as PlatformType from '../src/parts/PlatformType/PlatformType.js'

beforeEach(() => {
  jest.resetAllMocks()
  jest.resetModules()
})

jest.unstable_mockModule('../src/parts/Platform/Platform.js', () => {
  return {
    assetDir: '',
    getPlatform: jest.fn(() => {
      return PlatformType.Remote
    }),
  }
})

jest.unstable_mockModule('../src/parts/Preferences/Preferences.js', () => {
  return {
    get: jest.fn(),
  }
})

jest.unstable_mockModule('../src/parts/Command/Command.js', () => {
  return {
    execute: jest.fn(),
  }
})

jest.unstable_mockModule('../src/parts/SharedProcess/SharedProcess.js', () => {
  return {
    invoke: jest.fn(),
  }
})

const Platform = await import('../src/parts/Platform/Platform.js')
const Command = await import('../src/parts/Command/Command.js')
const SharedProcess = await import('../src/parts/SharedProcess/SharedProcess.js')
const GetResolvedRoot = await import('../src/parts/GetResolvedRoot/GetResolvedRoot.js')

test('getResolvedRoot - prefers explicit cli workspace over session storage', async () => {
  const sessionWorkspace = {
    homeDir: '/home/test',
    path: '/test/previous-workspace',
    pathSeparator: '/',
    source: 'session-storage',
    uri: 'file:///test/previous-workspace',
  }
  const cliWorkspace = {
    homeDir: '/home/test',
    path: '/test/cli-workspace',
    pathSeparator: '/',
    source: 'shared-process-cli-arg',
    uri: 'file:///test/cli-workspace',
  }
  // @ts-ignore
  Command.execute.mockImplementation(() => {
    return sessionWorkspace
  })
  // @ts-ignore
  SharedProcess.invoke.mockImplementation(() => {
    return cliWorkspace
  })
  const workspaceUri = 'file:///test/cli-workspace'
  const resolvedRoot = await GetResolvedRoot.getResolvedRoot('http://localhost:3000', workspaceUri)
  expect(resolvedRoot).toEqual(cliWorkspace)
  expect(SharedProcess.invoke).toHaveBeenCalledWith('Workspace.resolveRoot', 'http://localhost:3000', workspaceUri)
})

test('getResolvedRoot - keeps session workspace when no cli workspace was provided', async () => {
  const sessionWorkspace = {
    homeDir: '/home/test',
    path: '/test/previous-workspace',
    pathSeparator: '/',
    source: 'session-storage',
    uri: 'file:///test/previous-workspace',
  }
  const defaultWorkspace = {
    homeDir: '/home/test',
    path: '/test/playground',
    pathSeparator: '/',
    source: 'shared-process-default',
    uri: 'file:///test/playground',
  }
  // @ts-ignore
  Command.execute.mockImplementation(() => {
    return sessionWorkspace
  })
  // @ts-ignore
  SharedProcess.invoke.mockImplementation(() => {
    return defaultWorkspace
  })
  const resolvedRoot = await GetResolvedRoot.getResolvedRoot('http://localhost:3000')
  expect(resolvedRoot).toEqual(sessionWorkspace)
  expect(SharedProcess.invoke).toHaveBeenCalledWith('Workspace.resolveRoot', 'http://localhost:3000', '')
})

test('web workspace restores the credential-free remote URI from the Pages hash', async () => {
  // @ts-ignore
  Platform.getPlatform.mockReturnValue(PlatformType.Web)
  const uri = 'remote-server://remote.example/home/test/project'
  const resolved = await GetResolvedRoot.getResolvedRoot(`https://example.com/lvce-editor/#workspace=${encodeURIComponent(uri)}`)
  expect(resolved).toMatchObject({ path: uri, pathSeparator: '/', uri })
})
