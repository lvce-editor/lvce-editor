import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))
const iconDelay = 200

const startServer = async (server) => {
  let serverLog = ''
  return new Promise((resolve, reject) => {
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
}

// Records which icons are still loading in the first frame that contains the activity bar and the explorer.
const recordFirstFrames = () => {
  const getMissingIcons = (elements) => {
    const loaded = new Set(
      performance
        .getEntriesByType('resource')
        .filter((entry) => entry.responseEnd > 0)
        .map((entry) => entry.name),
    )
    const urls = elements.map((element) => getComputedStyle(element).maskImage.match(/url\("(.*)"\)/)?.[1]).filter(Boolean)
    return { count: urls.length, missing: urls.filter((url) => !loaded.has(url)) }
  }
  const frames = {}
  globalThis.startupFrames = frames
  const checkFrame = () => {
    if (!frames.activityBar && document.querySelector('.ActivityBarItem')) {
      frames.activityBar = getMissingIcons([...document.querySelectorAll('.ActivityBarItem, .ActivityBarItem .MaskIcon')])
    }
    if (!frames.explorer && document.querySelector('.SideBarTitleAreaTitle')?.textContent) {
      frames.explorer = {
        ...getMissingIcons([...document.querySelectorAll('.SideBarTitleArea .MaskIcon')]),
        files: document.querySelectorAll('.Explorer .TreeItem').length,
      }
    }
    if (!frames.activityBar || !frames.explorer) {
      requestAnimationFrame(checkFrame)
    }
  }
  requestAnimationFrame(checkFrame)
}

test('activity bar and explorer are shown together with their icons', { timeout: 120_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-startup-icons-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace)
    await writeFile(join(workspace, 'index.html'), '<h1>hello</h1>\n')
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
    const url = await startServer(server)
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    await page.addInitScript(recordFirstFrames)
    // Without a delay, icons that are requested too late can still arrive before the next frame.
    await page.route(/\.svg$/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, iconDelay))
      await route.continue()
    })
    await page.goto(url)
    await page.waitForFunction(() => globalThis.startupFrames.activityBar && globalThis.startupFrames.explorer, undefined, { timeout: 60_000 })
    const { activityBar, explorer } = await page.evaluate(() => globalThis.startupFrames)

    assert.ok(activityBar.count >= 6, `expected all activity bar icons, got ${activityBar.count}`)
    assert.deepEqual(activityBar.missing, [])
    assert.equal(explorer.files, 1)
    assert.equal(explorer.count, 4)
    assert.deepEqual(explorer.missing, [])
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      server.kill()
      await once(server, 'exit')
    }
    await rm(profile, { recursive: true, force: true })
  }
})
