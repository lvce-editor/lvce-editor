import { expect, test } from '@jest/globals'
import {
  electronLayouts,
  getElectronLayout,
  getElectronLayoutHtml,
  getElectronLayoutPage,
  getElectronLayoutPreloadWorkers,
} from '../src/parts/ElectronLayoutPage/ElectronLayoutPage.js'

const preloadWorkers = [
  'rendererWorker',
  'editorWorker',
  'syntaxHighlightingWorker',
  'extensionManagementWorker',
  'fileSystemWorker',
  'activityBarWorker',
  'mainAreaWorker',
  'statusBarWorker',
  'iconThemeWorker',
]

const getHtml = (config: object): string => `<!doctype html>
<html>
  <head>
    <script id="Config" type="application/json">
      ${JSON.stringify(config).replaceAll('<', '\\u003c')}
    </script>
    <script type="module" src="/rendererProcessMain.js"></script>
  </head>
</html>
`

const configPattern = /<script id="Config" type="application\/json">([\s\S]*?)<\/script>/

const getConfig = (html: string): any => JSON.parse(html.match(configPattern)![1])

test.each([
  ['lvce-oss://-/', 'ide'],
  ['/', 'ide'],
  ['/index.html', 'ide'],
  ['/?workspace=file%3A%2F%2F%2Fworkspace', 'ide'],
  ['/chat.html', 'chat'],
  ['/chat', 'chat'],
  ['/chat/', 'chat'],
  ['lvce-oss://-/chat.html?layout=chat&workspace=file%3A%2F%2F%2Fworkspace', 'chat'],
  ['/board.html', 'board'],
  ['/board', 'board'],
  ['/boards/', 'board'],
  ['/prefix/boards?workspace=remote-ssh%3A%2F%2Fhost%2Fwork', 'board'],
  ['/?layout=chat', 'chat'],
  ['/?layout=board', 'board'],
  ['/board.html?layout=ide', 'ide'],
  ['/board.html?layout=unknown', 'board'],
  ['/chat.html?openUri=file%3A%2F%2F%2Fa.js', 'ide'],
  ['/board.html?editorTransfer=token', 'ide'],
  ['/board.html?cpuProfile=1', 'ide'],
])('selects the Electron layout for %s', (url, layout) => {
  expect(getElectronLayout(url)).toBe(layout)
})

test('maps each layout to its own page', () => {
  expect(electronLayouts.map(getElectronLayoutPage)).toEqual(['index.html', 'chat.html', 'board.html'])
})

test('defers IDE workers for the chat and board layouts', () => {
  expect(getElectronLayoutPreloadWorkers('ide', preloadWorkers)).toEqual(preloadWorkers)
  expect(getElectronLayoutPreloadWorkers('chat', preloadWorkers)).toEqual([
    'rendererWorker',
    'extensionManagementWorker',
    'fileSystemWorker',
    'activityBarWorker',
    'mainAreaWorker',
    'iconThemeWorker',
  ])
  expect(getElectronLayoutPreloadWorkers('board', preloadWorkers)).toEqual([
    'rendererWorker',
    'extensionManagementWorker',
    'fileSystemWorker',
    'activityBarWorker',
    'iconThemeWorker',
  ])
})

test('writes the layout preloads into the page configuration', () => {
  const html = getHtml({ assetDir: '/abc', platform: 'electron', preloadWorkers })

  expect(getElectronLayoutHtml(html, 'ide')).toBe(html)
  for (const layout of ['chat', 'board'] as const) {
    const layoutHtml = getElectronLayoutHtml(html, layout)
    expect(getConfig(layoutHtml)).toEqual({
      assetDir: '/abc',
      platform: 'electron',
      preloadWorkers: getElectronLayoutPreloadWorkers(layout, preloadWorkers),
    })
    expect(layoutHtml).toContain('<script type="module" src="/rendererProcessMain.js"></script>')
    expect(layoutHtml).not.toContain('startupWorkerPreloads')
  }
})

test('keeps pages without preload configuration unchanged', () => {
  const withoutPreloads = getHtml({ platform: 'electron' })
  expect(getElectronLayoutHtml(withoutPreloads, 'board')).toBe(withoutPreloads)
  expect(getElectronLayoutHtml('<html></html>', 'chat')).toBe('<html></html>')
})

test('escapes HTML in the rewritten configuration', () => {
  const html = getElectronLayoutHtml(getHtml({ preloadWorkers, title: '</script><script>' }), 'chat')

  expect(html).not.toContain('</script><script>')
  expect(getConfig(html).title).toBe('</script><script>')
})
