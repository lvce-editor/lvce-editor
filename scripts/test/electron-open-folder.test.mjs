import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { _electron, expect } from '@playwright/test'
import electronPath from 'electron'

test('File → Open Folder reports a missing selected folder in Electron', { timeout: 90_000 }, async () => {
  const root = resolve('.')
  const profile = await mkdtemp(join(tmpdir(), 'lvce-open-folder-'))
  const env = {
    ...process.env,
    DEV: '1',
    LVCE_ARGV_CONFIG_LOADED: '1',
    LVCE_ROOT: root,
    LVCE_SHARED_PROCESS_PATH: join(root, 'packages/shared-process/src/sharedProcessMain.ts'),
  }
  delete env.ELECTRON_RUN_AS_NODE
  for (const key of ['CONFIG', 'DATA', 'CACHE', 'STATE']) env[`XDG_${key}_HOME`] = join(profile, key.toLowerCase())

  let app
  try {
    const userData = join(profile, 'chromium')
    app = await _electron.launch({
      executablePath: electronPath,
      args: ['--no-sandbox', '--password-store=basic', `--user-data-dir=${userData}`, 'packages/main-process', '--layout=ide'],
      env,
      timeout: 45_000,
    })
    const [configHome, actualUserData] = await app.evaluate(({ app }) => [process.env.XDG_CONFIG_HOME, app.getPath('userData')])
    assert.equal(configHome, env.XDG_CONFIG_HOME)
    const relativeUserData = relative(profile, actualUserData)
    assert.ok(relativeUserData && !relativeUserData.startsWith('..') && !isAbsolute(relativeUserData))
    // Stub the native picker and capture the message passed to Electron.
    await app.evaluate(
      ({ dialog }, missingFolder) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [missingFolder] })
        dialog.showMessageBox = async (...args) => {
          const { message, title, type } = args.at(-1)
          globalThis.openFolderError = { message, title, type }
          return { response: 0, checkboxChecked: false }
        }
      },
      join(profile, 'missing-folder'),
    )
    const page = await app.firstWindow()
    const file = page.locator('.TitleBarMenuBar').getByText('File', { exact: true })
    await expect(file).toBeVisible({ timeout: 30_000 })
    await file.click()
    await page.getByRole('menuitem', { name: 'Open Folder', exact: true }).click()
    await expect
      .poll(() => app.evaluate(() => globalThis.openFolderError), { timeout: 10_000 })
      .toEqual({
        message: `Workspace folder does not exist: '${join(profile, 'missing-folder')}'`,
        title: 'Failed to Open Folder',
        type: 'error',
      })
  } finally {
    try {
      await app?.close()
    } finally {
      await rm(profile, { recursive: true, force: true })
    }
  }
})
