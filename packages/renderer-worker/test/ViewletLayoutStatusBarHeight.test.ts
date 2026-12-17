import { expect, test } from '@jest/globals'
import { readFile } from 'node:fs/promises'
import * as LayoutPoints from '../src/parts/ViewletLayout/LayoutPoints.ts'

const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')

const getCssStatusBarHeight = async (): Promise<number> => {
  const css = await readFile(new URL('../../../static/css/parts/ViewletStatusBar.css', import.meta.url), 'utf8')
  const match = /\.StatusBar\s*\{[^}]*?\bheight:\s*(\d+)px/.exec(css)
  if (!match) {
    throw new Error('status bar height not found in ViewletStatusBar.css')
  }
  return Number(match[1])
}

test('layout status bar height matches the rendered status bar height', async () => {
  const state = ViewletLayout.loadContent(ViewletLayout.create(1), {
    Layout: {
      bounds: {
        windowHeight: 800,
        windowWidth: 1200,
      },
    },
  })

  expect(state.statusBarHeight).toBe(await getCssStatusBarHeight())
})

test('side bar ends where the status bar starts', () => {
  const state = LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    panelVisible: false,
    sideBarMaxWidth: 9_999_999,
    sideBarMinWidth: 170,
    sideBarVisible: true,
    sideBarWidth: 240,
    statusBarHeight: 23,
    statusBarVisible: true,
    titleBarHeight: 20,
    titleBarVisible: true,
    windowHeight: 720,
    windowWidth: 1280,
  })

  expect(state.statusBarHeight).toBe(23)
  expect(state.statusBarTop).toBe(697)
  expect(state.sideBarTop + state.sideBarHeight).toBe(697)
})
