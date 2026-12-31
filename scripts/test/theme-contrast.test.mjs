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

// WCAG AA: 3:1 for icons (non-text UI), 4.5:1 for text.
const MIN_ICON_CONTRAST = 3
const MIN_TEXT_CONTRAST = 4.5

const parseColor = (value) => {
  const match = value.match(/rgba?\(([^)]+)\)/)
  assert.ok(match, `expected an rgb(a) color, got ${value}`)
  const [r, g, b, a = '1'] = match[1].split(',').map((part) => Number.parseFloat(part))
  return { r, g, b, a }
}

// Alpha compositing over an opaque background.
const composite = (foreground, background) => ({
  r: foreground.a * foreground.r + (1 - foreground.a) * background.r,
  g: foreground.a * foreground.g + (1 - foreground.a) * background.g,
  b: foreground.a * foreground.b + (1 - foreground.a) * background.b,
  a: 1,
})

const relativeLuminance = ({ r, g, b }) => {
  const linear = (channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

const contrastRatio = (first, second) => {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second))
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second))
  return (lighter + 0.05) / (darker + 0.05)
}

const ratioOf = (foregroundValue, backgroundValue) => {
  const background = parseColor(backgroundValue)
  const foreground = composite(parseColor(foregroundValue), background)
  return contrastRatio(foreground, background)
}

test('default theme meets WCAG AA contrast for activity bar icons and status bar text', { timeout: 180_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-theme-contrast-'))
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

    // The bars and the theme CSS are applied after the file tree is visible, so wait for them before reading styles.
    await expect(page.locator('.ActivityBar .ActivityBarItemSelected')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('.ActivityBar .ActivityBarItem:not(.ActivityBarItemSelected)').first()).toBeAttached({ timeout: 20_000 })
    await expect(page.locator('.StatusBar')).toBeVisible({ timeout: 20_000 })

    const measure = async () => {
      const styles = await page.evaluate(() => {
        const selected = document.querySelector('.ActivityBar .ActivityBarItemSelected')
        const inactive = [...document.querySelectorAll('.ActivityBar .ActivityBarItem')].find(
          (item) => !item.classList.contains('ActivityBarItemSelected'),
        )
        const activityBar = document.querySelector('.ActivityBar')
        const statusBar = document.querySelector('.StatusBar')
        const computed = (element) => getComputedStyle(element)
        return {
          activityBarBackground: computed(activityBar).backgroundColor,
          // Inactive items paint their icon with currentColor, so the item color is the icon color.
          inactiveIconColor: computed(inactive).color,
          selectedBackground: computed(selected).backgroundColor,
          selectedIconColor: computed(selected).color,
          statusBarBackground: computed(statusBar).backgroundColor,
          // The status bar sets its own text color and items inherit it, so this does not depend on an item label.
          statusBarTextColor: computed(statusBar).color,
        }
      })
      return {
        styles,
        inactiveIconRatio: ratioOf(styles.inactiveIconColor, styles.activityBarBackground),
        selectedIconRatio: ratioOf(styles.selectedIconColor, styles.selectedBackground),
        statusTextRatio: ratioOf(styles.statusBarTextColor, styles.statusBarBackground),
      }
    }
    // The theme CSS can still be settling, so poll until the thresholds hold or the timeout expires.
    await expect
      .poll(async () => {
        const { inactiveIconRatio, statusTextRatio } = await measure()
        return inactiveIconRatio >= MIN_ICON_CONTRAST && statusTextRatio >= MIN_TEXT_CONTRAST
      }, { timeout: 20_000 })
      .toBe(true)
    const { styles, inactiveIconRatio, selectedIconRatio, statusTextRatio } = await measure()
    assert.ok(
      inactiveIconRatio >= MIN_ICON_CONTRAST,
      `inactive activity bar icon contrast ${inactiveIconRatio.toFixed(2)} is below ${MIN_ICON_CONTRAST}: ${JSON.stringify(styles)}`,
    )
    assert.ok(
      statusTextRatio >= MIN_TEXT_CONTRAST,
      `status bar text contrast ${statusTextRatio.toFixed(2)} is below ${MIN_TEXT_CONTRAST}: ${JSON.stringify(styles)}`,
    )
    // The selected item must stay more prominent than the inactive ones.
    assert.ok(
      selectedIconRatio > inactiveIconRatio,
      `selected icon contrast ${selectedIconRatio.toFixed(2)} should exceed inactive ${inactiveIconRatio.toFixed(2)}`,
    )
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
