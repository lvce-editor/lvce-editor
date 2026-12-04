import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative } from 'node:path'
import { test } from 'node:test'
import { _electron, expect } from '@playwright/test'

test('opening the File menu keeps the Simple Browser page undimmed', { timeout: 90_000 }, async () => {
  const executablePath = process.env.LVCE_ELECTRON_PATH
  assert.ok(executablePath, 'Set LVCE_ELECTRON_PATH to the packaged LVCE executable')
  const profile = await mkdtemp(join(tmpdir(), 'lvce-browser-file-menu-'))
  const env = { ...process.env }
  for (const key of ['DEV', 'LVCE_ARGV_CONFIG_LOADED', 'LVCE_ROOT', 'LVCE_SHARED_PROCESS_PATH', 'ELECTRON_RUN_AS_NODE']) delete env[key]
  for (const key of ['CONFIG', 'DATA', 'CACHE', 'STATE']) env[`XDG_${key}_HOME`] = join(profile, key.toLowerCase())

  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end('<!doctype html><title>File Menu Fixture</title><p>Simple Browser page</p>')
  })
  let app
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url = `http://127.0.0.1:${server.address().port}/`
    app = await _electron.launch({
      executablePath,
      args: ['--no-sandbox', '--password-store=basic', `--user-data-dir=${join(profile, 'chromium')}`, profile],
      env,
      timeout: 45_000,
    })
    const [configHome, userData] = await app.evaluate(({ app }) => [process.env.XDG_CONFIG_HOME, app.getPath('userData')])
    assert.equal(configHome, env.XDG_CONFIG_HOME)
    const profileRelativePath = relative(profile, userData)
    assert.ok(profileRelativePath && !profileRelativePath.startsWith('..') && !isAbsolute(profileRelativePath))

    const page = await app.firstWindow()
    const file = page.locator('.TitleBarMenuBar').getByText('File', { exact: true })
    await expect(file).toBeVisible({ timeout: 30_000 })

    await page.evaluate(async () => {
      const entry = document.querySelector('script[type="module"][src*="rendererProcessMain"]')
      const renderer = await import(entry.src)
      await renderer.ready
      await renderer.executeCommand('Layout.showPreview', 'simple-browser://')
    })
    const browser = page.locator('.SimpleBrowser')
    const address = browser.locator('input[name="simple-browser-address"]')
    await expect(address).toBeVisible()
    await address.fill(url)
    await address.press('Enter')
    await expect(browser.getByRole('tab', { name: /File Menu Fixture/ })).toBeVisible()

    await file.click()
    const newFile = page.getByRole('menuitem', { name: 'New File', exact: true })
    await expect(newFile).toBeVisible()
    const snapshot = browser.locator('.SimpleBrowserSnapshot')
    await expect(snapshot).toBeVisible()
    await expect(snapshot).toHaveCSS('filter', 'none')

    await page.getByRole('menuitem', { name: 'Open Recent', exact: true }).hover()
    const clearRecentlyOpened = page.getByRole('menuitem', { name: 'Clear Recently Opened', exact: true })
    await expect(clearRecentlyOpened).toBeVisible()
    await expect(snapshot).toHaveCSS('filter', 'none')

    await page.keyboard.press('Escape')
    await expect(clearRecentlyOpened).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(newFile).toBeHidden()
    await expect(snapshot).toBeHidden()
  } finally {
    try {
      await app?.close()
    } finally {
      server.close()
      await rm(profile, { recursive: true, force: true })
    }
  }
})
