import { beforeEach, expect, test } from '@jest/globals'
import * as IncrementalLayoutRender from '../src/parts/IncrementalLayoutRender/IncrementalLayoutRender.ts'
import * as ViewletModuleId from '../src/parts/ViewletModuleId/ViewletModuleId.js'
import * as VirtualDomElements from '../src/parts/VirtualDomElements/VirtualDomElements.js'

const layoutUid = 1
const activityBarUid = 2
const sideBarUid = 3
const mainUid = 4
const newSideBarUid = 5
const widgetUid = 6

const getReference = (uid: number) => ({ type: VirtualDomElements.Reference, uid })

const placeholder = { type: VirtualDomElements.Text, text: '', childCount: 0 }

const getDom = (...children: readonly any[]) => [
  { type: VirtualDomElements.Div, className: 'Workbench', role: 'application', id: 'Workbench', childCount: children.length },
  ...children,
]

const createLayout = ['Viewlet.createFunctionalRoot', ViewletModuleId.Layout, layoutUid, true]
const getCreate = (uid: number) => ['Viewlet.createFunctionalRoot', 'Test', uid, true]
const getRender = (dom: readonly any[], uid = layoutUid) => ['Viewlet.setDom2', uid, dom]
const getDispose = (uid: number) => ['Viewlet.dispose', uid]

const visibleDom = getDom(getReference(activityBarUid), getReference(sideBarUid), getReference(mainUid))
const hiddenDom = getDom(getReference(activityBarUid), placeholder, getReference(mainUid))
const shownDom = getDom(getReference(activityBarUid), getReference(newSideBarUid), getReference(mainUid))
const hidePatches = [
  { type: 7, index: 1 },
  { type: 2, nodes: [placeholder] },
]

const apply = (...commands: readonly any[]) => IncrementalLayoutRender.applyIncrementalRender(commands)

const getMethods = (commands: readonly any[]) => commands.map((command) => command[0])

beforeEach(() => {
  IncrementalLayoutRender.reset()
  apply(createLayout, getCreate(activityBarUid), getCreate(sideBarUid), getCreate(mainUid))
})

test('first render sends the full dom', () => {
  expect(apply(getRender(visibleDom))).toEqual([getRender(visibleDom)])
})

test('rendering the same dom again sends nothing', () => {
  apply(getRender(visibleDom))
  expect(apply(getRender([...visibleDom]))).toEqual([])
})

test('hiding a view only replaces its position', () => {
  apply(getRender(visibleDom))
  expect(apply(getRender(hiddenDom))).toEqual([['Viewlet.setTreePatches', layoutUid, hidePatches]])
})

test('a view that is hidden in the same batch is disposed after the layout is patched', () => {
  apply(getRender(visibleDom))
  const other = ['Viewlet.setCss', layoutUid, '']
  expect(apply(getDispose(sideBarUid), other, getRender(hiddenDom))).toEqual([
    other,
    ['Viewlet.setTreePatches', layoutUid, hidePatches],
    getDispose(sideBarUid),
  ])
})

test('showing a created view mounts it with a patch', () => {
  apply(getRender(hiddenDom))
  const commands = apply(getCreate(newSideBarUid), getRender(shownDom))
  expect(getMethods(commands)).toEqual(['Viewlet.createFunctionalRoot', 'Viewlet.setTreePatches'])
  expect(commands[1][2]).toEqual([
    { type: 7, index: 1 },
    { type: 2, nodes: [getReference(newSideBarUid)] },
  ])
})

test('changing the uid of a reference mounts the new view at the same position', () => {
  apply(getRender(visibleDom))
  const commands = apply(getCreate(newSideBarUid), getDispose(sideBarUid), getRender(shownDom))
  expect(getMethods(commands)).toEqual(['Viewlet.createFunctionalRoot', 'Viewlet.setTreePatches', 'Viewlet.dispose'])
  expect(commands[1][2]).toEqual([
    { type: 7, index: 1 },
    { type: 11, uid: newSideBarUid },
  ])
})

test('a view that does not exist yet is rendered with the full dom', () => {
  apply(getRender(hiddenDom))
  expect(apply(getRender(shownDom))).toEqual([getRender(shownDom)])
})

test('a view that is created after it was referenced is rendered with the full dom', () => {
  apply(getRender(shownDom), getCreate(newSideBarUid))
  expect(apply(getRender(shownDom))).toEqual([getRender(shownDom)])
})

test('moving a mounted view sends the full dom', () => {
  apply(getRender(visibleDom))
  const movedDom = getDom(getReference(mainUid), getReference(sideBarUid), getReference(activityBarUid))
  expect(apply(getRender(movedDom))).toEqual([getRender(movedDom)])
})

test('a dom that references a view twice is sent in full', () => {
  const duplicateDom = getDom(getReference(mainUid), getReference(mainUid))
  apply(getRender(duplicateDom))
  expect(apply(getRender(hiddenDom))).toEqual([getRender(hiddenDom)])
})

test('patches that are larger than the dom are not sent', () => {
  const smallDom = [{ type: VirtualDomElements.Div, childCount: 0 }]
  const otherDom = [{ type: VirtualDomElements.Div, className: 'a', id: 'b', childCount: 0 }]
  apply(getRender(smallDom))
  expect(apply(getRender(otherDom))).toEqual([getRender(otherDom)])
})

test.each([
  ['disposed on its own', getDispose(sideBarUid)],
  ['created again, for example to show an error', ['Viewlet.create', 'Error', sideBarUid]],
  ['removed because of an error', ['Viewlet.handleError', sideBarUid, 0, 'error']],
  ['appended to another view', ['Viewlet.append', mainUid, sideBarUid]],
  ['appended to the body', ['Viewlet.appendToBody', sideBarUid]],
])('sends the full dom after a mounted view was %s', (_, command) => {
  apply(getRender(visibleDom))
  expect(apply(command)).toEqual([command])
  expect(apply(getRender(hiddenDom))).toEqual([getRender(hiddenDom)])
  expect(getMethods(apply(getRender(visibleDom)))).toHaveLength(1)
})

test('a view that is disposed and created again in one batch is not deferred', () => {
  apply(getRender(visibleDom))
  const commands = [getDispose(sideBarUid), getCreate(sideBarUid), getRender(hiddenDom)]
  expect(apply(...commands)).toEqual(commands)
})

test('a view that is disposed while it is still referenced is not deferred', () => {
  apply(getRender(visibleDom))
  const nextDom = [{ ...visibleDom[0], className: 'Workbench2' }, ...visibleDom.slice(1)]
  const commands = [getDispose(sideBarUid), getRender(nextDom)]
  expect(apply(...commands)).toEqual(commands)
})

const getAppend = (...args: readonly any[]) => ['Viewlet.append', layoutUid, widgetUid, ...args]

test('keeps an appended widget when a part of the layout changes', () => {
  apply(getRender(visibleDom), getCreate(widgetUid), getAppend())
  expect(apply(getRender(hiddenDom))).toEqual([['Viewlet.setTreePatches', layoutUid, hidePatches]])
  expect(getMethods(apply(getCreate(newSideBarUid), getRender(shownDom)))).toEqual(['Viewlet.createFunctionalRoot', 'Viewlet.setTreePatches'])
})

test('keeps an appended widget when the patches are larger than the dom', () => {
  const emptyDom = getDom(placeholder, placeholder, placeholder)
  apply(getRender(visibleDom), getCreate(widgetUid), getAppend())
  expect(getMethods(apply(getRender(emptyDom)))).toEqual(['Viewlet.setTreePatches'])
})

test('sends the full dom when the layout gets another child while an appended widget is open', () => {
  apply(getRender(visibleDom), getCreate(widgetUid), getAppend())
  const dom = getDom(...visibleDom.slice(1), placeholder)
  expect(apply(getRender(dom))).toEqual([getRender(dom)])
})

test('sends the full dom when an appended widget becomes part of the layout', () => {
  apply(getRender(hiddenDom), getCreate(widgetUid), getAppend())
  const dom = getDom(getReference(activityBarUid), getReference(widgetUid), getReference(mainUid))
  expect(apply(getRender(dom))).toEqual([getRender(dom)])
})

test('sends the full dom after a widget was inserted at an unknown position', () => {
  apply(getRender(visibleDom), getCreate(widgetUid), getAppend([widgetUid, mainUid]))
  expect(apply(getRender(hiddenDom))).toEqual([getRender(hiddenDom)])
})

test('sends patches again once an appended widget is closed', () => {
  apply(getRender(visibleDom), getCreate(widgetUid), ['Viewlet.append', layoutUid, widgetUid], getDispose(widgetUid))
  expect(getMethods(apply(getRender(hiddenDom)))).toEqual(['Viewlet.setTreePatches'])
})

test('a declared widget is added with a patch', () => {
  apply(getRender(visibleDom))
  const widgetDom = getDom(...visibleDom.slice(1), getReference(widgetUid))
  const commands = apply(getCreate(widgetUid), getRender(widgetDom))
  expect(commands[1]).toEqual(['Viewlet.setTreePatches', layoutUid, [{ type: 6, nodes: [getReference(widgetUid)] }]])
})

test('sends the full dom after rendered doms were forgotten', () => {
  apply(getRender(visibleDom))
  IncrementalLayoutRender.forgetRenderedDoms()
  expect(apply(getRender(hiddenDom))).toEqual([getRender(hiddenDom)])
  expect(getMethods(apply(getCreate(sideBarUid), getRender(visibleDom)))).toEqual(['Viewlet.createFunctionalRoot', 'Viewlet.setTreePatches'])
})

test('sends the full dom after the layout was created again', () => {
  apply(getRender(visibleDom), createLayout)
  expect(apply(getRender(hiddenDom))).toEqual([getRender(hiddenDom)])
})

test('sends the full dom after the layout was disposed', () => {
  apply(getRender(visibleDom), getDispose(layoutUid), createLayout)
  expect(apply(getRender(visibleDom))).toEqual([getRender(visibleDom)])
})

test('layouts are tracked independently', () => {
  const otherLayoutUid = 10
  apply(getRender(visibleDom), ['Viewlet.createFunctionalRoot', ViewletModuleId.Layout, otherLayoutUid, true])
  const otherRender = getRender(getDom(placeholder), otherLayoutUid)
  expect(apply(otherRender)).toEqual([otherRender])
  expect(getMethods(apply(getRender(hiddenDom)))).toEqual(['Viewlet.setTreePatches'])
})

test('other views are not changed', () => {
  const command = getRender(hiddenDom, mainUid)
  expect(apply(getRender(visibleDom, mainUid), command)).toEqual([getRender(visibleDom, mainUid), command])
})
