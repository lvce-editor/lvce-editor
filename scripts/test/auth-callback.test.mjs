import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { bundleBuiltinSettings } from '../../packages/build/src/parts/BundleBuiltinSettings/BundleBuiltinSettings.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))
const backendUrl = 'https://lvce-editor.dev'

const startServer = async (profile) => {
  const workspace = join(profile, 'workspace')
  await mkdir(workspace)
  const server = spawn(process.execPath, ['packages/server/bin/server.js', workspace], {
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
  let log = ''
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server readiness timed out: ${log}`)), 30_000)
    const receive = (chunk) => {
      log += chunk
      const url = log.match(/listening on (http:\/\/localhost:\d+)/)?.[1]
      if (url) {
        clearTimeout(timer)
        resolve(url)
      }
    }
    server.stdout.on('data', receive)
    server.stderr.on('data', receive)
    server.once('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`Server exited ${code}: ${log}`))
    })
  })
  return { server, url }
}

// The provider sends the browser straight back to the app, with the response chosen by the test.
const createContext = async (browser, getResponse) => {
  const context = await browser.newContext()
  const requests = []
  await context.route(`${backendUrl}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = { 'Access-Control-Allow-Headers': '*, Authorization', 'Access-Control-Allow-Origin': '*' }
    requests.push(url.pathname)
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ headers, status: 204 })
      return
    }
    if (request.isNavigationRequest()) {
      const callbackUrl = new URL(url.searchParams.get('redirect_uri'))
      const response = getResponse(url.searchParams.get('state'))
      for (const [key, value] of Object.entries(response)) {
        callbackUrl.searchParams.set(key, value)
      }
      await route.fulfill({
        body: `<script>location.replace(${JSON.stringify(callbackUrl.href)})</script>`,
        contentType: 'text/html',
      })
      return
    }
    if (url.pathname === '/account/me') {
      await route.fulfill({ headers, json: { displayName: 'Test User', id: 'user-1' } })
      return
    }
    if (url.pathname.endsWith('/token')) {
      await route.fulfill({
        headers,
        json: { access_token: 'access-1', expires_in: 3600, refresh_token: 'refresh-1', token_type: 'bearer' },
      })
      return
    }
    await route.fulfill({ headers, json: {}, status: 404 })
  })
  // Records everything that is rendered on the callback page, which only exists for a moment after a successful login.
  await context.addInitScript(() => {
    if (!location.pathname.startsWith('/auth/callback')) {
      return
    }
    localStorage.setItem('callbackVisits', String(Number(localStorage.getItem('callbackVisits')) + 1))
    new MutationObserver(() => {
      if (document.querySelector('.Workbench')) {
        localStorage.setItem('callbackWorkbench', 'true')
      }
    }).observe(document, { childList: true, subtree: true })
  })
  return { context, requests }
}

const executeCommand = async (page, ...args) => {
  const entry = await page.locator('script[type="module"][src*="rendererProcessMain"]').evaluate((element) => element.src)
  await page.evaluate(
    async ({ args, entry }) => {
      const renderer = await import(entry)
      await renderer.executeCommand(...args)
    },
    { args, entry },
  )
}

const getCallbackState = (page) =>
  page.evaluate(() => ({ visits: Number(localStorage.getItem('callbackVisits')), workbench: localStorage.getItem('callbackWorkbench') }))

const signIn = async (page, url) => {
  await page.goto(`${url}/?keep=yes`)
  await expect(page.locator('.Main')).toBeVisible({ timeout: 20_000 })
  const callback = page.waitForURL(/\/auth\/callback/, { waitUntil: 'commit' })
  // The page navigates away while the command runs.
  executeCommand(page, 'Layout.signIn').catch(() => {})
  await callback
}

const countTokenRequests = (requests) => requests.filter((path) => path.endsWith('/token')).length

test('the auth callback page signs in or shows an error without opening the workbench', { timeout: 120_000 }, async () => {
  const profile = await mkdtemp(join(tmpdir(), 'lvce-auth-callback-'))
  let server
  let browser
  try {
    const workers = JSON.parse(await readFile(join(root, 'packages/renderer-worker/src/parts/Workers/Workers.json'), 'utf8'))
    await bundleBuiltinSettings({ toRoot: join(root, 'packages/renderer-worker/node_modules'), workers })
    const started = await startServer(profile)
    server = started.server
    const { url } = started
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN })

    const success = await createContext(browser, (state) => ({ code: 'code-1', state }))
    const successPage = await success.context.newPage()
    await signIn(successPage, url)
    await successPage.waitForURL(`${url}/?keep=yes`)
    await expect(successPage.locator('.Main')).toBeVisible({ timeout: 20_000 })
    assert.deepEqual(await getCallbackState(successPage), { visits: 1, workbench: null })
    assert.equal(countTokenRequests(success.requests), 1)

    // Opening the used callback url again returns to the app instead of using the code twice.
    await successPage.goto(`${url}/auth/callback?code=code-1&state=used`)
    await successPage.waitForURL(`${url}/`)
    assert.equal(countTokenRequests(success.requests), 1)
    await success.context.close()

    const failure = await createContext(browser, (state) => ({ error: 'access_denied', error_description: 'Login denied.', state }))
    const failurePage = await failure.context.newPage()
    await signIn(failurePage, url)
    await expect(failurePage.getByRole('alert')).toHaveText('Login denied.', { timeout: 20_000 })
    const link = failurePage.getByRole('link', { name: 'Back to the editor' })
    await expect(link).toHaveAttribute('href', `${url}/?keep=yes`)
    assert.deepEqual(await getCallbackState(failurePage), { visits: 1, workbench: null })
    assert.equal(countTokenRequests(failure.requests), 0)
    if (process.env.AUTH_CALLBACK_SCREENSHOT) {
      await failurePage.screenshot({ path: process.env.AUTH_CALLBACK_SCREENSHOT })
    }
    await link.click()
    await failurePage.waitForURL(`${url}/?keep=yes`)
    await expect(failurePage.locator('.Main')).toBeVisible({ timeout: 20_000 })
    await failure.context.close()
  } finally {
    await browser?.close()
    if (server && server.exitCode === null) {
      const exited = once(server, 'exit')
      server.kill()
      await exited
    }
    await rm(profile, { force: true, maxRetries: 3, recursive: true })
  }
})
