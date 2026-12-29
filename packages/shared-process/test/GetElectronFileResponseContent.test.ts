import { afterEach, beforeEach, expect, jest, test } from '@jest/globals'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const inject = jest.fn<(html: unknown, config: unknown) => Promise<string>>()
jest.unstable_mockModule('../src/parts/AddCustomPathsToIndexHtml/AddCustomPathsToIndexHtml.ts', () => ({ addCustomPathsToIndexHtml: inject }))
const { getElectronFileResponseContent } = await import('../src/parts/GetElectronFileResponseContent/GetElectronFileResponseContent.ts')
const configPattern = /<script id="Config" type="application\/json">([\s\S]*?)<\/script>/
let directory: string
let path: string
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'lvce-index-content-'))
  path = join(directory, 'index.html')
  await writeFile(path, '<html>app</html>')
  inject.mockReset().mockResolvedValue('<html>electron</html>')
})
afterEach(async () => {
  await rm(directory, { force: true, recursive: true })
})

test.each([
  ['lvce-oss://-/', undefined],
  ['lvce-oss://-/?workspace=file%3A%2F%2F%2Fworkspace', 'file:///workspace'],
  ['lvce-oss://-/?editorTransfer=token', undefined],
  ['/', undefined],
])('injects Electron configuration for the app index %s', async (url, workspaceUri) => {
  expect(await getElectronFileResponseContent({}, path, url)).toEqual(Buffer.from('<html>electron</html>'))
  expect(inject).toHaveBeenCalledWith('<html>app</html>', { platform: 'electron', workspaceUri })
})

test('does not inject app configuration into non-index content', async () => {
  expect(await getElectronFileResponseContent({}, path, 'lvce-oss://-/preview.html?editorTransfer=token')).toEqual(Buffer.from('<html>app</html>'))
  expect(inject).not.toHaveBeenCalled()
})

test.each(['/', '/?workspace=file%3A%2F%2F%2Fworkspace', '/index.html', '/index.html?workspace=file%3A%2F%2F%2Fworkspace'])(
  'injects remote runtime configuration for server index %s',
  async (url) => {
    inject.mockResolvedValue('<html>remote</html>')
    expect(await getElectronFileResponseContent({ platform: 'remote', url }, path, url)).toEqual(Buffer.from('<html>remote</html>'))
    expect(inject).toHaveBeenCalledWith('<html>app</html>', {
      platform: 'remote',
      workspaceUri: url.includes('workspace=') ? 'file:///workspace' : undefined,
    })
  },
)

test.each([
  '/board',
  '/boards',
  '/boards/',
  '/chat',
  '/auth/callback?code=code-1&state=state-1',
  '/prefix/board?workspace=file%3A%2F%2F%2Fworkspace',
  '/prefix/boards?workspace=file%3A%2F%2F%2Fworkspace',
])('injects remote runtime configuration for application route %s', async (url) => {
  inject.mockResolvedValue('<html>remote</html>')
  expect(await getElectronFileResponseContent({ platform: 'remote', url }, path, url)).toEqual(Buffer.from('<html>remote</html>'))
  expect(inject).toHaveBeenCalledWith('<html>app</html>', {
    platform: 'remote',
    preloadWorkers: ['rendererWorker', 'extensionManagementWorker', 'activityBarWorker', 'mainAreaWorker', 'statusBarWorker', 'iconThemeWorker'],
    workspaceUri: url.includes('workspace=') ? 'file:///workspace' : undefined,
  })
})

test.each([
  ['lvce-oss://-/chat.html?layout=chat', ['rendererWorker', 'mainAreaWorker']],
  ['lvce-oss://-/board.html', ['rendererWorker']],
  ['lvce-oss://-/?layout=board', ['rendererWorker']],
  ['lvce-oss://-/board.html?layout=ide', ['rendererWorker', 'editorWorker', 'mainAreaWorker', 'statusBarWorker']],
])('serves the Electron worker preloads for the layout of %s', async (url, preloadWorkers) => {
  const config = { platform: 'electron', preloadWorkers: ['rendererWorker', 'editorWorker', 'mainAreaWorker', 'statusBarWorker'] }
  await writeFile(path, `<script id="Config" type="application/json">${JSON.stringify(config)}</script>`)

  await getElectronFileResponseContent({}, path, url)

  const html = inject.mock.calls[0][0] as string
  expect(JSON.parse(html.match(configPattern)![1])).toEqual({ ...config, preloadWorkers })
  expect(html).not.toContain('startupWorkerPreloads')
})

test('keeps remote worker preloads for Electron layout pages', async () => {
  const html = `<script id="Config" type="application/json">${JSON.stringify({ preloadWorkers: ['editorWorker'] })}</script>`
  await writeFile(path, html)

  await getElectronFileResponseContent({ platform: 'remote', url: '/board.html' }, path, '/board.html')

  expect(inject).toHaveBeenCalledWith(html, { platform: 'remote', workspaceUri: undefined })
})
