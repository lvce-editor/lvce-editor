import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, link, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))

// The Claude extension runs the `claude` CLI in an integrated terminal. A Node
// binary named `claude` stands in for the CLI on every platform.
const createClaudeExecutable = async (directory) => {
  await mkdir(directory, { recursive: true })
  const executable = join(directory, process.platform === 'win32' ? 'claude.exe' : 'claude')
  try {
    await link(process.execPath, executable)
  } catch {
    await copyFile(process.execPath, executable)
  }
  return executable
}

test('a terminal running the Claude CLI shows the Claude icon in its tab', { timeout: 90_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-terminal-claude-icon-'))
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
    await expect(terminal.locator('.xterm')).toBeVisible()

    const claude = await createClaudeExecutable(join(profile, 'bin'))
    const script = join(profile, 'claude-cli.cjs')
    await writeFile(script, ["console.log('claude-ready')", 'setInterval(() => {}, 1000)'].join('\n'))
    const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
    await page.evaluate(
      async ({ rendererEntry, command, script, cwd }) => {
        const renderer = await import(rendererEntry)
        await renderer.executeCommand('Terminals.addTerminal', cwd, { command, args: [script], cwd, keepOpen: true })
      },
      { rendererEntry, command: claude, script, cwd: profile },
    )
    await expect(terminal.locator('.xterm-rows')).toContainText('claude-ready', { timeout: 15_000 })

    const tabs = page.locator('.TerminalTab')
    await expect(tabs).toHaveCount(2)
    const shellTab = tabs.nth(0)
    const claudeTab = tabs.nth(1)
    await expect(claudeTab.locator('.TerminalTabLabel')).toHaveText('claude')
    const claudeIcon = claudeTab.locator('.TerminalTabIcon')
    await expect(claudeIcon).toBeVisible()
    await expect(claudeIcon).toHaveCSS('mask-image', /^url\("https?:\/\/[^/]+\/icons\/claude\.svg"\)$/)
    await expect(shellTab.locator('.TerminalTabIcon')).toHaveCSS('mask-image', /\/icons\/terminal(-[a-z]+)?\.svg"\)$/)

    const iconUrl = await claudeIcon.evaluate((element) => getComputedStyle(element).maskImage.slice('url("'.length, -'")'.length))
    const iconResponse = await page.request.get(iconUrl)
    assert.equal(iconResponse.status(), 200)
    assert.match(await iconResponse.text(), /<svg[\s>]/)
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
