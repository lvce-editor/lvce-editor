import { expect, jest, test } from '@jest/globals'
import * as ApplicationRegistry from '../src/parts/ApplicationRegistry/ApplicationRegistry.ts'
import * as ViewletStates from '../src/parts/ViewletStates/ViewletStates.js'

const invoke = jest.fn(async () => {})
jest.unstable_mockModule('../src/parts/RendererProcess/RendererProcess.js', () => ({ invoke }))

const Application = await import('../src/parts/Application/Application.ts')
const Location = await import('../src/parts/Location/Location.js')
const { Commands } = await import('../src/parts/ViewletLayout/ViewletLayoutCommands.js')

test.each([
  ['setHash', 'lvce-oss://-/#chat', ''],
  ['setPathName', 'http://localhost:3000/', '/boards'],
])('dispatches Layout.%s without changing the viewlet state', async (method, href, value) => {
  const id = 'board-workbench'
  const uid = 1
  ApplicationRegistry.create({ href, id, layoutUid: uid, workspacePath: '', workspaceUri: '' })
  Location.initialize(href)
  invoke.mockClear()
  const state = { applicationId: id, uid }
  try {
    ViewletStates.set(uid, {
      factory: { Commands, hasFunctionalRender: true },
      moduleId: 'Layout',
      renderedState: state,
      state,
    })
    await Application.executeForView(uid, `Layout.${method}`, value)
    expect(invoke.mock.calls).toEqual([[`Location.${method}`, value]])
    expect(ViewletStates.getByUid(uid).state).toBe(state)
  } finally {
    Location.initialize('')
    ViewletStates.reset()
    ApplicationRegistry.remove(id)
  }
})
