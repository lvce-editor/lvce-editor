import { beforeEach, expect, jest, test } from '@jest/globals'

const rendererInvoke = jest.fn(async (..._args: unknown[]): Promise<unknown> => undefined)
const load = jest.fn(async (..._args: unknown[]): Promise<unknown> => [['Viewlet.create', 99]])
const executeViewletCommand = jest.fn(async (..._args: unknown[]) => {})
const resize = jest.fn(async (..._args: unknown[]): Promise<unknown> => [['Viewlet.setBounds']])
const dispose = jest.fn(async (..._args: unknown[]) => {})
const instances = new Map<unknown, unknown>()
const focusState = { value: 0 }
const quickPick = { opening: false }

jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke: rendererInvoke }))
jest.unstable_mockModule('../src/parts/ViewletManager/ViewletManager.js', () => ({ load }))
jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({ dispose, executeViewletCommand, resize }))
jest.unstable_mockModule('../src/parts/Id/Id.js', () => ({ create: () => 99 }))
jest.unstable_mockModule('../src/parts/FocusState/FocusState.js', () => ({ get: () => focusState.value }))
jest.unstable_mockModule('../src/parts/QuickPickOpening/QuickPickOpening.js', () => ({ isOpening: () => quickPick.opening }))
jest.unstable_mockModule('../src/parts/ApplicationRegistry/ApplicationRegistry.ts', () => ({ getOwner: () => undefined }))
jest.unstable_mockModule('../src/parts/ViewletStates/ViewletStates.js', () => ({
  getFocusedInstanceByType: () => 5,
  getInstance: (id: unknown) => instances.get(id),
}))

const SimpleBrowserHost = await import('../src/parts/SimpleBrowserHost/SimpleBrowserHost.js')
const WhenExpression = await import('../src/parts/WhenExpression/WhenExpression.js')

const bounds = { height: 100, width: 200, x: 0, y: 65 }

beforeEach(() => {
  jest.clearAllMocks()
  instances.clear()
  focusState.value = 0
  quickPick.opening = false
})

test('materializes an html preview as a child viewlet', async () => {
  instances.set(99, { state: { title: 'Doc' } })
  const result = await SimpleBrowserHost.materializePreview(5, 'html-preview:///%2Ftmp%2Fa.html', bounds)
  expect(result).toEqual({ previewUid: 99, title: 'Doc' })
  expect(load).toHaveBeenCalledWith(expect.objectContaining({ id: 'Preview', parentUid: 5, show: false, uid: 99, ...bounds }))
  expect(rendererInvoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.create', 99]])
})

test('materializes http pages in an extension view iframe', async () => {
  const result = await SimpleBrowserHost.materializePreview(5, 'https://example.com', bounds)
  expect(result).toEqual({ previewUid: 99, title: '' })
  expect(rendererInvoke).toHaveBeenCalledWith('Viewlet.loadModule', 'ExtensionView')
  expect(load).toHaveBeenCalledWith(expect.objectContaining({ id: 'ExtensionView', uri: 'browser-iframe:///https%3A%2F%2Fexample.com' }))
})

test('reloads, resizes and disposes previews', async () => {
  await SimpleBrowserHost.reloadPreview(7, 'https://example.com')
  expect(executeViewletCommand).toHaveBeenCalledWith(7, 'reloadBrowserIframe')
  await SimpleBrowserHost.resizePreviews([7, 8], bounds)
  expect(resize).toHaveBeenCalledTimes(2)
  expect(rendererInvoke).toHaveBeenCalledWith('Viewlet.sendMultiple', [['Viewlet.setBounds'], ['Viewlet.setBounds']])
  await SimpleBrowserHost.disposePreview(7)
  expect(dispose).toHaveBeenCalledWith(7)
})

test('focuses after full width only when the command palette is not involved', () => {
  expect(SimpleBrowserHost.shouldFocusAfterFullWidth(5)).toBe(true)
  focusState.value = WhenExpression.FocusQuickPickInput
  expect(SimpleBrowserHost.shouldFocusAfterFullWidth(5)).toBe(false)
  focusState.value = 0
  quickPick.opening = true
  expect(SimpleBrowserHost.shouldFocusAfterFullWidth(5)).toBe(false)
})

test('reports the focused browser instance', () => {
  expect(SimpleBrowserHost.isFocusedInstance(5)).toBe(true)
  expect(SimpleBrowserHost.isFocusedInstance(6)).toBe(false)
})

test('tells the layout about tab drags', async () => {
  await SimpleBrowserHost.setTabDragging(5, true)
  expect(executeViewletCommand).not.toHaveBeenCalled()
  instances.set('Layout', { state: { uid: 1 } })
  await SimpleBrowserHost.setTabDragging(5, true)
  await SimpleBrowserHost.setTabDragging(5, false)
  expect(executeViewletCommand).toHaveBeenNthCalledWith(1, 1, 'beginBrowserTabDrag', 5)
  expect(executeViewletCommand).toHaveBeenNthCalledWith(2, 1, 'endBrowserTabDrag', 5)
})
