import { beforeEach, expect, jest, test } from '@jest/globals'

const executeViewletCommand = jest.fn<(...args: unknown[]) => Promise<void>>()
const handleFocusChange = jest.fn<(id: string, isFocused: boolean) => unknown[]>(() => [])
const titleBarInvoke = jest.fn<(method: string, ...args: unknown[]) => Promise<unknown>>()

jest.unstable_mockModule('../src/parts/Viewlet/Viewlet.js', () => ({ executeViewletCommand, handleFocusChange }))
jest.unstable_mockModule('../src/parts/TitleBarWorker/TitleBarWorker.js', () => ({ invoke: titleBarInvoke }))

const ViewletLayout = await import('../src/parts/ViewletLayout/ViewletLayout.ts')
const ApplicationRegistry = await import('../src/parts/ApplicationRegistry/ApplicationRegistry.ts')
const ViewletStates = await import('../src/parts/ViewletStates/ViewletStates.js')

beforeEach(() => {
  ViewletStates.reset()
  for (const id of ['first', 'second', 'other', 'current']) {
    ApplicationRegistry.remove(id)
  }
  jest.clearAllMocks()
  titleBarInvoke.mockImplementation(async (method) => {
    if (method === 'TitleBar.diff3') {
      return [1]
    }
    if (method === 'TitleBar.render3') {
      return [['Viewlet.setDom2', 77, []]]
    }
    return undefined
  })
})

const addTitleBar = (uid: number, applicationId: string) => {
  ApplicationRegistry.create({ id: applicationId, layoutUid: uid + 100, workspacePath: '', workspaceUri: '', href: '' })
  const state = { uid, applicationId }
  ViewletStates.set(uid, { factory: {}, moduleId: 'TitleBar', renderedState: state, state })
}

test('application blur closes its title bar menu without retaining focus', async () => {
  addTitleBar(77, 'first')
  addTitleBar(88, 'second')
  const state = { ...ViewletLayout.create(1), applicationId: 'second', focused: true }

  const result = await ViewletLayout.handleBlur(state)

  expect(executeViewletCommand).toHaveBeenCalledTimes(1)
  expect(executeViewletCommand).toHaveBeenCalledWith(88, 'closeMenu', false)
  expect(result.newState.focused).toBe(false)
  expect(handleFocusChange).toHaveBeenCalledWith('TitleBar', false)
})

test('application blur works without a loaded title bar', async () => {
  addTitleBar(77, 'other')
  const state = { ...ViewletLayout.create(1), applicationId: 'current', focused: true }

  const result = await ViewletLayout.handleBlur(state)

  expect(executeViewletCommand).not.toHaveBeenCalled()
  expect(titleBarInvoke).not.toHaveBeenCalled()
  expect(result.newState.focused).toBe(false)
})

test('application blur dims the title bar of its application', async () => {
  addTitleBar(77, 'first')
  addTitleBar(88, 'second')
  const state = { ...ViewletLayout.create(1), applicationId: 'second', focused: true }

  const result = await ViewletLayout.handleBlur(state)

  expect(titleBarInvoke).toHaveBeenCalledWith('TitleBar.setWindowFocused', 88, false)
  expect(titleBarInvoke).toHaveBeenCalledWith('TitleBar.diff3', 88)
  expect(titleBarInvoke).toHaveBeenCalledWith('TitleBar.render3', 88, [1])
  expect(result.commands).toContainEqual(['Viewlet.setDom2', 77, []])
})

test('application focus does not close the title bar menu', async () => {
  addTitleBar(77, 'current')
  const state = { ...ViewletLayout.create(1), applicationId: 'current', focused: false }

  const result = await ViewletLayout.handleFocus(state)

  expect(executeViewletCommand).not.toHaveBeenCalled()
  expect(result.newState.focused).toBe(true)
})

test('application focus restores the active title bar', async () => {
  addTitleBar(77, 'current')
  const state = { ...ViewletLayout.create(1), applicationId: 'current', focused: false }

  await ViewletLayout.handleFocus(state)

  expect(titleBarInvoke).toHaveBeenCalledWith('TitleBar.setWindowFocused', 77, true)
})

test('application focus skips title bar rendering when nothing changed', async () => {
  addTitleBar(77, 'current')
  titleBarInvoke.mockImplementation(async (method) => (method === 'TitleBar.diff3' ? [] : undefined))
  const state = { ...ViewletLayout.create(1), applicationId: 'current', focused: false }

  await ViewletLayout.handleFocus(state)

  expect(titleBarInvoke).not.toHaveBeenCalledWith('TitleBar.render3', expect.anything(), expect.anything())
})

test('blur into an iframe closes the title bar menu and keeps the window focused', async () => {
  addTitleBar(77, 'first')
  const state = { ...ViewletLayout.create(1), applicationId: 'first', focused: true }

  const result = await ViewletLayout.handleBlur(state, true)

  expect(executeViewletCommand).toHaveBeenCalledWith(77, 'closeMenu', false)
  expect(handleFocusChange).toHaveBeenCalledTimes(6)
  expect(handleFocusChange).not.toHaveBeenCalledWith('TitleBar', false)
  expect(titleBarInvoke).not.toHaveBeenCalled()
  expect(result.newState.focused).toBe(true)
  expect(result.commands).toStrictEqual([])
})

test('real window blur with an explicit false dims the title bar', async () => {
  addTitleBar(88, 'second')
  const state = { ...ViewletLayout.create(1), applicationId: 'second', focused: true }

  const result = await ViewletLayout.handleBlur(state, false)

  expect(executeViewletCommand).toHaveBeenCalledWith(88, 'closeMenu', false)
  expect(titleBarInvoke).toHaveBeenCalledWith('TitleBar.setWindowFocused', 88, false)
  expect(result.newState.focused).toBe(false)
})
