import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))

const git = (cwd, ...args) => {
  execFileSync('git', args, { cwd, stdio: 'ignore' })
}

const createWorkspace = async (profile) => {
  const workspace = join(profile, 'workspace')
  await mkdir(join(workspace, '.github', 'workflows'), { recursive: true })
  await mkdir(join(workspace, 'src'), { recursive: true })
  await writeFile(join(workspace, '.github', 'workflows', 'ci.yml'), 'name: ci\n')
  await writeFile(join(workspace, '.github', 'workflows', 'pr.yml'), 'name: pr\n')
  await writeFile(join(workspace, 'src', 'index.js'), 'export {}\n')
  git(workspace, 'init', '-q', '-b', 'main')
  git(workspace, 'add', '.')
  git(workspace, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'initial')
  return workspace
}

const startServer = async (profile, workspace) => {
  const workers = JSON.parse(await readFile(join(root, 'packages/renderer-worker/src/parts/Workers/Workers.json'), 'utf8'))
  await bundleBuiltinSettings({ toRoot: join(root, 'packages/renderer-worker/node_modules'), workers })
  const server = spawn(process.execPath, ['packages/server/bin/server.js', workspace], {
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
  return { server, url }
}

const stopServer = async (server) => {
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit')
    server.kill()
    await exited
  }
}

const openWorkbench = async (browser, url, workspace) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await page.goto(`${url}/#workspace=${encodeURIComponent(pathToFileURL(workspace).href)}`)
  await expect(page.locator('.Main')).toBeVisible({ timeout: 20_000 })
  const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
  const executeCommand = (id, ...args) =>
    page.evaluate(
      async ({ rendererEntry, id, args }) => {
        const renderer = await import(rendererEntry)
        return renderer.executeCommand(id, ...args)
      },
      { rendererEntry, id, args },
    )
  return { page, executeCommand }
}

const withWorkbench = async (prefix, settings, fn) => {
  const profile = await mkdtemp(join(tmpdir(), prefix))
  let server
  let browser
  try {
    const workspace = await createWorkspace(profile)
    await mkdir(join(profile, 'config', 'lvce-oss'), { recursive: true })
    await writeFile(join(profile, 'config', 'lvce-oss', 'settings.json'), JSON.stringify(settings))
    const started = await startServer(profile, workspace)
    server = started.server
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN })
    const workbench = await openWorkbench(browser, started.url, workspace)
    await fn({ ...workbench, workspace })
  } finally {
    await browser?.close()
    await stopServer(server)
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

const getExplorerItem = (page, name) => {
  return page.locator('.Explorer .TreeItem').filter({ has: page.getByText(name, { exact: true }) })
}

const getSourceControlBadge = (page) => {
  return page.locator('.ActivityBarItem[title^="Source Control"] .ActivityBarItemBadge')
}

// The watcher starts in the background and misses changes until its initial scan
// has finished, which can take several seconds on Windows runners. Create probe
// files until one of them shows up through a watcher event.
const waitForWatcher = async (page, workspace) => {
  const probes = []
  try {
    for (let i = 0; i < 30; i++) {
      const name = `watcher-probe-${i}.txt`
      const probe = join(workspace, '.github', name)
      probes.push(probe)
      await writeFile(probe, '')
      try {
        await expect(getExplorerItem(page, name)).toBeVisible({ timeout: 1000 })
        return
      } catch {
        // The watcher is not ready yet.
      }
    }
    throw new Error('Workspace file watcher did not report any probe file')
  } finally {
    await Promise.all(probes.map((probe) => rm(probe, { force: true })))
    await expect(page.locator('.Explorer .TreeItem').filter({ hasText: /^watcher-probe-/ })).toHaveCount(0, { timeout: 10_000 })
  }
}

const expandGitHubFolder = async (page) => {
  const github = getExplorerItem(page, '.github')
  await expect(github).toBeVisible({ timeout: 30_000 })
  await github.click()
  await expect(getExplorerItem(page, 'workflows')).toBeVisible({ timeout: 10_000 })
}

const assertRenameIsReflected = async (page, workspace) => {
  const workflows = join(workspace, '.github', 'workflows')
  const workflows2 = join(workspace, '.github', 'workflows2')
  await expect(getSourceControlBadge(page)).toHaveCount(0)

  // Rename outside of the editor, like `mv` in a terminal.
  await rename(workflows, workflows2)
  await expect(getExplorerItem(page, 'workflows2')).toBeVisible({ timeout: 10_000 })
  await expect(getExplorerItem(page, 'workflows')).toHaveCount(0)
  // Two deleted files plus the untracked folder.
  await expect(getSourceControlBadge(page)).not.toHaveCount(0, { timeout: 10_000 })

  await rename(workflows2, workflows)
  await expect(getExplorerItem(page, 'workflows')).toBeVisible({ timeout: 10_000 })
  await expect(getExplorerItem(page, 'workflows2')).toHaveCount(0)
  await expect(getSourceControlBadge(page)).toHaveCount(0, { timeout: 10_000 })
}

test('an external folder rename updates the explorer and the source control badge', { timeout: 180_000 }, async () => {
  await withWorkbench('lvce-watcher-rename-', { 'files.workspaceWatcher.enabled': true }, async ({ page, workspace }) => {
    await expandGitHubFolder(page)
    await waitForWatcher(page, workspace)
    await assertRenameIsReflected(page, workspace)
  })
})

test('enabling the workspace file watcher at runtime picks up external folder renames', { timeout: 180_000 }, async () => {
  await withWorkbench('lvce-watcher-enable-', {}, async ({ page, workspace, executeCommand }) => {
    await expandGitHubFolder(page)
    // Created while the watcher is disabled: enabling it refreshes the explorer once it is ready.
    const marker = join(workspace, '.github', 'marker.txt')
    await writeFile(marker, '')
    await executeCommand('Preferences.update', { 'files.workspaceWatcher.enabled': true })
    await expect(getExplorerItem(page, 'marker.txt')).toBeVisible({ timeout: 10_000 })
    await rm(marker)
    await expect(getExplorerItem(page, 'marker.txt')).toHaveCount(0, { timeout: 10_000 })
    await assertRenameIsReflected(page, workspace)
  })
})
