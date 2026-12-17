import * as Assert from '../Assert/Assert.ts'
import * as Command from '../Command/Command.js'
import * as EditorWorker from '../EditorWorker/EditorWorker.ts'
import * as Id from '../Id/Id.js'
import * as MeasureTabWidth from '../MeasureTabWidth/MeasureTabWidth.js'
import * as PathDisplay from '../PathDisplay/PathDisplay.js'
import { resolveInternalSourceUri } from '../ResolveInternalSourceUri/ResolveInternalSourceUri.ts'
import * as TabFlags from '../TabFlags/TabFlags.js'
import * as Viewlet from '../Viewlet/Viewlet.js'
import * as ViewletManager from '../ViewletManager/ViewletManager.js'
import * as ViewletMap from '../ViewletMap/ViewletMap.js'
import * as ViewletModule from '../ViewletModule/ViewletModule.js'
import * as ViewletModuleId from '../ViewletModuleId/ViewletModuleId.js'
import * as ViewletStates from '../ViewletStates/ViewletStates.js'
import * as ViewletMainFocusIndex from './ViewletMainFocusIndex.js'

export const openUri = async (state, uri, focus = true, options: Record<string, unknown> = {}) => {
  const { preview = false, ...context } = options
  Assert.object(state)
  Assert.string(uri)
  await Command.execute('Layout.leaveSideBarFocusMode')
  if (uri.startsWith('simple-browser-history://')) {
    await Command.execute('SimpleBrowser.openHistory')
    return {
      commands: [],
      newState: state,
    }
  }
  const resolvedUri = await resolveInternalSourceUri(uri)
  const { activeGroupIndex, groups, tabFontFamily, tabFontSize, tabFontWeight, tabHeight, tabLetterSpacing } = state
  const { x } = state
  const y = state.y + tabHeight
  const { width } = state
  const contentHeight = state.height - tabHeight
  // @ts-ignore
  const moduleId = await ViewletMap.getModuleId(resolvedUri, context.opener)
  let activeGroup = groups[activeGroupIndex]
  activeGroup ||= {
    activeIndex: -1,
    editors: [],
    focusedIndex: -1,
    height: state.height,
    tabsUid: Id.create(),
    uid: Id.create(),
    width,
    x,
    y: 0,
  }
  const { activeIndex, editors } = activeGroup
  const applySelection = async (editor) => {
    if (!(
      moduleId === ViewletModuleId.EditorText &&
      typeof context.startRowIndex === 'number' &&
      typeof context.startColumnIndex === 'number' &&
      typeof context.endRowIndex === 'number' &&
      typeof context.endColumnIndex === 'number'
    )) {
      return
    }

    const selections = new Uint32Array([context.startRowIndex, context.startColumnIndex, context.endRowIndex, context.endColumnIndex])
    await EditorWorker.invoke('Editor.setSelections2', editor.uid, selections, true)
    await Viewlet.requestRender(editor.uid, false)
  }

  const previousEditor = editors[activeIndex]
  let disposeCommands
  // @ts-ignore
  if (previousEditor && previousEditor.uri === resolvedUri && previousEditor.opener === context.opener) {
    await applySelection(previousEditor)
    return {
      commands: [],
      newState: state,
    }
  }
  for (let i = 0; i < editors.length; i++) {
    const editor = editors[i]
    // @ts-ignore
    if (editor.uri === resolvedUri && editor.opener === context.opener) {
      const result = await ViewletMainFocusIndex.focusIndex(state, i)
      await applySelection(editor)
      return result
    }
  }
  // TODO editor needs to be disposed when closing
  //  other tabs and closing all tabs
  if (previousEditor) {
    const previousUid = previousEditor.uid
    disposeCommands = Viewlet.hideFunctional(previousUid)
  }
  const instanceUid = Id.create()
  const instance = ViewletManager.create(ViewletModule.load, moduleId, state.uid, resolvedUri, activeGroup.x, y, activeGroup.width, contentHeight)
  instance.uid = instanceUid
  // const oldActiveIndex = state.activeIndex
  const tabLabel = PathDisplay.getLabel(resolvedUri)
  const tabWidth = MeasureTabWidth.measureTabWidth(tabLabel, tabFontWeight, tabFontSize, tabFontFamily, tabLetterSpacing)
  const tabTitle = PathDisplay.getTitle(resolvedUri)
  const icon = await PathDisplay.getFileIcon(resolvedUri)
  const newEditor = {
    flags: TabFlags.Preview,
    icon,
    label: tabLabel,
    moduleId,
    tabWidth,
    title: tabTitle,
    uid: instanceUid,
    uri: resolvedUri,
  }
  const newEditors = [...activeGroup.editors, newEditor]
  const newActiveIndex = newEditors.length - 1
  const newGroup = { ...activeGroup, activeIndex: newActiveIndex, editors: newEditors }
  const newGroups = [...groups.slice(0, activeGroupIndex), newGroup, ...groups.slice(activeGroupIndex + 1)]
  // @ts-ignore
  instance.show = false
  instance.setBounds = false
  ViewletStates.setState(state.uid, {
    ...state,
    activeGroupIndex: 0,
    groups: newGroups,
    pendingUid: instanceUid,
  })
  if (context) {
    instance.args = [context]
  }
  // @ts-ignore
  const commands = await ViewletManager.load(instance, focus, moduleId === ViewletModuleId.EditorText)
  commands.push(['Viewlet.setBounds', instanceUid, activeGroup.x, tabHeight, activeGroup.width, contentHeight])
  let { tabsUid } = state
  if (tabsUid === -1) {
    tabsUid = Id.create()
  }
  if (disposeCommands) {
    commands.push(...disposeCommands)
  }
  commands.push(['Viewlet.append', state.uid, instanceUid])
  if (focus) {
    commands.push(['Viewlet.focus', instanceUid])
  }
  const latestState = ViewletStates.getState(state.uid)
  const latestPendingUid = latestState.pendingUid
  if (latestPendingUid !== instanceUid) {
    return {
      commands: [],
      newState: state,
    }
  }
  if (!ViewletStates.hasInstance(instanceUid)) {
    return {
      commands,
      newState: state,
    }
  }
  return {
    commands,
    newState: {
      ...state,
      groups: newGroups,
      tabsUid,
    },
  }
}
