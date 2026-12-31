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

const viewId = 'claude.views.chat'

// A view asks for the focus two animation frames after it is rendered.
const waitForFocusRequests = (page) => {
  return page.evaluate(async () => {
    for (let i = 0; i < 10; i++) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
  })
}

test('a view that loads in the background does not take the focus', { timeout: 120_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-restored-view-focus-'))
  let server
  let browser
  try {
    const workspaces = ['workspace-a', 'workspace-b'].map((name) => join(profile, name))
    await Promise.all(workspaces.map((workspace) => mkdir(workspace)))
    // The Claude extension is disabled by default. Its view focuses the prompt when it is created.
    const extensionsFolder = join(profile, 'data/lvce-oss/extensions')
    await mkdir(extensionsFolder, { recursive: true })
    await writeFile(
      join(extensionsFolder, 'disabled-extensions.json'),
      JSON.stringify({ disabledExtensions: [], enabledExtensions: ['builtin.claude'] }),
    )
    const workers = JSON.parse(await readFile(join(root, 'packages/renderer-worker/src/parts/Workers/Workers.json'), 'utf8'))
    await bundleBuiltinSettings({ toRoot: join(root, 'packages/renderer-worker/node_modules'), workers })
    server = spawn(process.execPath, ['packages/server/bin/server.js', workspaces[0]], {
      cwd: root,
      env: {
        ...process.env,
        FOLDER: workspaces[0],
        HOME: profile,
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
    page.setDefaultTimeout(20_000)
    let extensionRequested = Promise.withResolvers()
    let extensionReleased = Promise.resolve()
    await page.context().route(/claudeMain\.js/, async (route) => {
      extensionRequested.resolve()
      await extensionReleased
      await route.continue()
    })
    const holdExtension = () => {
      extensionRequested = Promise.withResolvers()
      const { promise, resolve } = Promise.withResolvers()
      extensionReleased = promise
      return resolve
    }
    const executeCommand = async (id, ...args) => {
      const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
      return page.evaluate(
        async ({ rendererEntry, id, args }) => {
          const renderer = await import(rendererEntry)
          await renderer.executeCommand(id, ...args)
        },
        { rendererEntry, id, args },
      )
    }
    const input = page.locator('.ClaudeInput')
    const terminal = page.locator('.XtermTerminal').first()
    const terminalInput = terminal.locator('.xterm-helper-textarea')
    await page.goto(`${url}/#workspace=${encodeURIComponent(pathToFileURL(workspaces[0]).href)}`)
    await expect(page.locator('.Explorer')).toBeVisible({ timeout: 30_000 })
    await executeCommand('Layout.toggleSideBarView', viewId)
    await expect(input).toBeVisible()
    await executeCommand('Layout.showPanel', 'Terminals')
    await expect(terminal).toBeVisible()

    // The layout is restored, and the user works in the terminal while the view still loads.
    // Reloading does not wait until the layout is saved, so save it first.
    await executeCommand('SaveState.handleVisibilityChange', 'hidden')
    const releaseRestored = holdExtension()
    await page.reload()
    await terminal.click()
    await expect(terminalInput).toBeFocused()
    await page.keyboard.type('echo first')
    await extensionRequested.promise
    await expect(input).toHaveCount(0)
    releaseRestored()
    await expect(input).toBeVisible()
    await waitForFocusRequests(page)
    await expect(terminalInput).toBeFocused()
    await page.keyboard.type('second')
    // Enter still belongs to the terminal: the line is there twice, once as input and once as output.
    await page.keyboard.press('Enter')
    await expect(terminal).toContainText(/firstsecond[^]*firstsecond/)
    await expect(input).toHaveValue('')

    // Another workspace creates the view again.
    const releaseSwitched = holdExtension()
    const explorer = page.locator('.Explorer .ListItems')
    await executeCommand('Workspace.setPath', pathToFileURL(workspaces[1]).href)
    await extensionRequested.promise
    await explorer.click()
    await expect(explorer).toBeFocused()
    await input.evaluate((element) => element.setAttribute('data-old', 'true'))
    releaseSwitched()
    await expect(page.locator('.ClaudeInput[data-old]')).toHaveCount(0)
    await expect(input).toBeVisible()
    await waitForFocusRequests(page)
    await expect(explorer).toBeFocused()

    // The user can still move the focus to the prompt, with its command and by opening the view.
    await executeCommand('ExtensionHost.executeCommand', 'claude.focusInput')
    await expect(input).toBeFocused()
    await executeCommand('Layout.toggleSideBarView', viewId)
    await expect(input).toHaveCount(0)
    await executeCommand('Layout.toggleSideBarView', viewId)
    await expect(input).toBeFocused()
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      server.kill()
      await once(server, 'exit')
    }
    await rm(profile, { recursive: true, force: true })
  }
})
