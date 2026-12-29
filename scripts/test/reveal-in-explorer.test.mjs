import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'
import { pathToFileUri } from '../../packages/renderer-worker/src/parts/PathToFileUri/PathToFileUri.js'

const root = fileURLToPath(new URL('../../', import.meta.url))

test('Reveal in Explorer View reveals the file of the clicked tab', { timeout: 120_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-reveal-in-explorer-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    const nestedFolder = join(workspace, 'packages/app/src/parts/Listen')
    await mkdir(nestedFolder, { recursive: true })
    const nestedFile = join(nestedFolder, 'Listen.ts')
    await writeFile(nestedFile, 'export const listen = 1\n')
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
    const firstFile = explorer.getByText('file-000.txt', { exact: true })
    const lastFile = explorer.getByText('file-099.txt', { exact: true })
    const activeItem = page.locator('#TreeItemActive')
    const nestedItem = explorer.getByText('Listen.ts', { exact: true })
    await expect(firstFile).toBeVisible({ timeout: 30_000 })
    const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
    const execute = (command, ...args) =>
      page.evaluate(
        async ({ rendererEntry, command, args }) => {
          const renderer = await import(rendererEntry)
          await renderer.executeCommand(command, ...args)
        },
        { rendererEntry, command, args },
      )
    const scrollToLastFile = async () => {
      await explorer.hover()
      await expect(async () => {
        await page.mouse.wheel(0, 10_000)
        await expect(lastFile).toBeVisible({ timeout: 1000 })
      }).toPass({ timeout: 20_000 })
    }
    const reveal = async (tabName) => {
      await page.locator('.MainTab', { hasText: tabName }).click({ button: 'right' })
      await page.locator('.MenuItem', { hasText: 'Reveal in Explorer View' }).click()
    }
    const expectNestedFileRevealed = async () => {
      await expect(activeItem).toHaveText('Listen.ts')
      await expect(nestedItem).toBeInViewport()
      await expect(page.locator('.Explorer .ListItems')).toBeFocused()
    }
    await execute('Main.openUri', pathToFileUri(nestedFile))
    await execute('Main.openUri', pathToFileUri(join(workspace, 'file-000.txt')))

    // The tab is inactive, its folders are collapsed and the explorer is scrolled elsewhere.
    await scrollToLastFile()
    await lastFile.click()
    await expect(activeItem).toHaveText('file-099.txt')
    await reveal('Listen.ts')
    await expectNestedFileRevealed()

    // The folders are already expanded.
    await scrollToLastFile()
    await expect(nestedItem).toHaveCount(0)
    await reveal('Listen.ts')
    await expectNestedFileRevealed()

    // Another view is shown in the side bar.
    await execute('Layout.showSideBar', 'Search')
    await expect(explorer).toHaveCount(0)
    await reveal('Listen.ts')
    await expectNestedFileRevealed()

    // The side bar is hidden.
    await execute('Layout.hideSideBar')
    await expect(explorer).toHaveCount(0)
    await reveal('Listen.ts')
    await expectNestedFileRevealed()
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      server.kill()
      await once(server, 'exit')
    }
    await rm(profile, { recursive: true, force: true })
  }
})
