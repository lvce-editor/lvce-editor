import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { chromium } from 'playwright'

test('installed extension settings stay clear of the scrollbar', async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN })
  try {
    const page = await browser.newPage()
    await page.setContent(`
      <style>
        /* Layout supplied by the extension search worker. */
        .Extensions { height: 72px }
        .ExtensionListItem { box-sizing: border-box }
        .ExtensionListItemFooter { justify-content: flex-end; padding-right: 2px }
        .ExtensionListItemAuthorName { flex: 1 }
        .ExtensionActions { display: flex }
      </style>
      <div class="Extensions">
        <div class="List">
          <div class="ListItems">
            <div class="ExtensionListItem">
              <div class="ExtensionListItemDetail">
                <div class="ExtensionListItemFooter">
                  <div class="ExtensionListItemAuthorName">A long extension publisher name</div>
                  <div class="ExtensionActions">
                    <button class="ExtensionListItemActionManage" aria-label="Extension settings"></button>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="ScrollBar ScrollBarSmall"></div>
        </div>
      </div>`)
    for (const file of ['ViewletExtensions.css', 'ViewletList.css', 'ScrollBar.css']) {
      const content = await readFile(new URL(`../../static/css/parts/${file}`, import.meta.url), 'utf8')
      await page.addStyleTag({ content })
    }
    const settings = page.getByRole('button', { name: 'Extension settings' })
    const scrollbar = page.locator('.ScrollBar')
    for (const width of [180, 580]) {
      await page.locator('.Extensions').evaluate((element, width) => {
        element.style.width = `${width}px`
      }, width)
      const cog = await settings.boundingBox()
      const track = await scrollbar.boundingBox()
      assert.ok(cog && track)
      assert.equal(cog.width, 16)
      assert.ok(track.x - (cog.x + cog.width) >= 4, `Settings button needs 4px clearance at sidebar width ${width}`)
      await settings.click({ trial: true })
    }
  } finally {
    await browser.close()
  }
})
