import { expect, test } from '@jest/globals'
import { readFile } from 'node:fs/promises'

const WorkbenchWebViewIframeRule = /\.Workbench\s*>\s*\.WebViewIframe\s*\{([^}]*)\}/
const AbsolutePosition = /\bposition:\s*absolute\b/
const ZeroWidth = /\bwidth:\s*0\b/
const ZeroHeight = /\bheight:\s*0\b/

// The webview iframe is appended to .Workbench (a column flex container) before it is moved into
// its editor tab. The always-loaded layout css must take it out of flow while it is there, otherwise
// it takes half of the height from .ContentArea during the frame load.
test('webview iframe appended to the workbench is out of the column flex layout', async () => {
  const css = await readFile(new URL('../../../static/css/parts/ViewletLayout.css', import.meta.url), 'utf8')
  const match = WorkbenchWebViewIframeRule.exec(css)
  expect(match).not.toBeNull()
  const rule = match?.[1] ?? ''
  expect(rule).toMatch(AbsolutePosition)
  expect(rule).toMatch(ZeroWidth)
  expect(rule).toMatch(ZeroHeight)
})
