import type { LayoutState } from '../ViewletLayout/LayoutState.ts'
import { boardViewId } from '../BoardLayout/BoardLayout.js'
import * as Command from '../Command/Command.js'
import * as ExtensionHostCommands from '../ExtensionHost/ExtensionHostCommands.js'
import * as Id from '../Id/Id.js'
import * as OpenUri from '../OpenUri/OpenUri.js'
import * as Viewlet from '../Viewlet/Viewlet.js'
import { getPoints } from '../ViewletLayout/LayoutPoints.ts'
import * as ViewletLayout from '../ViewletLayout/ViewletLayout.ts'
import * as ViewletManager from '../ViewletManager/ViewletManager.js'
import * as ViewletModule from '../ViewletModule/ViewletModule.js'

let lastGestureTime = 0
let lastGestureDirection = 0

export const enter = (state: LayoutState) => ViewletLayout.enterSideBarFocusMode(state, 'primary', true)

export const handleActivityBarWheel = async (state: LayoutState, deltaY: number): Promise<LayoutState> => {
  if (!Number.isFinite(deltaY) || deltaY === 0) return state
  const board = state.aiNativeLayout && state.sideBarView === boardViewId
  if ((deltaY > 0 && !state.aiNativeLayout) || (deltaY < 0 && board)) return state
  const command = board ? 'chat2.showAiNativeLayout' : deltaY < 0 && state.aiNativeLayout ? 'chat2.showBoardLayout' : 'chat2.toggleAiNativeLayout'
  const now = Date.now()
  const sameBurst = Math.sign(deltaY) === lastGestureDirection && now - lastGestureTime < 700
  lastGestureTime = now
  lastGestureDirection = Math.sign(deltaY)
  if (sameBurst) return state
  const commands = await ExtensionHostCommands.getCommands(state.assetDir, state.platform, state.applicationId)
  if (commands.every((item) => item.id !== command)) return state
  await Command.execute('ExtensionHost.executeCommand', command)
  return state
}
handleActivityBarWheel.returnValue = true

export const openSettings = async (state: LayoutState, ui = false) => {
  if (!state.aiNativeLayout) {
    await OpenUri.openUri(ui ? 'settings:///' : 'app:///settings.json')
    return { commands: [], newState: state }
  }
  if (state.aiNativeSettingsId !== undefined) return { commands: [], newState: state }
  const uid = Id.create()
  const newState = getPoints({ ...state, aiNativeSettingsId: uid })
  const commands = await ViewletManager.load(
    {
      focus: true,
      getModule: ViewletModule.load,
      height: Math.max(0, newState.mainHeight - 40),
      id: 'Settings',
      parentUid: state.uid,
      setBounds: false,
      show: false,
      type: 0,
      uid,
      uri: 'settings:///',
      width: newState.mainWidth,
      x: newState.mainLeft,
      y: newState.mainTop + 40,
    },
    true,
    false,
  )
  commands.push(...(await ViewletLayout.getResizeCommands(state, newState)))
  return { commands, newState }
}

export const closeSettings = async (state: LayoutState) => {
  if (state.aiNativeSettingsId === undefined) return { commands: [], newState: state }
  const commands = Viewlet.disposeFunctional(state.aiNativeSettingsId)
  const newState = getPoints({ ...state, aiNativeSettingsId: undefined })
  commands.push(...(await ViewletLayout.getResizeCommands(state, newState)))
  return { commands, newState }
}

export const resizeSettings = async (state: LayoutState) => {
  if (state.aiNativeSettingsId === undefined) return []
  return Viewlet.resize(state.aiNativeSettingsId, {
    height: Math.max(0, state.mainHeight - 40),
    width: state.mainWidth,
    x: state.mainLeft,
    y: state.mainTop + 40,
  })
}
