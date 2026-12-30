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

// Completion rows get their symbol icon from these classes. Their mask images are only requested
// once an element that uses them is rendered, so the first completion popup showed labels without icons.
const readSymbolIconPaths = async () => {
  const css = await readFile(join(root, 'static/css/parts/Symbol.css'), 'utf8')
  const paths = [...css.matchAll(/url\((\/icons\/[^)]+)\)/g)].map((match) => match[1])
  return [...new Set(paths)].sort()
}

test('completion symbol icons are loaded before the first completion popup', { timeout: 120_000 }, async () => {
  const symbolIconPaths = await readSymbolIconPaths()
  assert.ok(symbolIconPaths.length >= 6, `expected symbol icons in Symbol.css, got ${symbolIconPaths.length}`)

  const profile = await mkdtemp(join(tmpdir(), 'lvce-completion-icons-'))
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
    // Slow icon responses make a late request visible: the icon is still loading when the popup is first painted.
    await page.route(/\.svg$/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, iconDelay))
      await route.continue()
    })
    await page.goto(url)
    await page.waitForFunction(() => document.querySelector('.ActivityBarItem'), undefined, { timeout: 60_000 })

    // Nothing is rendered that uses a symbol icon before the completion popup opens, so the icons must
    // be preloaded. Wait for them to finish loading instead of assuming a fixed delay.
    await page
      .waitForFunction(
        (paths) => {
          const loaded = new Map()
          for (const entry of performance.getEntriesByType('resource')) {
            const { pathname } = new URL(entry.name)
            if (paths.includes(pathname) && entry.responseEnd > 0) {
              loaded.set(pathname, (loaded.get(pathname) || 0) + 1)
            }
          }
          return paths.every((path) => loaded.has(path))
        },
        symbolIconPaths,
        { timeout: 15_000 },
      )
      .catch(() => {})

    const requests = await page.evaluate((paths) => {
      const counts = Object.fromEntries(paths.map((path) => [path, 0]))
      const statuses = {}
      for (const entry of performance.getEntriesByType('resource')) {
        const { pathname } = new URL(entry.name)
        if (pathname in counts) {
          counts[pathname]++
          statuses[pathname] = entry.responseStatus
        }
      }
      return { counts, statuses }
    }, symbolIconPaths)

    const missing = symbolIconPaths.filter((path) => requests.counts[path] === 0)
    assert.deepEqual(missing, [], `symbol icons not preloaded: ${missing.join(', ')}`)
    const requestedTwice = symbolIconPaths.filter((path) => requests.counts[path] > 1)
    assert.deepEqual(requestedTwice, [], `symbol icons requested more than once: ${requestedTwice.join(', ')}`)
    const failed = symbolIconPaths.filter((path) => requests.statuses[path] !== 200)
    assert.deepEqual(failed, [], `symbol icons did not load with status 200: ${failed.join(', ')}`)
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      server.kill()
      await once(server, 'exit')
    }
    await rm(profile, { recursive: true, force: true })
  }
})
