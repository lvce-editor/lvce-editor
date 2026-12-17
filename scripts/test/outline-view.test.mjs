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

const executeCommand = async (page, label) => {
  const input = page.locator('.QuickPick input')
  // The first F1 can be lost while the programmatic file open is still moving focus into the workbench.
  // Retry only while the quick pick is closed so a successful F1 is never toggled back off.
  await expect(async () => {
    if (!(await input.isVisible())) {
      await page.keyboard.press('F1')
    }
    await expect(input).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 20_000 })
  await input.fill(`>${label}`)
  await expect(input).toHaveValue(`>${label}`)
  // The quick pick list re-renders while commands are populated, so a clicked row can detach before the click lands.
  // Keyboard selection of the single matching row is stable under those re-renders.
  await expect(page.locator('.QuickPickItem').filter({ hasText: label })).toHaveCount(1, { timeout: 20_000 })
  await page.keyboard.press('Enter')
}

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

    await executeCommand(page, 'View: Show Outline')

    const outline = page.locator('.Outline')
    await expect(outline).toBeVisible({ timeout: 20_000 })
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
