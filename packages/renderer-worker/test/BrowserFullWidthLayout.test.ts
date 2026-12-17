import { expect, test } from '@jest/globals'
import { getLayoutVirtualDom } from '../src/parts/GetLayoutVirtualDom/GetLayoutVirtualDom.ts'
import * as LayoutPoints from '../src/parts/ViewletLayout/LayoutPoints.ts'
import * as Layout from '../src/parts/ViewletLayout/ViewletLayout.ts'

const createState = () =>
  LayoutPoints.getPoints({
    ...Layout.create(1),
    mainVisible: true,
    panelHeight: 180,
    panelVisible: true,
    previewId: 3,
    previewVisible: true,
    previewWidth: 420,
    statusBarVisible: true,
    titleBarHeight: 35,
    titleBarId: 2,
    titleBarVisible: true,
    windowHeight: 800,
    windowWidth: 1200,
  })

test('full width mounts only title bar and existing browser reference', () => {
  const state = createState()
  const fullWidth = LayoutPoints.getPoints({
    ...state,
    browserFullWidth: {
      addressFocused: false,
      browserBounds: { height: 765, width: 420, x: 780, y: 35 },
      browserUid: 3,
      hiddenBrowserUids: [],
      ideFocusUid: 10,
      layout: { mainVisible: true, panelVisible: true, previewVisible: true, previewWidth: 420, statusBarVisible: true },
    },
  })
  expect(fullWidth).toEqual(expect.objectContaining({ mainVisible: false, panelVisible: false, previewVisible: false, statusBarVisible: false }))
  const dom = getLayoutVirtualDom(fullWidth)
  expect(dom).toHaveLength(3)
  expect(dom[0].className).toContain('BrowserFullWidth')
  expect(dom[0].className).not.toContain('BrowserFullWidthHideTitleBar')
  expect(fullWidth.titleBarHeight).toBe(state.titleBarHeight)
  expect(dom.slice(1).map((node) => node.uid)).toEqual([2, 3])
  expect(Layout.saveState(fullWidth)).toEqual(Layout.saveState(state))
})

test('full width can reclaim the title bar height without changing the saved layout', () => {
  const state = createState()
  const fullWidth = LayoutPoints.getPoints({
    ...state,
    browserFullWidth: {
      addressFocused: false,
      browserBounds: { height: 765, width: 420, x: 780, y: 35 },
      browserUid: 3,
      hiddenBrowserUids: [],
      hideTitleBar: true,
      ideFocusUid: 10,
      layout: {
        mainVisible: true,
        panelVisible: true,
        previewVisible: true,
        previewWidth: 420,
        statusBarVisible: true,
        titleBarHeight: state.titleBarHeight,
        titleBarVisible: true,
      },
    },
  })
  expect(fullWidth).toEqual(expect.objectContaining({ titleBarHeight: 0, titleBarVisible: true }))
  expect(getLayoutVirtualDom(fullWidth)[0].className).toContain('BrowserFullWidthHideTitleBar')
  expect(
    getLayoutVirtualDom(fullWidth)
      .slice(1)
      .map((node) => node.uid),
  ).toEqual([2, 3])
  expect(Layout.saveState(fullWidth)).toEqual(Layout.saveState(state))
})

test('normal layout does not acquire a full width browser reference', () => {
  const state = createState()
  expect(getLayoutVirtualDom(state)[0].className).not.toContain('BrowserFullWidth')
})
