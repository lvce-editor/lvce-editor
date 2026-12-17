import { beforeEach, expect, jest, test } from '@jest/globals'
import * as JsonRpcVersion from '../src/parts/JsonRpcVersion/JsonRpcVersion.js'
import * as PlatformType from '../src/parts/PlatformType/PlatformType.js'

beforeEach(() => {
  jest.resetAllMocks()
  jest.resetModules()
})

// TODO would need to test different platforms

test.skip('openFolder', async () => {
  // @ts-ignore
  SharedProcess.invoke.mockImplementation(() => {
    return ['/tmp/some-folder']
  })
  const Dialog = await import('../src/parts/Dialog/Dialog.js')

  // @ts-ignore
  RendererProcess.invoke.mockImplementation(() => {})
  // @ts-ignore
  await Dialog.openFolder()
  // @ts-ignore
  expect(SharedProcess.invoke).toHaveBeenCalledTimes(1)
  // @ts-ignore
  expect(SharedProcess.invoke).toHaveBeenCalledWith({
    jsonrpc: JsonRpcVersion.Two,
    id: expect.any(Number),
    method: 8307,
    params: [],
  })
})

test('openFolder - electron', async () => {
  const uri = 'file:///home/simon/Downloads/aegypten/2025%20%C3%84gypten'
  jest.unstable_mockModule('../src/parts/Platform/Platform.js', () => {
    return {
      platform: PlatformType.Electron,
      getPlatform: jest.fn(() => {
        return PlatformType.Electron
      }),
      assetDir: '',
    }
  })
  jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => {
    return {
      invoke: jest.fn(),
    }
  })
  jest.unstable_mockModule('../src/parts/ElectronDialog/ElectronDialog.js', () => {
    return {
      showOpenDialog: jest.fn(() => {
        return uri
      }),
      showMessageBox: jest.fn(() => {
        throw new Error('not implemented')
      }),
    }
  })

  jest.unstable_mockModule('../src/parts/Command/Command.js', () => {
    return {
      execute: jest.fn(),
    }
  })

  const ElectronDialog = await import('../src/parts/ElectronDialog/ElectronDialog.js')
  const Command = await import('../src/parts/Command/Command.js')
  const OpenFolder = await import('../src/parts/OpenFolder/OpenFolder.js')
  await OpenFolder.openFolder()
  expect(ElectronDialog.showOpenDialog).toHaveBeenCalledTimes(1)
  expect(ElectronDialog.showOpenDialog).toHaveBeenCalledWith('Open Folder', ['openDirectory', 'dontAddToRecent', 'showHiddenFiles'])
  expect(Command.execute).toHaveBeenCalledWith('Workspace.setUri', uri)
})

test('openFolder - electron does nothing when the dialog is canceled', async () => {
  jest.unstable_mockModule('../src/parts/Platform/Platform.js', () => ({
    getPlatform: () => PlatformType.Electron,
    assetDir: '',
  }))
  const showOpenDialog = jest.fn<(title: string, properties: string[]) => Promise<string | undefined>>().mockResolvedValue(undefined)
  const showMessageBox = jest.fn()
  jest.unstable_mockModule('../src/parts/ElectronDialog/ElectronDialog.js', () => ({ showOpenDialog, showMessageBox }))
  const execute = jest.fn()
  jest.unstable_mockModule('../src/parts/Command/Command.js', () => ({ execute }))
  const OpenFolder = await import('../src/parts/OpenFolderElectron/OpenFolderElectron.js')
  await expect(OpenFolder.openFolder()).resolves.toBeUndefined()
  expect(execute).not.toHaveBeenCalled()
  expect(showMessageBox).not.toHaveBeenCalled()
})

test.each(['picker', 'workspace'])('openFolder - electron reports a %s failure', async (stage) => {
  const uri = 'file:///tmp/workspace'
  const error = new Error('Permission denied')
  jest.unstable_mockModule('../src/parts/Platform/Platform.js', () => ({
    getPlatform: () => PlatformType.Electron,
    assetDir: '',
  }))
  const showOpenDialog = jest.fn<() => Promise<string>>().mockResolvedValue(uri)
  const execute = jest.fn<() => Promise<boolean>>().mockResolvedValue(true)
  if (stage === 'picker') {
    showOpenDialog.mockRejectedValue(error)
  } else {
    execute.mockRejectedValue(error)
  }
  const showMessageBox = jest.fn<(_options: unknown) => Promise<number>>().mockResolvedValue(0)
  const logError = jest.fn()
  jest.unstable_mockModule('../src/parts/ElectronDialog/ElectronDialog.js', () => ({ showOpenDialog, showMessageBox }))
  jest.unstable_mockModule('../src/parts/Command/Command.js', () => ({ execute }))
  jest.unstable_mockModule('../src/parts/Logger/Logger.js', () => ({ error: logError }))

  const { getMenuEntries } = await import('../src/parts/MenuEntriesFile/MenuEntriesFile.js')
  const { Commands } = await import('../src/parts/Dialog/Dialog.ipc.js')
  const entry = getMenuEntries().find(({ id }) => id === 'openFolder')
  expect(entry?.command).toBe('Dialog.openFolder')

  await Commands.openFolder()

  expect(logError).toHaveBeenCalledWith('Failed to Open Folder', error)
  expect(showMessageBox).toHaveBeenCalledWith({
    buttons: ['OK'],
    message: 'Permission denied',
    title: 'Failed to Open Folder',
    type: 'error',
  })
})
