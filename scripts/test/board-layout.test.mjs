import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { testLayoutTransition } from '../../packages/build/src/parts/TestBoardWorkerIntegration/test-layout-transition.ts'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))

const executeCommand = async (page, label) => {
  await page.keyboard.press('F1')
  await page.locator('.QuickPick input').fill(`>${label}`)
  await page.locator('.QuickPickItem').filter({ hasText: label }).click()
}

// The layout is saved in the background when the page is hidden. Leaving the page does not wait for that.
const saveLayout = async (page) => {
  const rendererEntry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((entry) => entry.src)
  await page.evaluate(async (rendererEntry) => {
    const renderer = await import(rendererEntry)
    await renderer.executeCommand('SaveState.handleVisibilityChange', 'hidden')
  }, rendererEntry)
}

const withWorkbench = async (settings, run) => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-ai-settings-'))
  let server
  let browser
  let serverLog = ''
  try {
    const config = join(profile, 'config', 'lvce-oss')
    await mkdir(config, { recursive: true })
    await writeFile(join(config, 'settings.json'), JSON.stringify(settings))
    const workers = JSON.parse(await readFile(join(root, 'packages/renderer-worker/src/parts/Workers/Workers.json'), 'utf8'))
    await bundleBuiltinSettings({ toRoot: join(root, 'packages/renderer-worker/node_modules'), workers })
    server = spawn(
      process.execPath,
      ['packages/server/bin/server.js', ...(process.env.BOARD_EXTENSION_PATH ? [`--only-extension=${process.env.BOARD_EXTENSION_PATH}`] : [])],
      {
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
      },
    )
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
    await run(browser, url)
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      const exited = once(server, 'exit')
      server.kill()
      await exited
    }
    await rm(profile, { recursive: true, force: true })
  }
}

test('board layout loads independently and tracks navigation paths', { timeout: 180_000 }, async () => {
  const boardManifest = JSON.parse(await readFile(join(root, 'extensions/builtin.board-view/extension.json'), 'utf8'))
  const chatManifest = JSON.parse(await readFile(join(root, 'extensions/builtin.chat-view-2/extension.json'), 'utf8'))
  assert.equal(boardManifest.isolated, true)
  assert.equal(boardManifest.browser, 'dist/boardWorkerMain.js')
  // Each extension only contributes ids of its own.
  assert.ok(!JSON.stringify(boardManifest).includes('chat2.'))
  assert.doesNotMatch(JSON.stringify(chatManifest), /\bboards?\b|BoardLayout/i)
  await withWorkbench({ 'chat2.useMockBackend': true, 'chat2.experimentalFocusMode': true }, async (browser, url) => {
    for (const route of ['/board', '/board/', '/boards', '/boards/']) {
      const context = await browser.newContext()
      try {
        const page = await context.newPage()
        await page.addInitScript(() => {
          const titles = []
          globalThis.__boardTitles = titles
          const record = () => {
            if (document.title && titles.at(-1) !== document.title) titles.push(document.title)
          }
          new MutationObserver(record).observe(document, { characterData: true, childList: true, subtree: true })
        })
        await page.goto(new URL(route, url).href)
        // Cold starts on Windows and macOS runners can take longer than the default 5 seconds.
        await expect(page.locator('.BoardView')).toBeVisible({ timeout: 15_000 })
        // The workspace name must not replace the board title while the board starts.
        await expect(page).toHaveTitle('Boards')
        assert.ok(!(await page.evaluate(() => globalThis.__boardTitles)).includes('playground'), `${route} showed the workspace title`)
        await page.reload()
        await expect(page.locator('.BoardView')).toBeVisible({ timeout: 15_000 })
      } finally {
        await context.close()
      }
    }
    const directContext = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const directPage = await directContext.newPage()
    const boardRoute = new URL('/board', url)
    const directResponse = await directPage.goto(boardRoute.href, { waitUntil: 'domcontentloaded', timeout: 90_000 })
    assert.equal(directResponse?.status(), 200)
    await expect(directPage.locator('.BoardView')).toBeVisible({ timeout: 15_000 })
    await expect(directPage.locator('.BoardSetupTitle')).toHaveText('Connect a board')
    await directPage.reload({ waitUntil: 'domcontentloaded' })
    await expect(directPage.locator('.BoardView')).toBeVisible()
    assert.equal(new URL(directPage.url()).pathname, '/board')
    await directPage.keyboard.press('F1')
    await expect(directPage.locator('.QuickPick input')).toHaveValue('>')
    await directPage.keyboard.press('Escape')
    await expect(directPage.locator('.QuickPick')).toBeHidden()
    const historyPage = await directContext.newPage()
    await historyPage.goto(boardRoute.href, { waitUntil: 'domcontentloaded' })
    await expect(historyPage.locator('.BoardView')).toBeVisible()
    await executeCommand(historyPage, 'View: Open AI-Native Chat Layout')
    await expect.poll(() => new URL(historyPage.url()).pathname).toBe('/chat')
    await expect(historyPage.getByRole('heading', { name: 'What would you like to work on?' })).toBeVisible()
    await historyPage.goBack()
    await expect.poll(() => new URL(historyPage.url()).pathname).toBe('/board')
    await expect(historyPage.locator('.BoardView')).toBeVisible()
    await directContext.close()

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await context.newPage()
    await page.goto(`${url}/chat`, { waitUntil: 'domcontentloaded', timeout: 90_000 })
    await expect(page.locator('.ChatAiNativeLayout')).toBeVisible({ timeout: 15_000 })
    const composer = page.getByRole('textbox', { name: 'Message', exact: true })
    await composer.focus()
    await expect(composer).toBeFocused()
    const command = (label) => executeCommand(page, label)
    const expectPath = (path) => expect.poll(() => new URL(page.url()).pathname).toBe(path)
    const getChatGeometry = () =>
      page.locator('.ChatAiNativeLayout').evaluate((chat) => {
        const rect = chat.getBoundingClientRect()
        const detail = chat.querySelector('.ChatDetailView')?.getBoundingClientRect()
        const composer = chat.querySelector('.ChatComposerArea')?.getBoundingClientRect()
        return { chatWidth: rect.width, detailWidth: detail?.width ?? 0, composerWidth: composer?.width ?? 0 }
      })
    await command('View: Open Board Layout')
    await expectPath('/boards')
    await expect(page.locator('.BoardSetupTitle')).toHaveText('Connect a board')
    await page.goto(`${url}/chat`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.ChatAiNativeLayout')).toBeVisible()
    const directChatGeometry = await getChatGeometry()
    expect(directChatGeometry.chatWidth).toBeGreaterThan(1000)
    expect(directChatGeometry.detailWidth).toBeGreaterThan(700)
    expect(directChatGeometry.composerWidth).toBeGreaterThan(500)
    await expectPath('/chat')
    const activityBar = page.locator('.ActivityBarLayout')
    for (let index = 0; index < 2; index++) {
      await command('Layout: Toggle Activity Bar')
      await expect(activityBar).toBeHidden()
      await command('Layout: Toggle Activity Bar')
      await expect(activityBar).toBeVisible()
      await expect(activityBar.getByRole('button', { name: 'Settings', exact: true })).toBeVisible()
      await expect(activityBar.getByRole('tab')).toHaveCount(0)
      await expect(page.locator('.ChatAiNativeLayout')).toBeVisible()
      await expectPath('/chat')
    }
    await new Promise((resolve) => setTimeout(resolve, 750))
    await activityBar.dispatchEvent('wheel', { deltaY: -100, bubbles: true })
    await expect(page.locator('.BoardView')).toBeVisible()
    await expectPath('/boards')
    await new Promise((resolve) => setTimeout(resolve, 750))
    await activityBar.dispatchEvent('wheel', { deltaY: 100, bubbles: true })
    await expect(page.locator('.ChatAiNativeLayout')).toBeVisible()
    await expectPath('/chat')
    await expect.poll(getChatGeometry).toEqual(directChatGeometry)
    await page.setViewportSize({ width: 1024, height: 700 })
    await expect.poll(async () => (await getChatGeometry()).chatWidth).toBeGreaterThan(900)
    const resizedChatGeometry = await getChatGeometry()
    for (let index = 0; index < 2; index++) {
      await new Promise((resolve) => setTimeout(resolve, 750))
      await activityBar.dispatchEvent('wheel', { deltaY: -100, bubbles: true })
      await expect(page.locator('.BoardView')).toBeVisible()
      await expectPath('/boards')
      await expect.poll(async () => (await page.locator('.BoardView').boundingBox())?.width ?? 0).toBeGreaterThan(900)
      await new Promise((resolve) => setTimeout(resolve, 750))
      await activityBar.dispatchEvent('wheel', { deltaY: 100, bubbles: true })
      await expect(page.locator('.ChatAiNativeLayout')).toBeVisible()
      await expectPath('/chat')
      await expect.poll(getChatGeometry).toEqual(resizedChatGeometry)
    }
  })
})

test('activity bar Settings switches between IDE, Chat, and Board layouts', { timeout: 120_000 }, async () => {
  await withWorkbench({ 'chat2.useMockBackend': true, 'chat2.experimentalFocusMode': true }, async (browser, url) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await page.goto(url)
    const activityBar = page.locator('.ActivityBarLayout')
    const chat = page.locator('.ChatAiNativeLayout')
    const board = page.locator('.BoardView')
    const expectPath = (path) => expect.poll(() => new URL(page.url()).pathname).toBe(path)
    const selectLayout = async (label) => {
      await activityBar.getByRole('button', { name: 'Settings', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Layout', exact: true }).hover()
      await page.getByRole('menuitem', { name: label, exact: true }).click()
    }

    await expect(page.getByRole('tree', { name: 'Files Explorer' })).toBeVisible({ timeout: 15_000 })
    await selectLayout('Chat')
    await expectPath('/chat')
    await expect(chat).toBeVisible()
    await selectLayout('Board')
    await expectPath('/boards')
    await expect(board).toBeVisible()
    await selectLayout('IDE')
    await expectPath('/')
    await expect(activityBar.getByRole('tab', { name: 'Explorer' })).toBeVisible()
    await expect(board).toBeHidden()
    await expect(chat).toBeHidden()
  })
})

const boardWorker = 'builtin.board-view'
const chatWorker = 'builtin.chat-view-2'

// Workers can end again, so every start is recorded instead of only the current ones.
const recordExtensionWorkers = (page) => {
  const started = new Set()
  page.on('worker', (worker) => {
    const id = /\/extensions\/([^/]+)\//.exec(new URL(worker.url()).pathname)?.[1]
    if (id === boardWorker || id === chatWorker) started.add(id)
  })
  return started
}

test('Boards and Chat start independently of each other', { timeout: 180_000 }, async () => {
  await withWorkbench({ 'chat2.useMockBackend': true }, async (browser, url) => {
    const board = (page) => page.locator('.Workbench.AiNativeLayout .BoardView')
    const chat = (page) => page.locator('.ChatView').first()
    const explorer = (page) => page.getByRole('tree', { name: 'Files Explorer' })
    const open = async (page, path, view) => {
      await page.goto(`${url}${path}`)
      await expect(view(page)).toBeVisible({ timeout: 30_000 })
    }
    const selectLayout = async (page, label) => {
      await page.locator('.ActivityBarLayout').getByRole('button', { name: 'Settings', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Layout', exact: true }).hover()
      await page.getByRole('menuitem', { name: label, exact: true }).click()
    }
    const scenarios = {
      'direct /boards URL': [boardWorker, (page) => open(page, '/boards', board)],
      'direct /chat URL': [chatWorker, (page) => open(page, '/chat', chat)],
      'Boards command': [
        boardWorker,
        async (page) => {
          await open(page, '/', explorer)
          await executeCommand(page, 'View: Open Board Layout')
          await expect(board(page)).toBeVisible()
        },
      ],
      'Chat command': [
        chatWorker,
        async (page) => {
          await open(page, '/', explorer)
          await executeCommand(page, 'View: Open AI-Native Chat Layout')
          await expect(chat(page)).toBeVisible()
        },
      ],
      // Boards is custom-layout-only, so the activity bar has no item and starting the IDE does not start Boards.
      'Boards has no activity bar item': [
        '',
        async (page) => {
          await open(page, '/', explorer)
          await expect(page.locator('.ActivityBarLayout').getByRole('tab', { name: 'Boards', exact: true })).toHaveCount(0)
        },
      ],
      'Chat activity bar item': [
        chatWorker,
        async (page) => {
          await open(page, '/', explorer)
          await page.locator('.ActivityBarLayout').getByRole('tab', { name: 'Chat 2', exact: true }).click()
          await expect(chat(page)).toBeVisible()
        },
      ],
      'Boards layout menu, then IDE': [
        boardWorker,
        async (page) => {
          await open(page, '/', explorer)
          await selectLayout(page, 'Board')
          await expect(board(page)).toBeVisible()
          await selectLayout(page, 'IDE')
          await expect(page.locator('.BoardView')).toBeHidden()
        },
      ],
      'Boards, then the IDE command': [
        boardWorker,
        async (page) => {
          await open(page, '/boards', board)
          await executeCommand(page, 'View: Open IDE Layout')
          await expect(page.locator('.BoardView')).toBeHidden()
          await expect(page).toHaveURL(`${url}/`)
        },
      ],
      'Boards, then back to the IDE': [
        boardWorker,
        async (page) => {
          await open(page, '/', explorer)
          await executeCommand(page, 'View: Open Board Layout')
          await expect(board(page)).toBeVisible()
          await page.goBack()
          await expect(page.locator('.BoardView')).toBeHidden()
        },
      ],
      'restored Boards layout': [
        boardWorker,
        async (page) => {
          await open(page, '/', explorer)
          await executeCommand(page, 'View: Open Board Layout')
          await expect(board(page)).toBeVisible()
          await saveLayout(page)
          await open(page, '/', board)
        },
      ],
      'layout saved with the previous board view id': [
        boardWorker,
        async (page) => {
          await open(page, '/', explorer)
          await executeCommand(page, 'View: Open Board Layout')
          await expect(board(page)).toBeVisible()
          await saveLayout(page)
          await page.goto(`${url}/manifest.json`)
          await page.evaluate(() => {
            const layout = localStorage.getItem('Layout')
            if (!layout?.includes('boards.views.board')) throw new Error(`Expected a saved board layout, got ${layout}`)
            localStorage.setItem('Layout', layout.replaceAll('boards.views.board', 'chat2.views.board'))
          })
          await open(page, '/', board)
        },
      ],
    }
    const failures = []
    const run = async ([name, [expected, action]]) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
      try {
        const page = await context.newPage()
        const started = recordExtensionWorkers(page)
        await action(page)
        // Give a wrongly requested worker time to start.
        await page.waitForTimeout(1500)
        if ([...started].join() !== expected) failures.push(`${name}: expected ${expected}, started ${[...started].join() || 'none'}`)
      } catch (error) {
        failures.push(`${name}: ${error}`)
      } finally {
        await context.close()
      }
    }
    const pending = Object.entries(scenarios)
    // Two pages at a time keep small CI runners responsive.
    await Promise.all(
      Array.from({ length: 2 }, async () => {
        while (pending.length > 0) await run(pending.shift())
      }),
    )
    assert.deepEqual(failures, [])
  })
})

test('Boards and Chat work while the other extension is disabled', { timeout: 120_000 }, async () => {
  const check = async (disabled, path, view, otherLayout) => {
    await withWorkbench({ 'chat2.useMockBackend': true }, async (browser, url) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
      await page.goto(url)
      await expect(page.getByRole('tree', { name: 'Files Explorer' })).toBeVisible({ timeout: 30_000 })
      await page.evaluate(async (id) => {
        const renderer = await import(document.querySelector('script[src*="rendererProcessMain"]').src)
        await renderer.ready
        await renderer.executeCommand('ExtensionManagement.disable', id)
      }, disabled)
      const started = recordExtensionWorkers(page)
      await page.goto(`${url}${path}`)
      await expect(page.locator(view).first()).toBeVisible({ timeout: 30_000 })
      await page.locator('.ActivityBarLayout').getByRole('button', { name: 'Settings', exact: true }).click()
      await page.getByRole('menuitem', { name: 'Layout', exact: true }).hover()
      await expect(page.getByRole('menuitem', { name: otherLayout, exact: true })).toBeDisabled()
      assert.ok(!started.has(disabled))
    })
  }
  await Promise.all([check(chatWorker, '/boards', '.BoardView', 'Chat'), check(boardWorker, '/chat', '.ChatView', 'Board')])
})

test('Boards waits for Chat only when switching to Chat layout', { timeout: 120_000 }, async () => {
  await withWorkbench({ 'chat2.backendUrl': 'https://layout-transition.test', 'chat2.useMockBackend': false }, async (browser, url) => {
    await testLayoutTransition(browser, `${url}/`)
  })
})

test('command palette follows the active IDE, Chat, and Board layouts', { timeout: 120_000 }, async () => {
  await withWorkbench({ 'chat2.useMockBackend': true, 'chat2.experimentalFocusMode': true }, async (browser, url) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    const explorerTab = page.locator('.ActivityBarLayout').getByRole('tab', { name: 'Explorer' })
    const explorer = page.getByRole('tree', { name: 'Files Explorer' })
    await expect(explorer).toBeVisible({ timeout: 15_000 })
    await explorer.focus()
    const search = page.locator('.QuickPick input')
    const pick = (label) => page.locator('.QuickPick').getByText(label, { exact: true })
    const expectCommand = async (label) => {
      await search.fill(`>${label}`)
      await expect(pick(label)).toBeVisible()
    }
    const expectHiddenCommand = async (label) => {
      await search.fill(`>${label}`)
      await expect(page.locator('.QuickPick').getByRole('listbox')).toHaveText('No Results')
      await expect(pick(label)).toHaveCount(0)
    }
    const closeEditor = 'Main: Close Editor'
    const changeLanguage = 'Change Language Mode'
    const chatCommand = 'Chat 2: New Chat'
    const globalCommand = 'Preferences: Color Theme'

    await page.keyboard.press('F1')
    await expectCommand(closeEditor)
    await expectCommand(changeLanguage)
    await expectCommand(globalCommand)
    await expectCommand('View: Open Board Layout')
    await pick('View: Open Board Layout').click()
    await expect(page.locator('.Workbench.AiNativeLayout .BoardView')).toBeVisible()

    await page.keyboard.press('F1')
    await expectHiddenCommand(closeEditor)
    await expectCommand(globalCommand)
    await expectHiddenCommand('Main: Close all Editors')
    await expectCommand(globalCommand)
    await expectHiddenCommand(chatCommand)
    await search.fill('>open ide')
    await expect(pick('View: Open IDE Layout')).toHaveCount(1)
    await expectCommand('View: Open AI-Native Chat Layout')
    await pick('View: Open AI-Native Chat Layout').click()
    await expect(page.locator('.Workbench.AiNativeLayout .ChatAiNativeLayout')).toBeVisible()

    await page.keyboard.press('F1')
    await expectHiddenCommand(changeLanguage)
    await expectCommand(chatCommand)
    await expectCommand('View: Open IDE Layout')
    await pick('View: Open IDE Layout').click()
    await expect.poll(() => new URL(page.url()).pathname).toBe('/')
    await expect(explorerTab).toBeVisible()
    // The url and the activity bar change before the layout does. The command palette reads the layout when it opens.
    await expect(page.locator('.Workbench.AiNativeLayout')).toHaveCount(0)
    await page.keyboard.press('F1')
    await expectCommand(closeEditor)
  })
})
