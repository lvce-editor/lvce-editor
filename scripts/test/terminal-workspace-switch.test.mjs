import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))

const startServer = async (profile, workspace) => {
  const workers = JSON.parse(await readFile(join(root, 'packages/renderer-worker/src/parts/Workers/Workers.json'), 'utf8'))
  await bundleBuiltinSettings({ toRoot: join(root, 'packages/renderer-worker/node_modules'), workers })
  const server = spawn(process.execPath, ['packages/server/bin/server.js', workspace], {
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
    const timer = globalThis.setTimeout(() => reject(new Error(`Server readiness timed out: ${serverLog}`)), 30_000)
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
  return { server, url }
}

const stopServer = async (server) => {
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit')
    server.kill()
    await exited
  }
}

const withWorkbench = async (fn) => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-terminal-workspace-switch-'))
  let server
  let browser
  try {
    const workspaces = ['workspace-a', 'workspace-b', 'workspace-c'].map((name) => join(profile, name))
    await Promise.all(workspaces.map((workspace) => mkdir(workspace)))
    const started = await startServer(profile, workspaces[0])
    server = started.server
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN })
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await page.goto(`${started.url}/#workspace=${encodeURIComponent(pathToFileURL(workspaces[0]).href)}`)
    await expect(page.locator('.Main')).toBeVisible({ timeout: 20_000 })
    const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
    page.setDefaultTimeout(15_000)
    const executeCommand = (id, ...args) => {
      const result = page.evaluate(
        async ({ rendererEntry, id, args }) => {
          const renderer = await import(rendererEntry)
          return renderer.executeCommand(id, ...args)
        },
        { rendererEntry, id, args },
      )
      // page.evaluate has no timeout. Without one, a stuck command would keep the browser and the server running.
      const timeout = setTimeout(30_000, undefined, { ref: false }).then(() => {
        throw new Error(`Command timed out: ${id}`)
      })
      return Promise.race([result, timeout])
    }
    await fn({ page, executeCommand, workspaces })
  } finally {
    await browser?.close()
    await stopServer(server)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

const getTerminals = (page) => page.locator('.XtermTerminal')

// The printed marker differs from the typed command, so its echo cannot match.
const expectInteractiveTerminal = async (page, folderName) => {
  await expect(getTerminals(page)).toHaveCount(1, { timeout: 15_000 })
  const rows = getTerminals(page).locator('.xterm-rows')
  // Wait for the shell prompt before typing.
  await expect(rows).toHaveText(/\S/, { timeout: 30_000 })
  await getTerminals(page).click()
  await page.keyboard.type(`node -p "'cwd=' + require('path').basename(process.cwd())"`)
  await page.keyboard.press('Enter')
  await expect(rows).toContainText(`cwd=${folderName}`, { timeout: 15_000 })
}

test('switching the workspace opens a new terminal when Terminals was selected by clicking its panel tab', { timeout: 180_000 }, async () => {
  await withWorkbench(async ({ page, executeCommand, workspaces }) => {
    await executeCommand('Layout.showPanel', 'Problems')
    await page.getByRole('tab', { name: 'Terminals' }).click()
    await expectInteractiveTerminal(page, 'workspace-a')

    await executeCommand('Workspace.setPath', workspaces[1])
    await expectInteractiveTerminal(page, 'workspace-b')

    await executeCommand('Workspace.setPath', workspaces[0])
    await expectInteractiveTerminal(page, 'workspace-a')
  })
})

test('overlapping workspace switches leave one terminal in the last workspace', { timeout: 240_000 }, async () => {
  await withWorkbench(async ({ page, executeCommand, workspaces }) => {
    await executeCommand('Layout.showPanel', 'Terminals')
    await expectInteractiveTerminal(page, 'workspace-a')

    // The second switch starts while the views still react to the first one.
    for (const delay of [10, 20, 30]) {
      // Only the last one is awaited: views may drop their work for an outdated workspace without finishing it.
      executeCommand('Workspace.setPath', workspaces[1]).catch(() => {})
      await setTimeout(delay)
      await executeCommand('Workspace.setPath', workspaces[2])
      await expectInteractiveTerminal(page, 'workspace-c')

      // Switching to another workspace and back ends in the first workspace.
      executeCommand('Workspace.setPath', workspaces[0]).catch(() => {})
      await setTimeout(delay)
      executeCommand('Workspace.setPath', workspaces[1]).catch(() => {})
      await setTimeout(delay)
      await executeCommand('Workspace.setPath', workspaces[0])
      await expectInteractiveTerminal(page, 'workspace-a')
    }
  })
})

test('a failed command keeps its terminal open with a shell in the command directory', { timeout: 180_000 }, async () => {
  await withWorkbench(async ({ page, executeCommand, workspaces }) => {
    await executeCommand('Layout.showPanel', 'Terminals')
    await expectInteractiveTerminal(page, 'workspace-a')

    // node exists on every runner, unlike sh, which Windows does not provide. The exit is delayed so the
    // script's output is written after its terminal has been created, not during the spawn.
    await executeCommand('Layout.runInTerminal', {
      command: process.execPath,
      args: ['-e', "setTimeout(() => { console.log('script-failed'); process.exitCode = 3 }, 2000)"],
      cwd: workspaces[1],
    })
    // The exit message is covered by unit tests: a new shell's startup can clear the screen, so it is not asserted here.
    const scriptRows = getTerminals(page).last().locator('.xterm-rows')

    // The failed script's tab must still take input: the shell replaces the exited command in the same tab.
    // Input typed before the new shell exists is dropped, so retype until its output appears.
    await getTerminals(page).last().click()
    await expect
      .poll(
        async () => {
          await page.keyboard.type(`node -p "'cwd=' + require('path').basename(process.cwd())"`)
          await page.keyboard.press('Enter')
          return (await scriptRows.textContent()).includes('cwd=workspace-b')
        },
        { intervals: [1_000], timeout: 30_000 },
      )
      .toBe(true)
  })
})
