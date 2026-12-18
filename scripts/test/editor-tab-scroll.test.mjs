import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))

test('clicking a visible editor tab keeps the tab strip scrolled', { timeout: 90_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-tab-scroll-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace)
    const files = Array.from({ length: 10 }, (_, index) => join(workspace, `editor-overflow-tab-with-a-long-name-${index + 1}.ts`))
    await Promise.all(files.map((file, index) => writeFile(file, `export const tab${index + 1} = ${index + 1}\n`)))

    const workers = JSON.parse(await readFile(join(root, 'packages/renderer-worker/src/parts/Workers/Workers.json'), 'utf8'))
    await bundleBuiltinSettings({ toRoot: join(root, 'packages/renderer-worker/node_modules'), workers })
    server = spawn(process.execPath, ['packages/server/bin/server.js', workspace], {
      cwd: root,
      env: {
        ...process.env,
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
        const url = serverLog.match(/listening on (http:\/\/localhost:\d+)/)?.[1]
        if (url) {
          clearTimeout(timer)
          resolve(url)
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
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await page.goto(`${url}/#workspace=${encodeURIComponent(pathToFileURL(workspace).href)}`)
    await expect(page.locator('.Main')).toBeVisible({ timeout: 20_000 })
    const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
    await page.evaluate(
      async ({ rendererEntry, files }) => {
        const renderer = await import(rendererEntry)
        for (const file of files) {
          await renderer.executeCommand('Main.openUri', file)
        }
      },
      { rendererEntry, files: files.map((file) => pathToFileURL(file).href) },
    )

    const strip = page.locator('.MainTabs')
    await expect(strip.locator('.MainTab')).toHaveCount(10)
    const previous = strip.locator('.MainTab[title$="-9.ts"]')
    const next = strip.locator('.MainTab[title$="-10.ts"]')
    await previous.click()
    await expect(previous).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('textarea[name="editor"]')).toBeFocused()

    const scrollLeft = await strip.evaluate((element) => {
      element.scrollLeft = element.scrollWidth
      return element.scrollLeft
    })
    assert.ok(scrollLeft > 0)
    await next.click()
    await expect(next).toHaveAttribute('aria-selected', 'true')
    await expect(page.locator('textarea[name="editor"]')).toBeFocused()
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.equal(await strip.evaluate((element) => element.scrollLeft), scrollLeft)
  } finally {
    await browser?.close()
    if (server?.pid && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit')
      server.kill()
      await exited
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
})
