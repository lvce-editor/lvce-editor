import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative } from 'node:path'
import { test } from 'node:test'
import { _electron, expect } from '@playwright/test'

const execute = (page, command, ...args) =>
  page.evaluate(
    async ({ command, args }) => {
      const script = [...document.querySelectorAll('script[type="module"]')].find((node) => node.src.includes('rendererProcessMain'))
      const renderer = await import(script.src)
      await renderer.ready
      return renderer.executeCommand(command, ...args)
    },
    { command, args },
  )

test('Simple Browser menus follow the browser chrome theme in the workbench overlay', { timeout: 120_000 }, async () => {
  const executablePath = process.env.LVCE_ELECTRON_PATH
  assert.ok(executablePath, 'Set LVCE_ELECTRON_PATH to the built LVCE executable')
  const profile = await mkdtemp(join(tmpdir(), 'lvce-browser-menu-theme-'))
  const env = { ...process.env }
  for (const key of ['DEV', 'LVCE_ROOT', 'LVCE_SHARED_PROCESS_PATH', 'ELECTRON_RUN_AS_NODE']) {
    delete env[key]
  }
  for (const key of ['CONFIG', 'DATA', 'CACHE', 'STATE']) {
    env[`XDG_${key}_HOME`] = join(profile, key.toLowerCase())
  }
  const settings = join(env.XDG_CONFIG_HOME, 'lvce-oss')
  let app
  try {
    await mkdir(settings, { recursive: true })
    await writeFile(join(settings, 'settings.json'), JSON.stringify({ 'workbench.colorTheme': 'slime' }))
    const userData = join(profile, 'chromium')
    app = await _electron.launch({
      executablePath,
      args: ['--no-sandbox', '--password-store=basic', `--user-data-dir=${userData}`, profile],
      env,
      timeout: 60_000,
    })
    const [configHome, actualUserData] = await app.evaluate(({ app }) => [process.env.XDG_CONFIG_HOME, app.getPath('userData')])
    assert.equal(configHome, env.XDG_CONFIG_HOME)
    const profileRelativePath = relative(profile, actualUserData)
    assert.ok(profileRelativePath && !profileRelativePath.startsWith('..') && !isAbsolute(profileRelativePath))
    const page = await app.firstWindow()
    await expect(page.getByRole('tree', { name: 'Files Explorer' })).toBeVisible({ timeout: 30_000 })
    await execute(page, 'Layout.showPreview', 'simple-browser://')
    const browser = page.locator('.SimpleBrowser')
    const tab = browser.getByRole('tab', { selected: true })
    const menu = page.locator('#Menu-0')
    const openTabMenu = async () => {
      await tab.click({ button: 'right' })
      await expect(menu.getByRole('menuitem', { name: 'Mute Tab' })).toBeVisible()
    }
    const closeMenu = async () => {
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
    }
    await expect(browser).toHaveClass(/SimpleBrowserLight/)
    await openTabMenu()
    await expect(menu).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await expect(menu).toHaveCSS('color', 'rgb(36, 41, 47)')
    await expect(menu.getByRole('menuitem', { name: 'Close Other Tabs' })).toHaveCSS('color', 'rgb(104, 113, 125)')
    await expect(menu.locator('.MenuItemSeparatorLine')).toHaveCSS('background-color', 'rgb(215, 220, 225)')
    const mute = menu.getByRole('menuitem', { name: 'Mute Tab' })
    await mute.hover()
    await expect(mute).toHaveCSS('background-color', 'rgb(232, 237, 242)')
    if (process.env.LVCE_BROWSER_MENU_SCREENSHOT) {
      await page.screenshot({ path: process.env.LVCE_BROWSER_MENU_SCREENSHOT })
    }
    await closeMenu()

    await browser.getByRole('button', { name: 'Customize and control Simple Browser' }).click()
    await expect(menu.getByRole('menuitem', { name: 'Downloads' })).toBeVisible()
    await expect(menu).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await closeMenu()

    await execute(page, 'Preferences.update', { 'simpleBrowser.chromeTheme': 'inherit' })
    await execute(page, 'Layout.handleSettingsChanged')
    await expect(browser).not.toHaveClass(/SimpleBrowserLight/)
    await openTabMenu()
    await expect(menu).toHaveCSS('background-color', 'rgb(60, 60, 60)')
    await expect(menu).toHaveCSS('color', 'rgb(255, 255, 255)')
    await closeMenu()
  } finally {
    try {
      await app?.close()
    } finally {
      await rm(profile, { recursive: true, force: true })
    }
  }
})
