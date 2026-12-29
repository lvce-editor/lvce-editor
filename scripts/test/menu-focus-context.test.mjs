import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))

test('arrow keys reach the search results after their context menu is closed', { timeout: 90_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-menu-focus-context-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace, { recursive: true })
    await Promise.all(['a', 'b', 'c'].map((name) => writeFile(join(workspace, `${name}.txt`), 'needle\n')))
    const workers = JSON.parse(await readFile(join(root, 'packages/renderer-worker/src/parts/Workers/Workers.json'), 'utf8'))
    await bundleBuiltinSettings({ toRoot: join(root, 'packages/renderer-worker/node_modules'), workers })
    server = spawn(process.execPath, ['packages/server/bin/server.js'], {
      cwd: root,
      env: {
        ...process.env,
        FOLDER: workspace,
        PORT: '0',
        XDG_CONFIG_HOME: join(profile, 'config'),
        XDG_DATA_HOME: join(profile, 'data'),
        XDG_CACHE_HOME: join(profile, 'cache'),
        XDG_STATE_HOME: join(profile, 'state'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let serverLog = ''
    const url = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Server readiness timed out: ${serverLog}`)), 30_000)
      const receive = (chunk) => {
        serverLog += chunk
        const match = serverLog.match(/listening on (http:\/\/localhost:\d+)/)
        if (match) {
          clearTimeout(timer)
          resolve(match[1])
        }
      }
      server.stdout.on('data', receive)
      server.stderr.on('data', receive)
      server.once('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`Server exited ${code}: ${serverLog}`))
      })
      server.once('error', (error) => {
        clearTimeout(timer)
        reject(error)
      })
    })
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const warnings = []
    page.on('console', (message) => {
      if (message.type() === 'warning') {
        warnings.push(message.text())
      }
    })
    await page.goto(url)
    await expect(page.locator('.Explorer').getByText('a.txt', { exact: true })).toBeVisible({ timeout: 30_000 })
    await page.keyboard.press('Control+Shift+F')
    const search = page.locator('.Search')
    await search.locator('textarea, input').first().fill('needle')
    const rows = search.locator('.TreeItem')
    await expect(rows).toHaveCount(6, { timeout: 20_000 })
    await rows.first().click({ button: 'right' })
    const menu = page.locator('#Menu-0')
    await expect(menu).toBeVisible()
    // The menu key bindings are applied shortly after the menu is shown.
    await expect(async () => {
      if (await menu.isVisible()) {
        await page.keyboard.press('Escape')
      }
      await expect(menu).toBeHidden({ timeout: 500 })
    }).toPass({ timeout: 10_000 })
    await expect(search.locator('.Tree')).toBeFocused()
    await expect(rows.nth(0)).toHaveClass(/TreeItemActive/)
    await page.keyboard.press('ArrowDown')
    await expect(rows.nth(1)).toHaveClass(/TreeItemActive/)
    await page.keyboard.press('ArrowDown')
    await expect(rows.nth(2)).toHaveClass(/TreeItemActive/)
    assert.deepEqual(
      warnings.filter((warning) => warning.includes('menu not available')),
      [],
    )
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      server.kill()
      await once(server, 'exit')
    }
    await rm(profile, { recursive: true, force: true })
  }
})
