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

  // The served page already contains the worker preloads for its layout; no startup script adjusts them.
  const expectPreloadWorkers = async (page, { included, excluded }) => {
    const { preloadWorkers, scripts } = await page.evaluate(() => ({
      preloadWorkers: JSON.parse(document.getElementById('Config').textContent).preloadWorkers,
      scripts: [...document.scripts].map((script) => script.src).filter(Boolean),
    }))
    for (const worker of included) assert.ok(preloadWorkers.includes(worker), `${worker} missing from ${preloadWorkers}`)
    for (const worker of excluded) assert.ok(!preloadWorkers.includes(worker), `${worker} unexpectedly preloaded`)
    assert.deepEqual(
      scripts.filter((src) => src.includes('startupWorkerPreloads')),
      [],
    )
  }

  try {
    await mkdir(config, { recursive: true })
    await mkdir(workspace)
    await writeFile(join(workspace, 'example.js'), 'export const answer = 42\n')
    await writeFile(
      join(config, 'settings.json'),
      JSON.stringify({
        'chat2.useMockBackend': true,
        'sessionReplay.enabled': false,
        // The Fira Code files are copied when packaging Electron.
        'editor.fontFamily': 'monospace',
      }),
    )
    await launch(['--layout', 'chat'], async (page) => {
      assert.equal(new URL(page.url()).pathname, '/chat.html')
      await expectPreloadWorkers(page, {
        included: ['rendererWorker', 'mainAreaWorker'],
        excluded: ['editorWorker', 'syntaxHighlightingWorker', 'statusBarWorker'],
      })
      await expect(page.locator('.ChatAiNativeLayout')).toBeVisible({ timeout: 45_000 })
      await expect(page.locator('.Main')).toBeHidden()
    })
    await launch(['--layout=board'], async (page) => {
      assert.equal(new URL(page.url()).pathname, '/board.html')
      await expectPreloadWorkers(page, {
        included: ['rendererWorker'],
        excluded: ['editorWorker', 'syntaxHighlightingWorker', 'statusBarWorker', 'mainAreaWorker'],
      })
      await expect(page.locator('.BoardSetupTitle')).toHaveText('Connect a board', { timeout: 45_000 })
      const timeOrigin = await page.evaluate(() => performance.timeOrigin)
      const execute = (command, ...args) =>
        page.evaluate(
          async ({ command, args }) => {
            const script = document.querySelector('script[src*="rendererProcessMain"]')
            const renderer = await import(script.src)
            await renderer.ready
            return renderer.executeCommand(command, ...args)
          },
          { command, args },
        )
      await execute('Layout.leaveBoardLayout')
      assert.equal(new URL(page.url()).pathname, '/')
      assert.equal(new URL(page.url()).searchParams.get('layout'), null)
      const explorer = page.getByRole('tree', { name: 'Files Explorer' })
      await expect(explorer).toBeVisible()
      await execute('Main.openUri', pathToFileURL(join(workspace, 'example.js')).href)
      await expect(page.locator('.EditorInput textarea')).toBeVisible()
      await expect.poll(() => page.workers().some((worker) => worker.url().endsWith('/syntaxHighlightingWorkerMain.js'))).toBe(true)
      assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin)
    })
    await launch(['--layout=chat', '--layout=ide'], async (page) => {
      await expectPreloadWorkers(page, {
        included: ['rendererWorker', 'editorWorker', 'syntaxHighlightingWorker', 'mainAreaWorker', 'statusBarWorker'],
        excluded: [],
      })
      await expect(page.getByRole('tree', { name: 'Files Explorer' })).toBeVisible({ timeout: 45_000 })
      await expect(page.locator('.Main')).toBeVisible()
      await expect(page.locator('.ChatAiNativeLayout')).toBeHidden()
    })
  } finally {
    await rm(profile, { recursive: true, force: true })
  }
})
