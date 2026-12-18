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

const source = `export class Greeter {
  greet(name: string): string {
    return \`Hello \${name}\`
  }
}

export const answer = 42
`

test('the outline view shows and navigates the symbols of the active TypeScript file', { timeout: 120_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-outline-view-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace)
    const file = join(workspace, 'greeter.ts')
    await writeFile(file, source)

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
    // Diagnostics for the failure message only: renderer errors and sidebar state when the Outline view does not mount.
    const consoleMessages = []
    page.on('console', (message) => consoleMessages.push(`${message.type()}: ${message.text()}`))
    page.on('pageerror', (error) => consoleMessages.push(`pageerror: ${error.message}`))
    // DIAGNOSTIC: worker console output and lifecycle
    page.on('worker', (worker) => {
      consoleMessages.push(`worker-start: ${worker.url()}`)
      worker.on('close', () => consoleMessages.push(`worker-close: ${worker.url()}`))
      worker.on('console', (message) => consoleMessages.push(`worker-console ${message.type()}: ${message.text().slice(0, 400)}`))
    })
    const attempts = []
    await page.goto(`${url}/#workspace=${encodeURIComponent(pathToFileURL(workspace).href)}`)
    await expect(page.locator('.Main')).toBeVisible({ timeout: 20_000 })
    const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
    await page.evaluate(
      async ({ rendererEntry, uri }) => {
        const renderer = await import(rendererEntry)
        await renderer.executeCommand('Main.openUri', uri)
      },
      { rendererEntry, uri: pathToFileURL(file).href },
    )
    await expect(page.locator('.MainTab[title$="greeter.ts"]')).toBeVisible({ timeout: 20_000 })

    // Wait for the file to render before opening the outline. Driving the quick pick by keyboard and clicking its row
    // races the programmatic file open: the row can be missing, unstable or detached on Windows runners.
    await expect(page.locator('.Main .Editor')).toContainText('Greeter', { timeout: 20_000 })
    const outline = page.locator('.Outline')
    // Opening the Outline sidebar view is idempotent, so re-issue it until the view is mounted. This covers a
    // command that lands while the editor is still starting on slow runners.
    try {
      await expect(async () => {
        const attempt = { start: Date.now(), state: 'pending' }
        attempts.push(attempt)
        const invocation = page
          .evaluate(async (rendererEntry) => {
            const renderer = await import(rendererEntry)
            await renderer.executeCommand('Layout.openSideBarViewlet', 'Outline', true)
          }, rendererEntry)
          .then(
            () => {
              attempt.state = 'resolved'
              attempt.ms = Date.now() - attempt.start
            },
            (error) => {
              attempt.state = 'rejected'
              attempt.ms = Date.now() - attempt.start
              attempt.error = String(error?.message || error).slice(0, 2000)
            },
          )
        await Promise.race([invocation, new Promise((resolve) => setTimeout(resolve, 8_000))])
        attempt.after = await page
          .evaluate(async (rendererEntry) => {
            const renderer = await import(rendererEntry)
            const safe = async (id) => {
              try {
                return await renderer.executeCommand(id)
              } catch (error) {
                return `error: ${error?.message || error}`
              }
            }
            return {
              href: location.href,
              sideBarView: await safe('Layout.getActiveSideBarView'),
              sideBarVisible: await safe('Layout.getSideBarVisible'),
              explorerHead: document.querySelector('.SideBar')?.textContent?.slice(0, 80) ?? null,
            }
          }, rendererEntry)
          .catch((error) => `eval error: ${error.message}`)
        await expect(outline).toBeVisible({ timeout: 3_000 })
      }).toPass({ timeout: 40_000 })
    } catch (error) {
      const sideBar = await page.evaluate(() => ({
        sideBarText: document.querySelector('.SideBar')?.textContent?.slice(0, 500) ?? null,
        activityTabs: [...document.querySelectorAll('.ActivityBarLayout [role="tab"]')].map((tab) => tab.textContent),
        outlineNodes: document.querySelectorAll('.Outline').length,
      }))
      throw new Error(
        `Outline did not mount: ${JSON.stringify(sideBar)}\nAttempts: ${JSON.stringify(attempts)}\nConsole: ${JSON.stringify(consoleMessages.filter((m) => !m.startsWith('worker-start')).slice(-80))}\n${error.message}`,
      )
    }
    console.log(`DIAG pass attempts: ${JSON.stringify(attempts)}`)
    const items = outline.locator('.OutlineItem')
    await expect(items).toHaveCount(3, { timeout: 60_000 })
    await expect(items.locator('.OutlineLabel')).toHaveText(['Greeter', 'greet', 'answer'])
    await expect(outline.locator('.OutlineSymbolIconClass')).toHaveCount(1)
    await expect(outline.locator('.OutlineSymbolIconMethod')).toHaveCount(1)
    await expect(items.nth(0)).toHaveAttribute('aria-expanded', 'true')

    await items.nth(0).locator('.OutlineToggle').click()
    await expect(items).toHaveCount(2)
    await expect(items.nth(0)).toHaveAttribute('aria-expanded', 'false')
    await expect(items.locator('.OutlineLabel')).toHaveText(['Greeter', 'answer'])

    await items.nth(1).click()
    await expect(items.nth(1)).toHaveClass(/TreeItemActive/)
    await expect(page.locator('.MainTab[title$="greeter.ts"]')).toHaveAttribute('aria-selected', 'true')
    // The status bar reports the revealed symbol position once the editor has focus.
    await page.keyboard.press('ControlOrMeta+Digit1')
    await expect(page.locator('.StatusBar')).toContainText('Ln 7, Col 14')

    await items.nth(0).locator('.OutlineToggle').click()
    await expect(items).toHaveCount(3)
    const collapseAll = page.locator('.Actions .IconButton[name="collapseAll"]')
    await expect(collapseAll).toBeVisible()
    await expect(page.locator('.Actions .IconButton[name="refresh"]')).toBeVisible()
    await collapseAll.click()
    await expect(items.locator('.OutlineLabel')).toHaveText(['Greeter', 'answer'])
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
