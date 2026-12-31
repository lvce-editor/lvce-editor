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
const delay = 500

test('version lens stops after the last package.json is closed and starts again', { timeout: 180_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-extension-auto-dispose-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    const nested = join(workspace, 'nested')
    await mkdir(nested, { recursive: true })
    const file = join(workspace, 'package.json')
    const nestedFile = join(nested, 'package.json')
    const textFile = join(workspace, 'notes.txt')
    const content = '{\n  "dependencies": {\n    "lens-example": "^1.0.0"\n  }\n}\n'
    await writeFile(file, content)
    await writeFile(nestedFile, content)
    await writeFile(textFile, 'notes\n')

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
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await context.route('https://registry.npmjs.org/**', (route) =>
      route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { name: 'lens-example', version: '2.1.0' } }),
    )
    const page = await context.newPage()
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
    const open = (path) => execute('Main.openUri', pathToFileURL(path).href)
    const closeTab = async (remaining) => {
      await page.locator('.MainTabSelected .EditorTabCloseButton').click()
      await expect(page.locator('.MainTab')).toHaveCount(remaining)
    }
    const lens = page.locator('.EditorCodeLensAction', { hasText: 'Update lens-example to 2.1.0' })
    const getWorkers = () => page.workers().filter((worker) => worker.url().includes('version-lens'))
    const expectWorkerCount = (count) => expect.poll(() => getWorkers().length, { timeout: delay + 10_000 }).toBe(count)
    await execute('Preferences.update', { 'editor.extensionCodeLens': true, 'extensions.autoDisposeDelay': delay })

    // Other files do not start the extension. This one stays open and must not keep the extension running either.
    await open(textFile)
    await expect(page.locator('.EditorRow', { hasText: 'notes' })).toBeVisible()
    await expectWorkerCount(0)

    await open(file)
    await expect(lens).toBeVisible({ timeout: 20_000 })
    await expectWorkerCount(2)
    const firstWorkers = getWorkers()

    // Both workers survive while a second package.json is open.
    await open(nestedFile)
    await expect(lens).toBeVisible({ timeout: 20_000 })
    await closeTab(2)
    await page.waitForTimeout(delay * 2)
    expect(getWorkers()).toEqual(firstWorkers)

    await closeTab(1)
    await expectWorkerCount(0)

    // A package.json that is opened later or right after closing the previous one always gets its code lens.
    for (const pause of [0, 10, delay - 20, delay, delay + 20, delay * 2]) {
      await open(file)
      await expect(lens).toBeVisible({ timeout: 20_000 })
      await closeTab(1)
      await expect(lens).toHaveCount(0)
      await page.waitForTimeout(pause)
    }
    await open(file)
    await expect(lens).toBeVisible({ timeout: 20_000 })
    await expectWorkerCount(2)
    await closeTab(1)
    await expectWorkerCount(0)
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
