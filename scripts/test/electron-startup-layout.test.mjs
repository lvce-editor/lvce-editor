import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { _electron, expect } from '@playwright/test'
import electronPath from 'electron'

const root = fileURLToPath(new URL('../../', import.meta.url))

test('Electron starts in the layout selected on the command line', { timeout: 180_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-startup-layout-'))
  const env = {
    ...process.env,
    DEV: '1',
    // Like the packaged launcher, pass all arguments before Electron starts.
    LVCE_ARGV_CONFIG_LOADED: '1',
    LVCE_ROOT: root,
    LVCE_SHARED_PROCESS_PATH: join(root, 'packages/shared-process/src/sharedProcessMain.ts'),
  }
  delete env.ELECTRON_RUN_AS_NODE
  for (const key of ['CONFIG', 'DATA', 'CACHE', 'STATE']) env[`XDG_${key}_HOME`] = join(profile, key.toLowerCase())

  const config = join(env.XDG_CONFIG_HOME, 'lvce-oss')
  const workspace = join(profile, 'project')
  const launch = async (layoutArgs, checkLayout) => {
    const app = await _electron.launch({
      executablePath: electronPath,
      args: [
        '--no-sandbox',
        '--password-store=basic',
        `--user-data-dir=${join(profile, 'chromium')}`,
        'packages/main-process',
        ...layoutArgs,
        workspace,
      ],
      cwd: root,
      env,
      timeout: 45_000,
    })
    try {
      assert.equal(await app.evaluate(() => process.env.XDG_CONFIG_HOME), env.XDG_CONFIG_HOME)
      const page = await app.firstWindow()
      assert.equal(new URL(page.url()).searchParams.get('workspace'), pathToFileURL(workspace).href)
      await checkLayout(page)
    } finally {
      await app.close()
    }
  }

  try {
    await mkdir(config, { recursive: true })
    await mkdir(workspace)
    await writeFile(join(config, 'settings.json'), JSON.stringify({ 'chat2.useMockBackend': true, 'sessionReplay.enabled': false }))
    await launch(['--layout', 'chat'], async (page) => {
      await expect(page.locator('.ChatAiNativeLayout')).toBeVisible({ timeout: 45_000 })
      await expect(page.locator('.Main')).toBeHidden()
    })
    await launch(['--layout=chat', '--layout=ide'], async (page) => {
      await expect(page.getByRole('tree', { name: 'Files Explorer' })).toBeVisible({ timeout: 45_000 })
      await expect(page.locator('.Main')).toBeVisible()
      await expect(page.locator('.ChatAiNativeLayout')).toBeHidden()
    })
  } finally {
    await rm(profile, { recursive: true, force: true })
  }
})
