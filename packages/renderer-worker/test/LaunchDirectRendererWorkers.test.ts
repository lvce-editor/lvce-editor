/* eslint-disable jest/no-restricted-jest-methods -- Worker launch tests use ESM module mocks for transport dependencies. */
import { beforeEach, expect, jest, test } from '@jest/globals'

const ipc = {
  send(): void {},
}

jest.unstable_mockModule('../src/parts/GetConfiguredWorkerUrl/GetConfiguredWorkerUrl.ts', () => ({
  getConfiguredWorkerUrl: jest.fn(() => 'file:///worker.js'),
}))
jest.unstable_mockModule('../src/parts/GetPortTuple/GetPortTuple.js', () => ({
  getPortTuple: jest.fn(() => ({ port1: 'worker-port', port2: 'renderer-process-port' })),
}))
jest.unstable_mockModule('../src/parts/HandleIpc/HandleIpc.js', () => ({
  handleIpc: jest.fn(),
}))
jest.unstable_mockModule('../src/parts/ShouldUsePreloadedWorker/ShouldUsePreloadedWorker.ts', () => ({
  shouldUsePreloadedWorker: jest.fn(() => false),
}))
jest.unstable_mockModule('../src/parts/IpcParent/IpcParent.js', () => ({
  create: jest.fn(async () => ipc),
}))
jest.unstable_mockModule('../src/parts/JsonRpc/JsonRpc.js', () => ({
  invoke: jest.fn(async () => undefined),
  invokeAndTransfer: jest.fn(async () => undefined),
}))
jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({
  handleQuickPickExtensionHostMessagePort: jest.fn(async () => undefined),
  invokeAndTransfer: jest.fn(async () => undefined),
}))
jest.unstable_mockModule('../src/parts/ExtensionManagementWorker/ExtensionManagementWorker.js', () => ({
  invokeAndTransfer: jest.fn(async () => undefined),
}))
jest.unstable_mockModule('../src/parts/EditorWorker/EditorWorker.ts', () => ({
  invoke: jest.fn(async () => undefined),
  invokeAndTransfer: jest.fn(async () => undefined),
}))

const GetPortTuple = await import('../src/parts/GetPortTuple/GetPortTuple.js')
const EditorWorker = await import('../src/parts/EditorWorker/EditorWorker.ts')
const IpcParent = await import('../src/parts/IpcParent/IpcParent.js')
const IpcParentType = await import('../src/parts/IpcParentType/IpcParentType.js')
const JsonRpc = await import('../src/parts/JsonRpc/JsonRpc.js')
const LaunchAboutViewWorker = await import('../src/parts/LaunchAboutViewWorker/LaunchAboutViewWorker.js')
const LaunchActivityBarWorker = await import('../src/parts/LaunchActivityBarWorker/LaunchActivityBarWorker.ts')
const LaunchChatDebugViewWorker = await import('../src/parts/LaunchChatDebugViewWorker/LaunchChatDebugViewWorker.js')
const LaunchDiffViewWorker = await import('../src/parts/LaunchDiffViewWorker/LaunchDiffViewWorker.js')
const LaunchExtensionSearchViewWorker = await import('../src/parts/LaunchExtensionSearchViewWorker/LaunchExtensionSearchViewWorker.js')
const LaunchKeyBindingsViewWorker = await import('../src/parts/LaunchKeyBindingsViewWorker/LaunchKeyBindingsViewWorker.js')
const LaunchLanguageModelsViewWorker = await import('../src/parts/LaunchLanguageModelsViewWorker/LaunchLanguageModelsViewWorker.js')
const LaunchMainAreaWorker = await import('../src/parts/LaunchMainAreaWorker/LaunchMainAreaWorker.ts')
const LaunchOutputViewWorker = await import('../src/parts/LaunchOutputViewWorker/LaunchOutputViewWorker.js')
const LaunchPanelWorker = await import('../src/parts/LaunchPanelWorker/LaunchPanelWorker.ts')
const LaunchProblemsWorker = await import('../src/parts/LaunchProblemsWorker/LaunchProblemsWorker.ts')
const LaunchProcessExplorerWorker = await import('../src/parts/LaunchProcessExplorerWorker/LaunchProcessExplorerWorker.js')
const LaunchFileWatcherViewWorker = await import('../src/parts/LaunchFileWatcherViewWorker/LaunchFileWatcherViewWorker.js')
const LaunchQuickPickWorker = await import('../src/parts/LaunchQuickPickWorker/LaunchQuickPickWorker.js')
const LaunchRunningExtensionsViewWorker = await import('../src/parts/LaunchRunningExtensionsViewWorker/LaunchRunningExtensionsViewWorker.ts')
const LaunchSettingsViewWorker = await import('../src/parts/LaunchSettingsViewWorker/LaunchSettingsViewWorker.js')
const LaunchSourceControlWorker = await import('../src/parts/LaunchSourceControlWorker/LaunchSourceControlWorker.js')
const LaunchStatusBarWorker = await import('../src/parts/LaunchStatusBarWorker/LaunchStatusBarWorker.js')
const LaunchTextSearchViewWorker = await import('../src/parts/LaunchTextSearchViewWorker/LaunchTextSearchViewWorker.js')
const LaunchTitleBarWorker = await import('../src/parts/LaunchTitleBarWorker/LaunchTitleBarWorker.js')
const RendererProcess = await import('../src/parts/RendererProcess/RendererProcess.js')

const LaunchOutlineViewWorker = await import('../src/parts/LaunchOutlineViewWorker/LaunchOutlineViewWorker.ts')
const LaunchPortsViewWorker = await import('../src/parts/LaunchPortsViewWorker/LaunchPortsViewWorker.ts')
const LaunchPreviewWorker = await import('../src/parts/LaunchPreviewWorker/LaunchPreviewWorker.js')
const LaunchComponentStateWorker = await import('../src/parts/LaunchComponentStateWorker/LaunchComponentStateWorker.js')
const LaunchDialogWorker = await import('../src/parts/LaunchDialogWorker/LaunchDialogWorker.js')
const LaunchIframeInspectorWorker = await import('../src/parts/LaunchIframeInspectorWorker/LaunchIframeInspectorWorker.js')

beforeEach(() => {
  jest.clearAllMocks()
})

test.each([
  ['Outline', LaunchOutlineViewWorker.launchOutlineViewWorker, 'Outline.handleMessagePort', 'Outline'],
  ['Ports', LaunchPortsViewWorker.launchPortsViewWorker, 'Ports.handleMessagePort', 'Ports'],
  ['Preview', LaunchPreviewWorker.launchPreviewWorker, 'Preview.handleMessagePort', 'Preview'],
  ['ComponentState', LaunchComponentStateWorker.launchComponentStateWorker, 'ComponentState.handleMessagePort', 'ComponentState'],
  ['Dialog', LaunchDialogWorker.launchDialogWorker, 'Dialog.handleMessagePort', 'Dialog'],

  ['about', LaunchAboutViewWorker.launchAboutViewWorker, 'About.handleMessagePort', 'About'],
  ['activity bar', LaunchActivityBarWorker.launchActivityBarWorker, 'ActivityBar.handleMessagePort', 'ActivityBar'],
  ['chat debug', LaunchChatDebugViewWorker.launchChatDebugViewWorker, 'ChatDebug.handleMessagePort', 'ChatDebug'],
  ['diff', LaunchDiffViewWorker.launchDiffViewWorker, 'DiffView.handleMessagePort', 'DiffView'],
  ['extension search', LaunchExtensionSearchViewWorker.launchExtensionSearchViewWorker, 'SearchExtensions.handleMessagePort', 'SearchExtensions'],
  ['keybindings', LaunchKeyBindingsViewWorker.launchKeyBindingsViewWorker, 'KeyBindings.handleMessagePort', 'KeyBindings'],
  ['language models', LaunchLanguageModelsViewWorker.launchLanguageModelsViewWorker, 'LanguageModels.handleMessagePort', 'LanguageModels'],
  ['output', LaunchOutputViewWorker.launchOutputViewWorker, 'Output.handleMessagePort', 'Output'],
  ['panel', LaunchPanelWorker.launchPanelWorker, 'Panel.handleMessagePort', 'Panel'],
  ['problems', LaunchProblemsWorker.launchProblemsWorker, 'Problems.handleMessagePort', 'Problems'],
  ['process explorer', LaunchProcessExplorerWorker.launchProcessExplorerWorker, 'ProcessExplorer.handleMessagePort', 'ProcessExplorer'],
  ['file watcher explorer', LaunchFileWatcherViewWorker.launchFileWatcherViewWorker, 'FileWatcherExplorer.handleMessagePort', 'FileWatcherExplorer'],
  ['quick pick', LaunchQuickPickWorker.launchQuickPickWorker, 'QuickPick.handleRendererProcessMessagePort', 'QuickPick'],
  ['source control', LaunchSourceControlWorker.launchSourceControlWorker, 'SourceControl.handleRendererProcessMessagePort', 'SourceControl'],
  [
    'running extensions',
    LaunchRunningExtensionsViewWorker.launchRunningExtensionsViewWorker,
    'RunningExtensions.handleMessagePort',
    'RunningExtensions',
  ],
  ['settings', LaunchSettingsViewWorker.launchSettingsViewWorker, 'Settings.handleMessagePort', 'Settings'],
  ['status bar', LaunchStatusBarWorker.launchStatusBarWorker, 'StatusBar.handleMessagePort', 'StatusBar'],
  ['text search', LaunchTextSearchViewWorker.launchTextSearchViewWorker, 'TextSearch.handleMessagePort', 'TextSearch'],
  ['title bar', LaunchTitleBarWorker.launchTitleBarWorker, 'TitleBar.handleMessagePort', 'TitleBar'],
] as const)('%s worker connects directly to the renderer process', async (_name, launch, command, rpcId) => {
  await launch()

  expect(GetPortTuple.getPortTuple).toHaveBeenCalledTimes(launch === LaunchQuickPickWorker.launchQuickPickWorker ? 2 : 1)
  expect(JsonRpc.invokeAndTransfer).toHaveBeenCalledWith(ipc, command, 'worker-port')
  expect(RendererProcess.invokeAndTransfer).toHaveBeenCalledWith('HandleMessagePort.handleMessagePort', 'renderer-process-port', rpcId)
  if (launch === LaunchQuickPickWorker.launchQuickPickWorker) {
    expect(RendererProcess.handleQuickPickExtensionHostMessagePort).toHaveBeenCalledWith('renderer-process-port')
  }
})

test('Iframe Inspector retains its legacy renderer connection', async () => {
  await LaunchIframeInspectorWorker.launchIframeInspectorWorker()

  expect(GetPortTuple.getPortTuple).not.toHaveBeenCalled()
  expect(JsonRpc.invokeAndTransfer).not.toHaveBeenCalled()
  expect(RendererProcess.invokeAndTransfer).not.toHaveBeenCalled()
})

test('main area worker connects directly to the renderer process', async () => {
  await LaunchMainAreaWorker.launchMainAreaWorker()

  expect(IpcParent.create).toHaveBeenCalledWith({
    id: expect.any(Number),
    method: IpcParentType.ModuleWorkerAndWorkaroundForChromeDevtoolsBug,
    name: 'Main Area Worker',
    url: 'file:///worker.js',
  })
  expect(GetPortTuple.getPortTuple).toHaveBeenCalledTimes(1)
  expect(JsonRpc.invokeAndTransfer).toHaveBeenCalledWith(ipc, 'MainArea.handleMessagePort', 'worker-port')
  expect(RendererProcess.invokeAndTransfer).toHaveBeenCalledWith('HandleMessagePort.handleMessagePort', 'renderer-process-port', 'MainArea')
})

test('status bar worker listens for editor status changes over a direct connection', async () => {
  await LaunchStatusBarWorker.launchStatusBarWorker()

  expect(EditorWorker.invokeAndTransfer).toHaveBeenCalledWith('HandleMessagePort.handleMessagePort', expect.any(MessagePort), 2001)
  expect(JsonRpc.invokeAndTransfer).toHaveBeenCalledWith(ipc, 'StatusBar.handleMessagePort', expect.any(MessagePort), false)
  expect(EditorWorker.invoke).toHaveBeenCalledWith('Listener.register', 2, 2001)
})
