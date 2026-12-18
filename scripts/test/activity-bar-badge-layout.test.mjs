import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { chromium } from 'playwright'

// VS Code's activity bar badge (activityaction.css .badge-content) is a 16px tall pill
// positioned at top 24px / right 8px inside the 48px activity bar item, with 8px minimum
// width and 0 4px horizontal padding.

const getBadgeGeometry = async (page, selector) => {
  return page.locator(selector).evaluate((badge) => {
    const item = badge.closest('.ActivityBarItem')
    const itemRect = item.getBoundingClientRect()
    const badgeRect = badge.getBoundingClientRect()
    const style = getComputedStyle(badge)
    return {
      top: badgeRect.top - itemRect.top,
      right: itemRect.right - badgeRect.right,
      width: badgeRect.width,
      height: badgeRect.height,
      borderRadius: style.borderRadius,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      paddingLeft: style.paddingLeft,
      paddingRight: style.paddingRight,
    }
  })
}

test('activity bar count badge matches the VS Code badge geometry', async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN })
  try {
    const page = await browser.newPage()
    await page.setContent(`
      <div class="ActivityBar" style="width: 48px; height: 200px">
        <div class="ActivityBarItem" id="single">
          <div class="ActivityBarItemBadge">4</div>
        </div>
        <div class="ActivityBarItem" id="multi" style="margin-top: 60px">
          <div class="ActivityBarItemBadge">128</div>
        </div>
        <div class="ActivityBarItem" id="icon" style="margin-top: 60px">
          <div class="ActivityBarItemBadge"><div class="BadgeContent"><div class="MaskIcon"></div></div></div>
        </div>
      </div>`)
    await page.addStyleTag({
      content: await readFile(new URL('../../static/css/parts/ActivityBarItem.css', import.meta.url), 'utf8'),
    })

    const single = await getBadgeGeometry(page, '#single .ActivityBarItemBadge')
    assert.equal(single.height, 16)
    assert.equal(single.top, 24)
    assert.equal(single.right, 8)
    // min-width 8px content plus 4px padding on each side, as in VS Code
    assert.equal(single.width, 16)
    assert.equal(single.borderRadius, '20px')
    assert.equal(single.fontSize, '9px')
    assert.equal(single.fontWeight, '600')
    assert.equal(single.paddingLeft, '4px')
    assert.equal(single.paddingRight, '4px')

    const multi = await getBadgeGeometry(page, '#multi .ActivityBarItemBadge')
    assert.equal(multi.height, 16)
    assert.ok(multi.width > single.width, `multi-digit badge (${multi.width}px) must be wider than single digit (${single.width}px)`)

    const icon = await getBadgeGeometry(page, '#icon .ActivityBarItemBadge')
    assert.equal(icon.height, 16)
    assert.equal(icon.top, 24)
    assert.equal(icon.right, 8)
  } finally {
    await browser.close()
  }
})
