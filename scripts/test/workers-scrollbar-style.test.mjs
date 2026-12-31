import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { chromium } from 'playwright'

// The global `*` rule sets scrollbar-color from an undefined variable, so the Workers table
// falls back to the default white scroll bar unless its own standard scroll bar properties apply.
test('Workers table uses the thin, theme-colored scroll bar instead of the default one', async () => {
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 240 } })
    await page.setContent(`
      <style>
        * { box-sizing: border-box; scrollbar-width: thin; scrollbar-color: var(--vscode-scrollbarSlider-background) transparent }
        html, body { margin: 0; height: 100%; font-family: sans-serif }
        :root { --MainBackground: #212425; --EditorScrollBarBackground: #6b7b7b }
        body { background: var(--MainBackground) }
      </style>
      <div class="WorkersView"><div class="WorkersViewTableContainer"><table class="WorkersViewTable"></table></div></div>`)
    await page.addStyleTag({ content: await readFile(new URL('../../static/css/parts/ViewletWorkers.css', import.meta.url), 'utf8') })
    await page.locator('table').evaluate((table) => {
      for (let index = 0; index < 60; index++) {
        const row = document.createElement('tr')
        row.className = 'WorkersViewWorkerRow'
        row.innerHTML = `<td class="WorkersViewWorkerCell">Worker ${index}</td>`
        table.append(row)
      }
    })
    const container = page.locator('.WorkersViewTableContainer')
    assert.equal(await container.evaluate((element) => element.scrollHeight > element.clientHeight), true)
    const style = await container.evaluate((element) => {
      const computed = getComputedStyle(element)
      return { scrollbarWidth: computed.scrollbarWidth, scrollbarColor: computed.scrollbarColor }
    })
    assert.equal(style.scrollbarWidth, 'thin')
    // The thumb must resolve to a visible color and the track to a transparent background
    // (computed style reports transparent as rgba(0, 0, 0, 0)).
    assert.match(style.scrollbarColor, /^rgba?\(.+\) rgba\(0, 0, 0, 0\)$/)
  } finally {
    await browser.close()
  }
})
