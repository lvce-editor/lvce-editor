import { afterEach, expect, jest, test } from '@jest/globals'
import * as ApplicationRegistry from '../src/parts/ApplicationRegistry/ApplicationRegistry.ts'
import * as ViewletStates from '../src/parts/ViewletStates/ViewletStates.js'

const resize = jest.fn<(uid: number, dimensions: object) => Promise<unknown[]>>(async () => [])
jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({ disposeFunctional: jest.fn(() => []), resize }))
const Layout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')

afterEach(() => {
  ViewletStates.reset()
  ApplicationRegistry.remove('source')
  ApplicationRegistry.remove('preview')
  jest.clearAllMocks()
})

const register = (applicationId: string, uid: number, moduleId: string): void => {
  ApplicationRegistry.create({ href: '/', id: applicationId, layoutUid: uid + 100, workspacePath: '/', workspaceUri: 'memfs:///' })
  const state = { applicationId, uid }
  ViewletStates.set(uid, { factory: {}, moduleId, renderedState: state, state })
}

test('resizing the preview layout does not resize the source sidebar', async () => {
  register('source', 10, 'SideBar')
  register('preview', 20, 'SideBar')
  const state = { ...Layout.create(120), applicationId: 'preview', titleBarHeight: 20, titleBarVisible: true, windowHeight: 800, windowWidth: 600 }
  await Layout.hideTitleBar(state)
  expect(resize).toHaveBeenCalledWith(20, expect.objectContaining({ y: 0 }))
  expect(resize).not.toHaveBeenCalledWith(10, expect.anything())
})
