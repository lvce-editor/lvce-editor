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

test('terminal tabs leave the scrollback thumb visible and draggable', { timeout: 90_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-terminal-scrollbar-'))
  let server
  let browser
  try {
    const config = join(profile, 'config', 'lvce-oss')
    await mkdir(config, { recursive: true })
    await writeFile(join(config, 'settings.json'), JSON.stringify({ 'terminal.tabs.enabled': true }))
    const workers = JSON.parse(await readFile(join(root, 'packages/renderer-worker/src/parts/Workers/Workers.json'), 'utf8'))
    await bundleBuiltinSettings({ toRoot: join(root, 'packages/renderer-worker/node_modules'), workers })
    server = spawn(process.execPath, ['packages/server/bin/server.js', profile], {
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
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await page.goto(url)
    await page.getByRole('menuitem', { name: 'Terminal', exact: true }).click({ timeout: 20_000 })
    await page.getByRole('menuitem', { name: 'New Terminal', exact: true }).click()
    const terminal = page.locator('.Terminals > .XtermTerminal')
    const tabs = page.locator('.TerminalTabs')
    await expect(terminal.locator('.xterm')).toBeVisible()
    await expect(tabs).toHaveCount(0)

    // Start the fixture after resizing and clear startup output before writing scrollback.
    const script = join(profile, 'scrollback.cjs')
    await writeFile(
      script,
      `process.stdout.write('terminal-ready')
process.stdin.once('data', () => {
  process.stdout.write('\\x1b[2J\\x1b[3J\\x1b[H')
  for (let i = 0; i < 200; i++) console.log('terminal-line-' + i)
})
process.stdin.resume()
`,
    )
    await page.evaluate(
      async ({ command, script, cwd }) => {
        const entry = [...document.querySelectorAll('script[type="module"]')].find((node) => node.src.includes('rendererProcessMain'))
        const renderer = await import(entry.src)
        await renderer.executeCommand('Terminals.addTerminal', cwd, { command, args: [script] })
      },
      { command: process.execPath, script, cwd: profile },
    )
    await expect(tabs.locator('.TerminalTab')).toHaveCount(2)
    const sash = page.locator('.TerminalTabsSash')
    const initialTabs = await tabs.boundingBox()
    const sashBox = await sash.boundingBox()
    assert.ok(initialTabs && sashBox)
    const sashX = sashBox.x + sashBox.width / 2
    const sashY = sashBox.y + sashBox.height / 2
    await page.mouse.move(sashX, sashY)
    await page.mouse.down()
    await page.mouse.move(sashX - 60, sashY, { steps: 4 })
    await page.mouse.up()
    await expect.poll(async () => (await tabs.boundingBox())?.width).toBeGreaterThan(initialTabs.width)

    const screen = terminal.locator('.xterm-screen')
    const rows = terminal.locator('.xterm-rows')
    await expect(rows).toContainText('terminal-ready')
    await screen.click()
    await page.keyboard.press('Enter')
    await expect(rows).toContainText('terminal-line-199', { timeout: 15_000 })
    await screen.hover()
    const scrollbar = terminal.locator('.xterm .scrollbar.vertical')
    await expect(scrollbar).toHaveClass(/\bvisible\b/)
    const thumb = await scrollbar.locator('.slider').boundingBox()
    const tabsBox = await tabs.boundingBox()
    assert.ok(thumb && tabsBox)
    assert.ok(thumb.x + thumb.width <= tabsBox.x, 'scrollbar thumb must end before the terminal tabs')

    const x = thumb.x + thumb.width / 2
    const y = thumb.y + thumb.height / 2
    const hitsThumb = await scrollbar.locator('.slider').evaluate((element, { x, y }) => document.elementFromPoint(x, y) === element, { x, y })
    assert.ok(hitsThumb, 'scrollbar thumb must receive pointer events')
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, tabsBox.y + 2, { steps: 8 })
    await page.mouse.up()
    try {
      await expect(rows).toContainText('terminal-line-0')
    } catch (error) {
      const geometry = await terminal.evaluate((element) =>
        [...element.querySelectorAll('.xterm-scrollable-element, .scrollbar.vertical, .scrollbar.vertical .slider')].map((node) => ({
          className: node.className,
          style: node.getAttribute('style'),
          scrollTop: node.scrollTop,
          scrollHeight: node.scrollHeight,
        })),
      )
      throw new Error(`Unexpected scrollback after dragging the thumb: ${JSON.stringify(geometry)}`, { cause: error })
    }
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
