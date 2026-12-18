import { expect, jest, test } from '@jest/globals'
import * as GetRemoteUrl from '../src/parts/GetRemoteUrl/GetRemoteUrl.js'

jest.unstable_mockModule('../src/parts/Platform/Platform.js', () => ({
  isProduction: true,
}))

jest.unstable_mockModule('../src/parts/Preferences/Preferences.js', () => ({
  getOverrides: jest.fn(() => ({})),
  getUserPreferences: jest.fn(() => {
    throw new Error('not implemented')
  }),
}))

jest.unstable_mockModule('../src/parts/LinkedWorkerPreferences/LinkedWorkerPreferences.js', () => ({
  getLinkedWorkerPreferences: jest.fn(() => ({
    'develop.mainAreaWorkerPath': '/test/main-area-worker',
    'develop.portsViewPath': '/test/ports-view-worker',
    'develop.workersViewPath': '/test/workers-view-worker',
  })),
}))

const AddCustomPathsToIndexHtml = await import('../src/parts/AddCustomPathsToIndexHtml/AddCustomPathsToIndexHtml.js')
const LinkedWorkerPreferences = await import('../src/parts/LinkedWorkerPreferences/LinkedWorkerPreferences.js')
const Preferences = await import('../src/parts/Preferences/Preferences.js')

test('addCustomPathsToIndexHtml - adds linked worker urls in production', async () => {
  const content = '<title>Test</title>'
  const mainAreaWorkerUrl = GetRemoteUrl.getRemoteUrl('/test/main-area-worker')
  const workersViewUrl = GetRemoteUrl.getRemoteUrl('/test/workers-view-worker')

  const result = await AddCustomPathsToIndexHtml.addCustomPathsToIndexHtml(content)

  expect(Preferences.getUserPreferences).not.toHaveBeenCalled()
  expect(result).toContain(`"develop.mainAreaWorkerPath": "${mainAreaWorkerUrl}"`)
  expect(result).toContain(`"develop.portsViewPath": "${GetRemoteUrl.getRemoteUrl('/test/ports-view-worker')}"`)
  expect(result).toContain(`"develop.workersViewPath": "${workersViewUrl}"`)
})

test('addCustomPathsToIndexHtml - explicit worker flag is available in production', async () => {
  jest.mocked(Preferences.getOverrides).mockReturnValue({ 'develop.processExplorerWorkerPath': '/test/process explorer.js' })
  const content = '<title>Test</title>'
  const result = await AddCustomPathsToIndexHtml.addCustomPathsToIndexHtml(content)
  expect(Preferences.getUserPreferences).not.toHaveBeenCalled()
  expect(result).toContain(`"develop.processExplorerWorkerPath": "${GetRemoteUrl.getRemoteUrl('/test/process explorer.js')}"`)
})

test('addCustomPathsToIndexHtml - replaces the production renderer process script with a linked renderer process', async () => {
  jest.mocked(LinkedWorkerPreferences.getLinkedWorkerPreferences).mockResolvedValueOnce({
    'develop.rendererProcessPath': '/test/renderer-process/dist/rendererProcessMain.js',
  })
  const content = `<title>Test</title>
    <script id="Config" type="application/json">
      {
        "assetDir": "/8f75e50",
        "rendererWorkerUrl": "/8f75e50/packages/renderer-worker/dist/rendererWorkerMain.js"
      }
    </script>
    <script type="module" blocking="render" src="/8f75e50/packages/renderer-process/dist/rendererProcessMain.js"></script>`
  const rendererProcessUrl = GetRemoteUrl.getRemoteUrl('/test/renderer-process/dist/rendererProcessMain.js')

  const result = await AddCustomPathsToIndexHtml.addCustomPathsToIndexHtml(content)

  expect(result).toContain(`<script type="module" blocking="render" src="${rendererProcessUrl}"></script>`)
  expect(result).not.toContain('/8f75e50/packages/renderer-process/dist/rendererProcessMain.js')
  expect(result).toContain('"rendererWorkerUrl": "/8f75e50/packages/renderer-worker/dist/rendererWorkerMain.js"')
  expect(result).toContain(`"rendererProcessPath": "${rendererProcessUrl}"`)
})
