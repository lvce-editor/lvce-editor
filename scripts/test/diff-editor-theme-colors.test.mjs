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

// Keys that the diff view reads as --DiffEditor* CSS variables (see diff-view RenderCss).
const diffEditorKeys = [
  'DiffEditorInsertedLineBackground',
  'DiffEditorRemovedLineBackground',
  'DiffEditorInsertedTextBackground',
  'DiffEditorRemovedTextBackground',
  'DiffEditorDiagonalFill',
  'DiffEditorGutterInsertedLineBackground',
  'DiffEditorGutterRemovedLineBackground',
  'DiffEditorOverviewInsertedForeground',
  'DiffEditorOverviewRemovedForeground',
]

const normalize = (value) => value.replaceAll(/\s+/g, '')

test('diff editor theme colors follow the active color theme', { timeout: 180_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-diff-theme-colors-'))
  let server
  let browser
  let serverLog = ''
  try {
    const config = join(profile, 'config', 'lvce-oss')
    await mkdir(config, { recursive: true })
    await writeFile(join(config, 'settings.json'), JSON.stringify({ 'workbench.colorTheme': 'slime' }))
    const workers = JSON.parse(await readFile(join(root, 'packages/renderer-worker/src/parts/Workers/Workers.json'), 'utf8'))
    await bundleBuiltinSettings({ toRoot: join(root, 'packages/renderer-worker/node_modules'), workers })
    server = spawn(process.execPath, ['packages/server/bin/server.js'], {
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
    await expect(page.getByRole('tree', { name: 'Files Explorer' })).toBeVisible({ timeout: 20_000 })

    const selectTheme = async (theme) => {
      await page.locator('.ActivityBar [title="Settings"]').click()
      await page.getByText('Color Theme', { exact: true }).click()
      await page
        .locator('.QuickPickItem')
        .filter({ hasText: new RegExp(`^${theme}$`) })
        .click()
      await expect(page.locator('.QuickPick')).toBeHidden()
    }
    const readDiffColors = () =>
      page.evaluate((keys) => {
        const style = getComputedStyle(document.documentElement)
        return Object.fromEntries(keys.map((key) => [key, style.getPropertyValue(`--${key}`).trim()]))
      }, diffEditorKeys)

    // Dark theme: the CSS variables must be set to the values authored in the theme file.
    const slime = JSON.parse(await readFile(join(root, 'extensions/builtin.theme-slime/color-theme.json'), 'utf8')).colors
    const darkColors = await readDiffColors()
    for (const key of diffEditorKeys) {
      assert.ok(darkColors[key], `--${key} should be set for the slime theme`)
      assert.equal(normalize(darkColors[key]), normalize(slime[key]), `--${key} should match the slime theme`)
    }

    // High-contrast theme: the variables must be set again and differ from the dark values.
    // The diagonal fill is a neutral hatch shared by both themes, so it is not expected to change.
    await selectTheme('high-contrast')
    await expect.poll(async () => (await readDiffColors())[diffEditorKeys[0]]).not.toBe(darkColors[diffEditorKeys[0]])
    const highContrastColors = await readDiffColors()
    for (const key of diffEditorKeys) {
      assert.ok(highContrastColors[key], `--${key} should be set for the high-contrast theme`)
      if (key !== 'DiffEditorDiagonalFill') {
        assert.notEqual(highContrastColors[key], darkColors[key], `--${key} should change with the color theme`)
      }
    }
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      const exited = once(server, 'exit')
      server.kill()
      await exited
    }
    await rm(profile, { recursive: true, force: true })
  }
})
