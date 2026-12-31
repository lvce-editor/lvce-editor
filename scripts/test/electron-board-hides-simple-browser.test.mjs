import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { _electron, expect } from '@playwright/test'
import electronPath from 'electron'

const root = fileURLToPath(new URL('../../', import.meta.url))
const marker = 'board-hides-simple-browser'

// Electron paints Simple Browser pages as native views above the workbench DOM, so hiding
// the preview element alone leaves the page painted over the Board layout.
test('Board layout hides the native Simple Browser view and the IDE layout shows it again', { timeout: 180_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-board-browser-'))
  const env = {
    ...process.env,
    DEV: '1',
    LVCE_ARGV_CONFIG_LOADED: '1',
    LVCE_ROOT: root,
    LVCE_SHARED_PROCESS_PATH: join(root, 'packages/shared-process/src/sharedProcessMain.ts'),
  }
  delete env.ELECTRON_RUN_AS_NODE
  for (const key of ['CONFIG', 'DATA', 'CACHE', 'STATE']) env[`XDG_${key}_HOME`] = join(profile, key.toLowerCase())
  const config = join(env.XDG_CONFIG_HOME, 'lvce-oss')
  const workspace = join(profile, 'project')
  const server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html' })
    response.end(`<!doctype html><title>${marker}</title><h1>${marker}</h1>\n`)
  })
  let app
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const pageUrl = `http://127.0.0.1:${server.address().port}/`
    await mkdir(config, { recursive: true })
    await mkdir(workspace)
    await writeFile(
      join(config, 'settings.json'),
      JSON.stringify({
        'chat2.useMockBackend': true,
        'sessionReplay.enabled': false,
        'editor.fontFamily': 'monospace',
      }),
    )
    app = await _electron.launch({
      executablePath: electronPath,
      args: ['--no-sandbox', '--password-store=basic', `--user-data-dir=${join(profile, 'chromium')}`, 'packages/main-process', workspace],
      cwd: root,
      env,
      timeout: 90_000,
    })
    assert.equal(await app.evaluate(() => process.env.XDG_CONFIG_HOME), env.XDG_CONFIG_HOME)
    const page = await app.firstWindow()
    await expect(page.getByRole('tree', { name: 'Files Explorer' })).toBeVisible({ timeout: 90_000 })
    const execute = (command, ...args) =>
      page.evaluate(
        async ({ command, args }) => {
          const script = document.querySelector('script[src*="rendererProcessMain"]')
          const renderer = await import(script.src)
          await renderer.ready
          return renderer.executeCommand(command, ...args)
        },
        { command, args },
      )
    const browserViews = () =>
      app.evaluate(({ BrowserWindow }, marker) => {
        return BrowserWindow.getAllWindows()
          .flatMap((window) => window.contentView.children)
          .filter((view) => view.webContents && !view.webContents.isDestroyed() && view.webContents.getTitle() === marker)
          .map((view) => ({ visible: view.getVisible(), bounds: view.getBounds() }))
      }, marker)

    await execute('Layout.showPreview', 'simple-browser://')
    const address = page.locator('[name="simple-browser-address"]')
    await address.fill(pageUrl)
    await address.press('Enter')
    await expect.poll(browserViews, { timeout: 45_000 }).toEqual([expect.objectContaining({ visible: true })])
    const [{ bounds }] = await browserViews()
    assert.ok(bounds.width > 0 && bounds.height > 0, `The browser must be painted before opening the board: ${JSON.stringify(bounds)}`)

    await execute('ExtensionHost.executeCommand', 'boards.showBoardLayout')
    await expect(page.locator('.BoardView')).toBeVisible({ timeout: 45_000 })
    await expect.poll(browserViews).toEqual([expect.objectContaining({ visible: false })])

    await execute('ExtensionHost.executeCommand', 'chat2.showIdeLayout')
    await expect(page.locator('.BoardView')).toBeHidden()
    await expect(page.locator('.Main')).toBeVisible()
    await expect.poll(browserViews).toEqual([expect.objectContaining({ visible: true })])
  } finally {
    try {
      await app?.close()
    } finally {
      server.close()
      await rm(profile, { recursive: true, force: true })
    }
  }
})
