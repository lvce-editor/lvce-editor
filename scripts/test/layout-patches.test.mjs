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

test('toggling layout parts keeps the other views mounted, focused and scrolled', { timeout: 90_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-layout-patches-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace)
    const file = join(workspace, 'file.txt')
    await writeFile(file, 'content\n')
    const tabs = Array.from({ length: 10 }, (_, index) => join(workspace, `tab-with-a-long-name-${index}.txt`))
    await Promise.all(tabs.map((tab) => writeFile(tab, '')))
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
    const patchErrors = []
    page.on('console', (message) => {
      if (/Cannot navigate|Error applying patch|Cannot set reference|Unknown navigation/.test(message.text())) {
        patchErrors.push(message.text())
      }
    })
    await page.goto(`${url}/#workspace=${encodeURIComponent(pathToFileURL(workspace).href)}`)
    await expect(page.locator('.Main')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('.Explorer')).toBeVisible({ timeout: 20_000 })
    const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
    const execute = (command, ...args) =>
      page.evaluate(
        async ({ rendererEntry, command, args }) => {
          const renderer = await import(rendererEntry)
          await renderer.executeCommand(command, ...args)
        },
        { rendererEntry, command, args },
      )
    const getParts = () =>
      page.evaluate(() => {
        const names = ['TitleBar', 'ActivityBarLayout', 'SideBar', 'SashSideBar', 'Main', 'Panel', 'StatusBar', 'SashPanel']
        const elements = document.querySelectorAll('.Workbench > *, .WorkbenchBody > *, .WorkbenchMain > *, .ContentArea > *')
        return [...elements].map((element) => names.find((name) => element.classList.contains(name))).filter(Boolean)
      })

    await execute('Main.openUri', pathToFileURL(file).href)
    const input = page.locator('textarea[name="editor"]')
    await input.focus()
    await expect(input).toBeFocused()
    await page.evaluate(() => {
      const main = document.querySelector('.Main')
      const state = { main, removed: 0, blurred: 0 }
      Object.assign(globalThis, { layoutTest: state })
      new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          state.removed += [...mutation.removedNodes].filter((node) => node.contains(main)).length
        }
      }).observe(document.body, { childList: true, subtree: true })
      document.activeElement.addEventListener('blur', () => state.blurred++)
    })
    const assertMainWasKept = async (label) => {
      const result = await page.evaluate(() => {
        const { main, removed, blurred } = globalThis.layoutTest
        return { blurred, connected: main.isConnected && document.querySelector('.Main') === main, removed }
      })
      assert.deepEqual(result, { blurred: 0, connected: true, removed: 0 }, label)
      await expect(input).toBeFocused()
    }

    const initialParts = await getParts()
    assert.ok(initialParts.includes('SideBar') && initialParts.includes('ActivityBarLayout') && initialParts.includes('StatusBar'))
    const toggles = [
      ['Layout.toggleSideBar', ['SideBar', 'SashSideBar']],
      ['Layout.toggleActivityBar', ['ActivityBarLayout']],
      ['Layout.toggleStatusBar', ['StatusBar']],
      ['Layout.toggleTitleBar', ['TitleBar']],
    ]
    for (const [command, hidden] of toggles) {
      await execute(command)
      await expect.poll(getParts, command).toEqual(initialParts.filter((part) => !hidden.includes(part)))
      await assertMainWasKept(`${command} hide`)
      await execute(command)
      await expect.poll(getParts, command).toEqual(initialParts)
      await assertMainWasKept(`${command} show`)
    }

    // Hide everything and show it again in another order
    for (const [command] of toggles) {
      await execute(command)
    }
    await assertMainWasKept('hide all')
    for (const [command] of [toggles[2], toggles[0], toggles[3], toggles[1]]) {
      await execute(command)
    }
    await expect.poll(getParts).toEqual(initialParts)
    await assertMainWasKept('show all')

    // The tab strip stays scrolled when another part is toggled
    for (const tab of tabs) {
      await execute('Main.openUri', pathToFileURL(tab).href)
    }
    const strip = page.locator('.MainTabs')
    await expect(strip.locator('.MainTab')).toHaveCount(tabs.length + 1)
    const scrollLeft = await strip.evaluate((element) => {
      element.scrollLeft = 40
      return element.scrollLeft
    })
    assert.equal(scrollLeft, 40)
    await execute('Layout.toggleStatusBar')
    await expect.poll(getParts).toEqual(initialParts.filter((part) => part !== 'StatusBar'))
    await execute('Layout.toggleStatusBar')
    await expect.poll(getParts).toEqual(initialParts)
    assert.equal(await strip.evaluate((element) => element.scrollLeft), scrollLeft)

    // Moving the side bar changes the position of mounted views
    await execute('Layout.toggleSideBarPosition')
    await expect
      .poll(getParts)
      .toEqual(
        initialParts.map(
          (part) => ({ ActivityBarLayout: 'Main', Main: 'ActivityBarLayout', SashSideBar: 'SideBar', SideBar: 'SashSideBar' })[part] ?? part,
        ),
      )
    await execute('Layout.toggleSideBarPosition')
    await expect.poll(getParts).toEqual(initialParts)

    // A widget that is appended to the layout outside of its dom stays open and focused
    await execute('QuickPick.showEverything')
    const quickPickInput = page.locator('.QuickPick input')
    await expect(quickPickInput).toBeFocused()
    await quickPickInput.evaluate((element) => Object.assign(globalThis, { quickPickInput: element }))
    await execute('Layout.toggleStatusBar')
    await expect.poll(getParts).toEqual(initialParts.filter((part) => part !== 'StatusBar'))
    await execute('Layout.toggleStatusBar')
    await expect.poll(getParts).toEqual(initialParts)
    await execute('Layout.toggleSideBar')
    await expect.poll(getParts).toEqual(initialParts.filter((part) => part !== 'SideBar' && part !== 'SashSideBar'))
    assert.ok(await quickPickInput.evaluate((element) => element === globalThis.quickPickInput))
    await expect(quickPickInput).toBeFocused()
    await execute('Viewlet.closeWidget', 'QuickPick')
    await execute('Layout.toggleSideBar')
    await expect.poll(getParts).toEqual(initialParts)
    await expect(page.locator('.QuickPick')).toHaveCount(0)
    assert.deepEqual(patchErrors, [])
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
