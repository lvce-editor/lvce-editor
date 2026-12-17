import { expect, test } from '@jest/globals'
import * as SideBarLocationType from '../src/parts/SideBarLocationType/SideBarLocationType.js'
import * as LayoutPoints from '../src/parts/ViewletLayout/LayoutPoints.ts'
import * as ViewletLayout from '../src/parts/ViewletLayout/ViewletLayout.ts'

const createState = (sideBarLocation: number, titleBarless: boolean) => {
  return LayoutPoints.getPoints({
    ...ViewletLayout.create(1),
    activityBarVisible: true,
    activityBarWidth: 48,
    panelHeight: 160,
    panelMaxHeight: 600,
    panelMinHeight: 150,
    panelVisible: true,
    secondarySideBarMaxWidth: 9_999_999,
    secondarySideBarMinWidth: 220,
    secondarySideBarVisible: true,
    secondarySideBarWidth: 260,
    sideBarLocation,
    sideBarMaxWidth: 9_999_999,
    sideBarMinWidth: 170,
    sideBarVisible: true,
    sideBarWidth: 240,
    statusBarHeight: 20,
    statusBarVisible: true,
    titleBarHeight: titleBarless ? 29 : 35,
    titleBarless,
    titleBarVisible: true,
    windowHeight: 800,
    windowWidth: 1200,
  })
}

for (const [locationName, location] of [
  ['left', SideBarLocationType.Left],
  ['right', SideBarLocationType.Right],
] as const) {
  test(`titlebarless layout reserves window controls above the primary sidebar and activity bar with the sidebar on the ${locationName}`, () => {
    const titleBarless = createState(location, true)
    const regular = createState(location, false)

    expect(titleBarless).toMatchObject({
      activityBarHeight: regular.activityBarHeight + 6,
      activityBarTop: 29,
      mainHeight: regular.mainHeight + 35,
      mainTop: 0,
      secondarySideBarHeight: regular.secondarySideBarHeight + 35,
      secondarySideBarTop: 0,
      sideBarHeight: regular.sideBarHeight + 6,
      sideBarTop: 29,
      titleBarVisible: true,
    })
  })
}

test('titlebarless layout stays opt-in', () => {
  const state = createState(SideBarLocationType.Right, false)

  expect(state).toMatchObject({
    activityBarTop: 35,
    mainTop: 35,
    secondarySideBarTop: 35,
    sideBarTop: 35,
    titleBarVisible: true,
  })
})

test('hidden primary sidebar reserves a full-width control strip', () => {
  const state = LayoutPoints.getPoints({ ...createState(SideBarLocationType.Right, true), sideBarVisible: false })
  expect(state).toMatchObject({ activityBarTop: 29, mainTop: 29, titleBarLeft: 0, titleBarWidth: 1200 })
})

test('fullscreen removes both the window controls and their clearance', () => {
  const state = LayoutPoints.getPoints({ ...createState(SideBarLocationType.Right, true), fullScreen: true, titleBarVisible: false })
  expect(state).toMatchObject({ activityBarTop: 0, mainTop: 0, secondarySideBarTop: 0, sideBarTop: 0 })
})

test('preview space is excluded from the compact window control strip', () => {
  const state = LayoutPoints.getPoints({ ...createState(SideBarLocationType.Right, true), previewVisible: true, previewWidth: 400 })
  expect(state.titleBarLeft + state.titleBarWidth).toBe(state.previewLeft)
  expect(state.previewTop).toBe(0)
})
