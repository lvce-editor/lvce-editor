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

// The embeds worker manages the native views through its own connection to the main process.
test('Simple Browser manages its native views without a separate process', { timeout: 180_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-simple-browser-'))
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
  const authorization = `Basic ${Buffer.from('user:secret').toString('base64')}`
  const server = createServer((request, response) => {
    const name = request.url.slice(1)
    if (name === 'private' && request.headers.authorization !== authorization) {
      response.writeHead(401, { 'www-authenticate': 'Basic realm="test"' })
      response.end()
      return
    }
    response.writeHead(200, { 'content-type': 'text/html' })
    response.end(`<!doctype html><title>page-${name}</title><h1>${name}</h1>`)
  })
  let app
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = `http://127.0.0.1:${server.address().port}`
    await mkdir(config, { recursive: true })
    await mkdir(workspace)
    await writeFile(join(config, 'settings.json'), JSON.stringify({ 'chat2.useMockBackend': true, 'sessionReplay.enabled': false }))
    app = await _electron.launch({
      executablePath: electronPath,
      args: ['--no-sandbox', '--password-store=basic', `--user-data-dir=${join(profile, 'chromium')}`, 'packages/main-process', workspace],
      cwd: root,
      env,
      timeout: 90_000,
    })
    assert.equal(await app.evaluate(() => process.env.XDG_CONFIG_HOME), env.XDG_CONFIG_HOME)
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
    const browserViews = () =>
      app.evaluate(({ BrowserWindow }, origin) => {
        return BrowserWindow.getAllWindows()
          .flatMap((window) => window.contentView.children)
          .filter((view) => view.webContents && !view.webContents.isDestroyed() && view.webContents.getURL().startsWith(origin))
          .map((view) => ({
            bounds: view.getBounds(),
            focused: view.webContents.isFocused(),
            id: view.webContents.id,
            title: view.webContents.getTitle(),
          }))
      }, origin)
    const titles = async () => (await browserViews()).map((view) => view.title)
    // The page must fill the browser pane below its header, also when the window is zoomed.
    const expectViewBelowHeader = () =>
      expect(async () => {
        const pane = await page.locator('.SimpleBrowser').boundingBox()
        const header = await page.locator('.SimpleBrowserHeader').boundingBox()
        const zoomFactor = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())
        const top = header.y + header.height
        const expected = { x: pane.x, y: top, width: pane.width, height: pane.y + pane.height - top }
        const [{ bounds }] = await browserViews()
        for (const [key, value] of Object.entries(expected)) {
          assert.ok(Math.abs(bounds[key] - value * zoomFactor) <= 1, `${key} is ${bounds[key]}, expected ${value * zoomFactor}`)
        }
      }).toPass({ timeout: 15_000 })
    const address = page.locator('[name="simple-browser-address"]')
    const navigate = async (name) => {
      await address.fill(`${origin}/${name}`)
      await address.press('Enter')
    }

    await execute('Layout.showPreview', 'simple-browser://')
    await navigate('one')
    await expect.poll(titles, { timeout: 45_000 }).toEqual(['page-one'])
    await expectViewBelowHeader()
    const [created] = await browserViews()

    // Navigation and title events travel back from the page to the workbench.
    await app.evaluate(({ webContents }, id) => webContents.fromId(id).executeJavaScript('location.href = "/two"', true), created.id)
    await expect(address).toHaveValue(/\/two$/)
    await expect(page.locator('.SimpleBrowser').getByText('page-two')).toBeVisible()
    await page.locator('.SimpleBrowser [title="Back"]').click()
    await expect(address).toHaveValue(/\/one$/)
    await expect.poll(titles).toEqual(['page-one'])

    // Login challenges reach the workbench and its answer reaches the page.
    await navigate('private')
    const login = page.locator('.SimpleBrowserLoginForm')
    await expect(login).toBeVisible()
    await login.locator('input').first().fill('user')
    await login.locator('input[type="password"]').fill('secret')
    await login.locator('input[type="password"]').press('Enter')
    await expect.poll(titles).toEqual(['page-private'])
    await expect(login).toBeHidden()

    await app.evaluate(({ BrowserWindow }) => {
      const [window] = BrowserWindow.getAllWindows()
      const [width, height] = window.getSize()
      window.setSize(width - 100, height - 100)
    })
    await expect.poll(async () => (await browserViews())[0].bounds.height).toBeLessThan(created.bounds.height)
    await expectViewBelowHeader()
    await execute('Window.zoomIn')
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomLevel())).toBeGreaterThan(0)
    await expectViewBelowHeader()
    await execute('Window.zoomReset')

    // Closing the last tab stops the embeds worker. The next tab starts a new one with the same connection id.
    await execute('Layout.hidePreview')
    await expect.poll(browserViews).toEqual([])
    await execute('Layout.showPreview', 'simple-browser://')
    await navigate('three')
    await expect.poll(titles, { timeout: 45_000 }).toEqual(['page-three'])
    await expect(page.locator('.SimpleBrowserTabTitle')).toHaveText('page-three')

    const processNames = await app.evaluate(({ app }) => app.getAppMetrics().map((metric) => `${metric.type} ${metric.name} ${metric.serviceName}`))
    assert.ok(processNames.length > 1)
    assert.deepEqual(
      processNames.filter((name) => /embeds/i.test(name)),
      [],
    )

    const [beforeReload] = await browserViews()
    await page.reload()
    await expect(explorer).toBeVisible({ timeout: 90_000 })
    await expect.poll(() => app.evaluate(({ webContents }, id) => Boolean(webContents.fromId(id)), beforeReload.id)).toBe(false)

    // Views are also disposed when only their window is closed.
    await app.evaluate(({ BrowserWindow }) => {
      const other = new BrowserWindow({ show: false })
      const [window] = BrowserWindow.getAllWindows().filter((window) => window !== other)
      window.close()
    })
    await expect
      .poll(() => app.evaluate(({ BrowserWindow, webContents }) => webContents.getAllWebContents().length - BrowserWindow.getAllWindows().length))
      .toBe(0)
  } finally {
    try {
      await app?.close()
    } finally {
      server.close()
      await rm(profile, { recursive: true, force: true })
    }
  }
})
