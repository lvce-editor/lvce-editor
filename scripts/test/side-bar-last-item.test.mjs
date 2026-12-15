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

test('side bar list shows its last item completely when scrolled to the bottom', { timeout: 90_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-side-bar-last-item-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace, { recursive: true })
    await Promise.all(Array.from({ length: 100 }, (_, index) => writeFile(join(workspace, `file-${String(index).padStart(3, '0')}.txt`), '')))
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
    await page.goto(url)
    const explorer = page.locator('.Explorer')
    const lastFile = explorer.getByText('file-099.txt', { exact: true })
    await expect(explorer.getByText('file-000.txt', { exact: true })).toBeVisible({ timeout: 30_000 })
    await explorer.hover()
    await expect(async () => {
      await page.mouse.wheel(0, 10_000)
      await expect(lastFile).toBeVisible({ timeout: 1000 })
    }).toPass({ timeout: 20_000 })
    // Let the final scroll position render.
    await page.waitForTimeout(500)
    const explorerBox = await explorer.boundingBox()
    const statusBarBox = await page.locator('.StatusBar').boundingBox()
    const lastRowBox = await page.locator('.Explorer .TreeItem').last().boundingBox()
    assert.ok(explorerBox && statusBarBox && lastRowBox)
    assert.equal(explorerBox.y + explorerBox.height, statusBarBox.y)
    assert.ok(
      lastRowBox.y + lastRowBox.height <= explorerBox.y + explorerBox.height,
      `last row ends at ${lastRowBox.y + lastRowBox.height}px but the explorer ends at ${explorerBox.y + explorerBox.height}px`,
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
