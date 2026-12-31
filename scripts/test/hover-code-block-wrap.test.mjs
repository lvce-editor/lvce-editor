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

const longLine = '    -e        enable interpretation of the following backslash-escaped characters in each argument'
const longWord = 'x'.repeat(200)
const codeLines = ['echo [-neE] [arg ...]', longLine, longWord, ...Array.from({ length: 30 }, (_, index) => `    line ${index}`)]
const source = `echo()

/**
 * Prints the arguments.
 *
 * \`\`\`text
${codeLines.map((line) => ` * ${line}`).join('\n')}
 * \`\`\`
 */
function echo() {}
`

test('long lines in hover code blocks wrap instead of being cut off', { timeout: 120_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-hover-code-wrap-'))
  let server
  let browser
  try {
    const workspace = join(profile, 'workspace')
    await mkdir(workspace)
    const file = join(workspace, 'echo.ts')
    await writeFile(file, source)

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
    await execute('Main.openUri', pathToFileURL(file).href)
    const call = page.locator('.Main .Editor .EditorRow').first()
    await expect(call).toHaveText('echo()', { timeout: 20_000 })
    const hover = page.locator('.EditorHover')
    const code = hover.locator('.HoverDocumentation pre code')
    // The TypeScript worker can still be starting, in which case there is no hover yet.
    await expect(async () => {
      await call.click({ position: { x: 5, y: 10 } })
      await page.keyboard.press('ControlOrMeta+KeyH')
      await expect(code).toBeVisible({ timeout: 3_000 })
    }).toPass({ timeout: 60_000 })
    await expect(code).toContainText(longLine)
    await expect(code).toContainText(longWord)

    const measure = () =>
      code.evaluate((code) => {
        const pre = code.parentElement
        const hover = code.closest('.EditorHover')
        const right = pre.getBoundingClientRect().left + pre.clientLeft + pre.clientWidth
        return {
          hoverIsScrollable: hover.scrollHeight > hover.clientHeight,
          hiddenHoverWidth: hover.scrollWidth - hover.clientWidth,
          hiddenPreWidth: pre.scrollWidth - pre.clientWidth,
          linesInsidePre: [...code.getClientRects()].every((rect) => rect.right <= right + 1),
          whiteSpace: getComputedStyle(code).whiteSpace,
        }
      })
    const expected = {
      hoverIsScrollable: true,
      hiddenHoverWidth: 0,
      hiddenPreWidth: 0,
      linesInsidePre: true,
      whiteSpace: 'pre-wrap',
    }
    expect(await measure()).toEqual(expected)

    // The shared markdown styles set white-space: pre on code blocks and can be loaded after the hover styles.
    await page.addStyleTag({ content: await readFile(join(root, 'static/css/parts/Markdown.css'), 'utf8') })
    expect(await measure()).toEqual(expected)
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
