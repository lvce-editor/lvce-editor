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

test('a preview of a disabled extension explains why it is gone and can be reopened as text', { timeout: 120_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-disabled-extension-preview-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace, { recursive: true })
    const file = join(workspace, 'sample.webm')
    await writeFile(file, 'sample content')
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
    await expect(page.locator('.Explorer').getByText('sample.webm')).toBeVisible({ timeout: 30_000 })
    const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
    const execute = (command, ...args) =>
      page.evaluate(
        async ({ rendererEntry, command, args }) => {
          const renderer = await import(rendererEntry)
          await renderer.executeCommand(command, ...args)
        },
        { rendererEntry, command, args },
      )
    const leftGroup = page.locator('.EditorGroup').first()
    const rightGroup = page.locator('.EditorGroup').nth(1)
    await execute('Main.openUri', pathToFileURL(file).href)
    await expect(leftGroup.locator('.VideoPreview')).toBeVisible({ timeout: 30_000 })
    await leftGroup.locator('.MainTab').click()
    await page.keyboard.press('ControlOrMeta+Backslash')
    await expect(rightGroup).toBeVisible()
    await execute('Main.openUri', 'extension-detail://builtin.video-preview')
    const extensionDetail = rightGroup.locator('.ExtensionDetail')
    await extensionDetail.getByText('Disable', { exact: true }).first().click()

    // The video is replaced by a visible message.
    const message = leftGroup.getByText('Video Preview extension has been disabled', { exact: true })
    const button = leftGroup.getByRole('button', { name: 'Reopen with Text Editor' })
    await expect(message).toBeVisible()
    await expect(message).toBeInViewport({ ratio: 1 })
    await expect(button).toBeInViewport({ ratio: 1 })
    await expect(leftGroup.locator('.VideoPreview')).toHaveCount(0)
    if (process.env.LVCE_SCREENSHOT) await page.screenshot({ path: process.env.LVCE_SCREENSHOT })

    // The button reopens its own tab, even when another editor group is active.
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(leftGroup.locator('.EditorRow')).toHaveText('sample content')
    await expect(message).toHaveCount(0)
    await expect(leftGroup.locator('.MainTab')).toHaveCount(1)
    await expect(extensionDetail).toBeVisible()

    // The background tab of the second group shows the same message, and its button works with the mouse.
    await rightGroup.locator('.MainTab', { hasText: 'sample.webm' }).click()
    await expect(rightGroup.getByText('Video Preview extension has been disabled', { exact: true })).toBeVisible()
    await rightGroup.getByRole('button', { name: 'Reopen with Text Editor' }).click()
    await expect(rightGroup.locator('.EditorRow')).toHaveText('sample content')
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      server.kill()
      await once(server, 'exit')
    }
    await rm(profile, { recursive: true, force: true })
  }
})
