import { afterEach, expect, test } from '@jest/globals'
import * as PlatformType from '../src/parts/PlatformType/PlatformType.js'
import * as SideBarFocusModeBrowsers from '../src/parts/SideBarFocusModeBrowsers/SideBarFocusModeBrowsers.js'
import * as ViewletStates from '../src/parts/ViewletStates/ViewletStates.js'

const calls: string[] = []

const addBrowser = (uid: number, status = 'loaded') => {
  const factory = {
    async hide(state: any) {
      calls.push(`hide ${state.uid}`)
    },
    async show(state: any) {
      calls.push(`show ${state.uid}`)
    },
  }
  const state = { uid }
  ViewletStates.set(uid, { factory, moduleId: 'SimpleBrowser', renderedState: state, state, status })
}

const ide = { platform: PlatformType.Electron, sideBarFocusMode: false }
const board = { platform: PlatformType.Electron, sideBarFocusMode: true }

afterEach(() => {
  calls.length = 0
  SideBarFocusModeBrowsers.reset()
  ViewletStates.reset()
})

test('entering a focus layout hides native browser views and leaving shows them again', async () => {
  addBrowser(3)
  addBrowser(4)
  await SideBarFocusModeBrowsers.afterRender(ide, board)
  expect(calls).toEqual(['hide 3', 'hide 4'])
  await SideBarFocusModeBrowsers.afterRender(board, board)
  expect(calls).toEqual(['hide 3', 'hide 4'])
  await SideBarFocusModeBrowsers.afterRender(board, ide)
  expect(calls).toEqual(['hide 3', 'hide 4', 'show 3', 'show 4'])
  expect(SideBarFocusModeBrowsers.getHiddenBrowserUids(undefined)).toEqual([])
})

test('inactive editor tabs and disposed browsers are not shown again', async () => {
  addBrowser(3)
  addBrowser(4, 'hidden')
  addBrowser(5)
  await SideBarFocusModeBrowsers.afterRender(ide, board)
  expect(calls).toEqual(['hide 3', 'hide 5'])
  ViewletStates.remove(5)
  await SideBarFocusModeBrowsers.afterRender(board, ide)
  expect(calls).toEqual(['hide 3', 'hide 5', 'show 3'])
})

test('leaving a focus layout into full width shows only the expanded browser', async () => {
  addBrowser(3)
  addBrowser(4)
  await SideBarFocusModeBrowsers.afterRender(ide, board)
  const fullWidth = { ...ide, browserFullWidth: { browserUid: 4 } }
  await SideBarFocusModeBrowsers.afterRender(board, fullWidth)
  expect(calls).toEqual(['hide 3', 'hide 4', 'show 4'])
  await SideBarFocusModeBrowsers.afterRender(fullWidth, ide)
  expect(calls).toEqual(['hide 3', 'hide 4', 'show 4', 'show 3'])
})

test('web layouts keep their in-page browsers untouched', async () => {
  addBrowser(3)
  await SideBarFocusModeBrowsers.afterRender({ ...ide, platform: PlatformType.Web }, { ...board, platform: PlatformType.Web })
  expect(calls).toEqual([])
})
