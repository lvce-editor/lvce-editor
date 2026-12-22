import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))

// With the default layout, the bottom panel spans the main area and the sidebar,
// stops at the activity bar, and the activity bar runs down to the status bar.
test('default panel stops at the activity bar and the activity bar reaches the status bar', { timeout: 120_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-terminal-panel-activity-bar-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace, { recursive: true })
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
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await page.goto(url)
    await page.getByRole('menuitem', { name: 'Terminal', exact: true }).click({ timeout: 20_000 })
    await page.getByRole('menuitem', { name: 'New Terminal', exact: true }).click()
    const panel = page.locator('.Panel')
    await expect(panel.locator('.XtermTerminal').first()).toBeVisible({ timeout: 30_000 })
    // Let the final layout settle after the panel opens.
    await page.waitForTimeout(500)

    const panelBox = await panel.boundingBox()
    const activityBarBox = await page.locator('.ActivityBarLayout').boundingBox()
    const sideBarBox = await page.locator('.SideBar:not(.SecondarySideBar)').boundingBox()
    const statusBarBox = await page.locator('.StatusBar').boundingBox()
    assert.ok(panelBox && activityBarBox && sideBarBox && statusBarBox)

    // The activity bar runs from the content top down to the status bar.
    assert.ok(
      Math.abs(activityBarBox.y + activityBarBox.height - statusBarBox.y) <= 1,
      `activity bar ends at ${activityBarBox.y + activityBarBox.height}px but the status bar starts at ${statusBarBox.y}px`,
    )
    // The panel never covers the activity bar and reaches its edge.
    const panelRight = panelBox.x + panelBox.width
    const activityBarLeft = activityBarBox.x
    const activityBarRight = activityBarBox.x + activityBarBox.width
    assert.ok(
      panelRight <= activityBarLeft + 1 || panelBox.x >= activityBarRight - 1,
      `panel spans ${panelBox.x}-${panelRight}px and overlaps the activity bar at ${activityBarLeft}-${activityBarRight}px`,
    )
    assert.ok(
      Math.abs(panelRight - activityBarLeft) <= 1 || Math.abs(panelBox.x - activityBarRight) <= 1,
      `panel edge ${panelRight}px should meet the activity bar at ${activityBarLeft}px`,
    )
    // The panel extends under the sidebar, so the sidebar ends at the panel top.
    assert.ok(panelBox.x <= sideBarBox.x + 1, `panel starts at ${panelBox.x}px but the sidebar starts at ${sideBarBox.x}px`)
    assert.ok(
      Math.abs(sideBarBox.y + sideBarBox.height - panelBox.y) <= 1,
      `sidebar ends at ${sideBarBox.y + sideBarBox.height}px but the panel starts at ${panelBox.y}px`,
    )
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      server.kill()
      await once(server, 'exit')
    }
    await rm(profile, { recursive: true, force: true })
  }
})
