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
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../../', import.meta.url))
const extensionId = 'test.views'

const extensionSource = `
import { activate, createElectronWebContentsView, registerCommand } from '@lvce-editor/api'

let view
activate()
registerCommand({
  id: 'views.open',
  async execute(url) {
    view = await createElectronWebContentsView({ url })
    await view.hide()
    return { text: await view.executeJavaScript('document.body.textContent'), title: (await view.getStats()).title }
  },
})
registerCommand({
  id: 'views.click',
  async execute(url) {
    await view.loadUrl(url)
    await view.reload()
    const clicked = await view.click('button')
    return { clicked, missing: await view.click('.missing') }
  },
})
registerCommand({
  id: 'views.close',
  async execute() {
    await view.dispose()
  },
})
`

const createExtension = async (extensionPath) => {
  await mkdir(extensionPath, { recursive: true })
  await writeFile(
    join(extensionPath, 'extension.json'),
    JSON.stringify({
      id: extensionId,
      name: 'Views',
      browser: 'main.js',
      isolated: true,
      contentSecurityPolicy: ["default-src 'none'", "script-src 'self'"],
      activation: ['onCommand:views.open', 'onCommand:views.click', 'onCommand:views.close'],
      commands: [
        { id: 'views.open', label: 'Open' },
        { id: 'views.click', label: 'Click' },
        { id: 'views.close', label: 'Close' },
      ],
    }),
  )
  await build({
    bundle: true,
    format: 'esm',
    logLevel: 'error',
    outfile: join(extensionPath, 'main.js'),
    platform: 'browser',
    external: ['node:*', 'electron', 'ws'],
    stdin: { contents: extensionSource, resolveDir: root },
  })
}

// Extensions bundle the extension api, so the editor must keep supporting the connections that it creates.
test('extensions can create and dispose hidden web contents views', { timeout: 180_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-extension-views-'))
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
    const name = request.url.slice(1)
    response.writeHead(200, { 'content-type': 'text/html' })
    response.end(`<!doctype html><title>${name}</title><body>${name}<button onclick="document.title = 'clicked'">x</button></body>`)
  })
  let app
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = `http://127.0.0.1:${server.address().port}`
    await mkdir(config, { recursive: true })
    await mkdir(workspace)
    await createExtension(join(env.XDG_DATA_HOME, 'lvce-oss', 'extensions', extensionId))
    await writeFile(join(config, 'settings.json'), JSON.stringify({ 'chat2.useMockBackend': true, 'sessionReplay.enabled': false }))
    app = await _electron.launch({
      executablePath: electronPath,
      args: ['--no-sandbox', '--password-store=basic', `--user-data-dir=${join(profile, 'chromium')}`, 'packages/main-process', workspace],
      cwd: root,
      env,
      timeout: 90_000,
    })
    const page = await app.firstWindow()
    const explorer = page.getByRole('tree', { name: 'Files Explorer' })
    await expect(explorer).toBeVisible({ timeout: 90_000 })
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
    const views = () =>
      app.evaluate(({ BrowserWindow }, origin) => {
        return BrowserWindow.getAllWindows()
          .flatMap((window) => window.contentView.children)
          .filter((view) => view.webContents && !view.webContents.isDestroyed() && view.webContents.getURL().startsWith(origin))
          .map((view) => ({ title: view.webContents.getTitle(), visible: view.getVisible() }))
      }, origin)

    const opened = await execute('ExtensionHost.executeCommand', 'views.open', `${origin}/extension`)
    assert.deepEqual(opened, { text: 'extensionx', title: 'extension' })
    assert.deepEqual(await views(), [{ title: 'extension', visible: false }])

    // The browser shares the embeds worker. Closing its last tab must not close the view of the extension.
    await execute('Layout.showPreview', 'simple-browser://')
    const address = page.locator('[name="simple-browser-address"]')
    await address.fill(`${origin}/browser`)
    await address.press('Enter')
    await expect.poll(async () => (await views()).map((view) => view.title).sort(), { timeout: 45_000 }).toEqual(['browser', 'extension'])
    await expect(page.locator('.SimpleBrowserTabTitle')).toHaveText('browser')
    await execute('Layout.hidePreview')
    await expect.poll(views).toEqual([{ title: 'extension', visible: false }])

    const clicked = await execute('ExtensionHost.executeCommand', 'views.click', `${origin}/next`)
    assert.deepEqual(clicked, { clicked: true, missing: false })

    await execute('ExtensionHost.executeCommand', 'views.close')
    await expect.poll(views).toEqual([])

    // Reloading the window ends the extension without disposing its view.
    await execute('ExtensionHost.executeCommand', 'views.open', `${origin}/reload`)
    assert.equal((await views()).length, 1)
    await page.reload()
    await expect(explorer).toBeVisible({ timeout: 90_000 })
    await expect.poll(views).toEqual([])
  } finally {
    try {
      await app?.close()
    } finally {
      server.close()
      await rm(profile, { recursive: true, force: true })
    }
  }
})
