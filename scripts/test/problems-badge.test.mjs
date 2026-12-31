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

test('the Problems tab shows the problem count when the panel is opened after the diagnostics', { timeout: 120_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-problems-badge-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace)
    const invalidFile = join(workspace, 'invalid.ts')
    const validFile = join(workspace, 'valid.ts')
    await writeFile(invalidFile, `export const value: number = 'text'\n`)
    await writeFile(validFile, 'export const value = 1\n')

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
    const execute = (command, ...args) =>
      page.evaluate(
        async ({ rendererEntry, command, args }) => {
          const renderer = await import(rendererEntry)
          await renderer.executeCommand(command, ...args)
        },
        { rendererEntry, command, args },
      )
    const problems = page.locator('.Problems .Problem')
    const badge = page.locator('.PanelTab[name="Problems"] .Badge')

    // The diagnostics exist before the panel is opened.
    await execute('Main.openUri', pathToFileURL(invalidFile).href)
    await expect(page.locator('.DiagnosticError').first()).toBeAttached({ timeout: 60_000 })
    await execute('Layout.showPanel', 'Problems')
    await expect(problems).toHaveCount(2)
    await expect(problems.nth(1)).toContainText('ts(2322)')
    await expect(badge).toHaveText(' 1')

    // The badge stays visible when another panel view is selected.
    await page.locator('.PanelTab[name="Output"]').click()
    await expect(page.locator('.PanelTab[name="Output"]')).toHaveAttribute('aria-selected', 'true')
    await expect(badge).toHaveText(' 1')
    await page.locator('.PanelTab[name="Problems"]').click()
    await expect(problems).toHaveCount(2)
    await expect(badge).toHaveText(' 1')

    // The badge follows the count while the panel is open.
    await execute('Main.openUri', pathToFileURL(validFile).href)
    await expect(problems).toHaveCount(0)
    await expect(badge).toHaveCount(0)
    await execute('Main.openUri', pathToFileURL(invalidFile).href)
    await expect(problems).toHaveCount(2)
    await expect(badge).toHaveText(' 1')
  } finally {
    await browser?.close()
    if (server?.pid && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit')
      server.kill()
      await exited
    }
    await rm(profile, { force: true, recursive: true, maxRetries: 5, retryDelay: 200 })
  }
})
